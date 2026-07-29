// frontend/lib/pbomWeekly.mjs
// BOMHub-자재정보주간조회_EVDM (PgmSeq 2003637 / FrmPDGroupStructureWeeklyQuery_evdm) SP 계약. READ-ONLY.
// SP: evdm_SPDPBOMWeeklyQuery (svc 2002876, 131003 Data 직결)
//   조사: K개발3 (docs/bomhub-basic-web/probes/screen_2003637.md) / 운영 실측·구현: K개발1
//
// ★ 이 화면은 BOMHub 20화면 중 **2003774 다음으로 무겁다.** 운영 실측:
//     기본값(오늘~오늘) BU2 → 16,468행 / 4.6초
//     최근 10일          → 87,538행 / 6.1초
//     2026-07 한 달      → **233,817행 / 9.6초**
//     BU1 오늘~오늘      → **0행인데 5.5초**  ← 결과 크기와 무관하게 무겁다
//   → `TOP N` 절단으로는 시간이 줄지 않는다(2003774 §4.3과 같은 구조). **기간이 유일한 지배 조건**이다.
import sql from 'mssql';
import { execQuerySp } from './ksXml.mjs';

export const SP_NAME = 'evdm_SPDPBOMWeeklyQuery';

/**
 * SP 가 소비하는 DataBlock2 필드 (운영본 OPENXML WITH 실측 12필드).
 * ★ `SrartDate` 는 원본 SP 의 오타가 그대로 계약이다 — `StartDate` 로 고치면 기간조건이 무시된다.
 *   (2003774 의 동일 필드와 같은 함정. K-System 전반에서 이 오타가 반복된다.)
 */
export const WEEKLY_FIELDS = [
  'BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNoFrom', 'SerialNoTo',
  'SrartDate', 'EndDate', 'InOutCheckYN', 'POYn', 'IsStop', 'PartYN', 'PDYn',
];

/**
 * ★★ 체크박스 직렬화 — 이 화면에서 가장 위험한 지점
 *
 * 운영 SP 의 필터는 전부 `AND (@X = '0' OR <조건>)` 형태다. 즉 **`'0'` = 필터 미적용(전체)**이고
 * 그 외 값이면 필터가 켜진다. 문제는 원본 `DefaultValue` 가 일부 `''`(빈값)라는 것이다 —
 * `'' = '0'` 이 거짓이므로 **빈값을 그대로 보내면 필터가 원본과 정반대로 켜진다.**
 *
 * 원본 `_TCAPgmControls` 실측(개발/운영 메타 동일):
 *   InOutCheckYN='1'  POYn='1'  PDYn='1'   ← 기본 체크(필터 ON)
 *   IsStop=''  PartYN=''                   ← 미체크. 클라이언트가 **'0'** 으로 직렬화
 *
 * 내가 1차 측정에서 5개를 전부 `'0'` 으로 보냈다가 **행수 2.1배·시간 3.9배**를 과대측정했다:
 *   원본 기본값 → 16,468행 / 4,641ms
 *   전부 '0'    → 35,282행 / 18,213ms
 */
const DEFAULTS = {
  BizUnit: 0,
  SpecSeq: 0,
  ModelSeq: 0,
  SerialNoFrom: '',
  SerialNoTo: '',
  SrartDate: '',
  EndDate: '',
  InOutCheckYN: '1', // 출하완료제외  — 원본 DefaultValue='1'
  POYn: '1',         // 구매대상      — 원본 DefaultValue='1'
  PDYn: '1',         // 사급제외      — 원본 DefaultValue='1'
  IsStop: '0',       // 구매중단제외  — 원본 '' → '0' 전송(필터 OFF)
  PartYN: '0',       // 구매입고완료  — 원본 '' → '0' 전송(필터 OFF)
};

export function toWeeklyEnvelope(params = {}) {
  const out = {};
  for (const k of WEEKLY_FIELDS) {
    const v = params[k];
    out[k] = v === undefined || v === null || v === '' ? DEFAULTS[k] : v;
  }
  return out;
}

/**
 * 기간 범위 상한(일). 이 화면의 **유일한 성능 지배 조건**이다.
 *
 * 운영 실측: 하루 16,468행/4.6초 · 10일 87,538행/6.1초 · 31일 233,817행/9.6초.
 * 31일을 상한으로 두면 최악이 약 10초로 묶인다. 그 이상은 사용자가 기다릴 수 없고,
 * 브라우저가 받아야 할 JSON 도 수십 MB 가 된다.
 */
export const MAX_RANGE_DAYS = Number(process.env.PBOM_WEEKLY_MAX_DAYS) || 31;

/**
 * 요청 타임아웃(ms). 31일 상한에서 실측 9.6초이므로 2배 여유.
 * ⚠ 0행 요청도 5.5초가 걸리므로 **조건 검증만으로는 상한이 생기지 않는다.**
 *   분포에 의존하지 않는 방어선은 이 타임아웃뿐이다.
 */
export const QUERY_TIMEOUT_MS = Number(process.env.PBOM_WEEKLY_TIMEOUT_MS) || 20000;

/** 응답 행 상한 — 기본 조회(16,468행)를 넘되 한 달치(23만행)는 자른다. */
export const ROW_CAP = Number(process.env.PBOM_WEEKLY_ROW_CAP) || 20000;

// ─── 정렬 ────────────────────────────────────────────────────────────────────
// 🔴 원본 SP 의 최종 SELECT 에는 **`ORDER BY` 가 아예 없다**(K개발3 정적 확증 + 내 라이브 실측).
//    동일 입력 2회 실행 시 16,468행 중 **15,136행(91.9%)의 위치가 바뀐다.**
//
//    2003774 는 `ORDER BY ItemNo` 가 있어 "동률만" 비결정적이었고, 그래서 사본 SP 에
//    5키 `ORDER BY` 를 넣어 원본 순서를 **보존**했다. 여기는 다르다 —
//    **원본에 순서 의도가 없으므로 "원본과 같은 순서"라는 목표 자체가 성립하지 않는다.**
//
//    → 그래서 앱 계층 정렬이 정당하다(2003774 에서 앱 정렬을 폐기한 이유는
//      "SQL 정렬을 흉내내다 27.1% 어긋나서"였는데, 흉내낼 원본 정렬이 없다).
//    → 다만 **행 상한 절단이 매번 다른 행을 자르는 것**은 막아야 하므로 정렬은 필수다.
export const SORT_KEYS = ['SerialNo', 'PItemNo', 'ItemNo', 'BomOrderSeq', 'BomOrderSerl'];

function cmp(a, b) {
  for (const k of SORT_KEYS) {
    const x = a[k], y = b[k];
    if (x === y) continue;
    if (x === null || x === undefined) return -1;
    if (y === null || y === undefined) return 1;
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    const r = String(x).localeCompare(String(y), 'ko-KR');
    if (r !== 0) return r;
  }
  return 0;
}

/**
 * ★ `POYN` vs `POYn` 대소문자 함정 (K개발3 발견)
 *
 * 원본 그리드 `DataFieldName` 은 **`POYn`** 인데 SP 출력 컬럼은 **`POYN`** 이다.
 * SQL Server 는 CI 콜레이션이라 무관하지만 **JSON/JS 는 대소문자를 구분**한다 —
 * 화면에서 `row.POYn` 으로 읽으면 **오류 없이 `undefined`(빈칸)** 이 된다.
 * 다른 39열은 대소문자까지 일치하므로 이 한 열만 별칭을 만들어 둔다.
 */
function normalizeRow(r) {
  if (r && r.POYN !== undefined && r.POYn === undefined) r.POYn = r.POYN;
  return r;
}

/**
 * 자재정보주간 조회.
 * @returns {Promise<{columns, rows, totalRowCount, truncated}>}
 */
export async function queryPbomWeekly(pool, params = {}, opts = {}) {
  const fields = toWeeklyEnvelope(params);
  const raw = await execQuerySp(pool, SP_NAME, fields, { timeoutMs: QUERY_TIMEOUT_MS, ...opts });
  const total = raw.length;
  const sorted = raw.map(normalizeRow).sort(cmp);
  const rows = sorted.slice(0, ROW_CAP);
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { columns, rows, totalRowCount: total, truncated: total > ROW_CAP };
}

/** yyyymmdd 형식인가 */
export function isYmd(s) {
  return /^\d{8}$/.test(String(s ?? ''));
}

/** yyyymmdd 두 개의 일수 차이(To - From). 형식이 아니면 null */
export function rangeDays(from, to) {
  if (!isYmd(from) || !isYmd(to)) return null;
  const d = (s) => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T00:00:00Z`);
  const a = d(from), b = d(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b - a) / 86400000);
}

/** 오늘(yyyymmdd) — 원본 DefaultValue `YMD` 토큰의 의미 */
export function todayYmd(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`;
}
