// frontend/lib/bomHubDelvIn.mjs
// BOMHub 구매입고현황_EVDM (PgmSeq 2003774 / FrmPDBomHubDelvInQuery_evdm) SP 계약.
// READ-ONLY. SP: evdm_SPDBomHubDelvInQuery (svc 2002876 m50 'DelvIn_Query', SqlScriptSeq 2004844)
//
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003774.md (2026-07-28)
//  - 입력 봉투 = /ROOT/DataBlock2, OPENXML WITH 12필드
//  - DML 대상 전부 임시테이블(#Temp_Order/#OrderTracking/#PODate_Result) → 실테이블 DML 0건
//  - 최종 결과셋 = SELECT * FROM #Temp_Result WHERE (@PartYN='0' OR PartYN=@PartYN) ORDER BY ItemNo
//    → 컬럼은 SP가 결정. 프론트에서 정적 컬럼 목록을 박지 말고 meta.columns 로 내려준다.
import sql from 'mssql';
import { execQuerySp } from './ksXml.mjs';
import { warnOnDrift } from './spDrift.mjs';
import DELVIN_DRIFT_FIXTURE from './__fixtures__/sp-drift/evdm_SPDBomHubDelvInQuery_WEB.json' with { type: 'json' };

export { DELVIN_DRIFT_FIXTURE };

/**
 * SP가 실제로 소비하는 DataBlock2 필드 화이트리스트.
 * ★ SrartDate 는 원본 SP의 오타를 그대로 따른 계약이다. 절대 StartDate 로 고치지 말 것
 *   (OPENXML WITH 절이 SrartDate 로 선언되어 있어 이름이 다르면 NULL 로 들어가 기간조건이 무시된다).
 */
export const DELVIN_FIELDS = [
  'BizUnit',
  'SpecSeq',
  'ModelSeq',
  'SerialNoFrom',
  'SerialNoTo',
  'SrartDate',
  'EndDate',
  'InOutCheckYN',
  'PartYN',
  'POYn',
  'IsStop',
  'PDYn',
];

/** 화면 컨트롤에 없는 필드의 기본값 — 화면(2003774)에는 위젯이 없어 SP 기본 분기를 타야 하는 것들 */
const DEFAULTS = {
  BizUnit: 0,
  SpecSeq: 0,
  ModelSeq: 0,
  SerialNoFrom: '',
  SerialNoTo: '',
  SrartDate: '',
  EndDate: '',
  // ★ 원본 화면 기본값 준수 (2026-07-28 `_TCAPgmControls`(PgmSeq=2003774) 실측):
  //     txtInOutCheckYN.DefaultValue = '1'  ← 출하완료제외가 **체크된 상태로 열린다**
  //     txtPartYN.DefaultValue       = ''   ← 미입고는 해제 상태
  //   초판은 둘 다 '0' 이었고, 이 값 하나로 행수가 10배 어긋났다(R02 QA 지적7).
  //   실측: 기종 ERL18C 조회 시 '0' → 18,727행 / '1' → 1,818행.
  InOutCheckYN: '1', // 화면 체크박스(txtInOutCheckYN) '출하완료제외' — 원본 DefaultValue='1'
  // ⚠ PartYN 은 원본 DefaultValue 가 `''`(빈값)이지만 **여기서는 '0' 으로 치환해야 한다.**
  //   R04 QA 실측: 빈 문자열을 그대로 보내면 **0행**이 나온다.
  //   SP 최종 필터가 `WHERE (@PartYN='0' OR PartYN=@PartYN)` 라, '' 는 어느 쪽도 만족시키지 못한다.
  //   원본 클라이언트는 체크박스 컨트롤이 미체크를 '0' 으로 직렬화해 보내므로 SP 에는 '0' 이 도착한다.
  //   즉 '0' 이 원본 **동작**과 같고, `''` 는 원본 **저장값**일 뿐이다. 되돌리면 화면이 빈다.
  PartYN: '0',       // 화면 체크박스(txtPartYN) '미입고' — 원본 DefaultValue='' 이나 위 이유로 '0' 전송
  POYn: '0',
  IsStop: '0',
  PDYn: '0',
};

/** 입력값을 SP 계약 형태로 정규화 — 화이트리스트 밖 키는 버린다(임의 필드 주입 차단). */
export function toDelvInEnvelope(params = {}) {
  const out = {};
  for (const k of DELVIN_FIELDS) {
    const v = params[k];
    out[k] = v === undefined || v === null || v === '' ? DEFAULTS[k] : v;
  }
  // 호기 From~To: SP가 내부에서 '#'을 제거하므로 웹에서도 굳이 넣지 않는다(입력은 그대로 전달).
  return out;
}

/**
 * SP가 반환하는 최대 행수 — 사본의 `SELECT TOP 20000` 과 반드시 같은 값이어야 한다.
 * 이 값에 도달하면 뒤에 더 있는지 알 수 없다(SP가 잘라서 주므로 총건수를 알 수 없음).
 */
export const SP_TOP_N = 20000;

/**
 * 구매입고현황 조회.
 *
 * ★ 2026-07-28 사본으로 전환: `evdm_SPDBomHubDelvInQuery` → `evdm_SPDBomHubDelvInQuery_WEB`
 *   (사장 결재 `ap-ms44tinkxan`, 운영 배포 완료. 근거: docs/bomhub-basic-web/web-sp/DEPLOY.md)
 *   사본은 SQL에서 `TOP 20000` + `ORDER BY` 5키로 처리한다. 따라서 호출부는
 *   **앱 계층에서 다시 정렬하면 안 된다** — JS localeCompare 는 DB 콜레이션과 27.1% 어긋난다.
 *
 * @returns {Promise<{columns: string[], rows: any[], atCap: boolean}>}
 *   - columns : 런타임 결정(정적 그리드 금지)
 *   - rows    : SQL이 정렬·절단한 결과. **재정렬 금지**
 *   - atCap   : rows.length 가 SP_TOP_N 에 도달했는가.
 *               true 면 **총건수는 알 수 없다**(SP가 잘랐으므로). false 면 rows.length 가 곧 총건수다.
 */
/**
 * 조회 1건의 실행 상한(ms).
 *
 * 조회조건 검증은 "입력이 얼마나 넓은가"를 보지만, 실제 비용은 **데이터 분포**가 결정한다.
 * 실측에서 호기 1개짜리 정상 요청도 20,000행/5.6초, 기종 ERL53C 는 7.2초가 나온다.
 * 그래서 조건 검증만으로는 상한이 생기지 않는다 — 분포에 의존하지 않는 방어선이 따로 필요하다.
 *
 * 25초 근거: 정상 사용의 실측 최대가 11.9초(호기 소범위)이므로 약 2배 여유.
 * 풀 전역값(60초)보다 짧아야 의미가 있으므로 요청 단위로 지정한다.
 */
export const QUERY_TIMEOUT_MS = Number(process.env.BOMHUB_DELVIN_TIMEOUT_MS) || 25000;

export async function queryDelvIn(pool, params = {}, opts = {}) {
  // 드리프트 감시 — 웹이 복사해 온 SP 조건절이 운영에서 바뀌었는지 본다(설계자1 ARCH-02 §1.4).
  // ⚠ 비차단이다. 조회를 세우지 않고 서버 로그에 경고만 남긴다 —
  //   드리프트는 "지금 답이 틀렸다"가 아니라 "전제가 흔들렸다"는 신호이고,
  //   운영 조회를 막는 부작용이 감시의 이득보다 크기 때문이다.
  //   프로세스당 1회만 검사하므로 요청 오버헤드는 사실상 0이다.
  //   실패로 드러내는 곳은 스모크(`bomHubDelvIn.probe.mjs` §7)다.
  warnOnDrift(pool, DELVIN_DRIFT_FIXTURE).catch(() => {});

  const fields = toDelvInEnvelope(params);
  const rows = await execQuerySp(pool, 'evdm_SPDBomHubDelvInQuery_WEB', fields,
    { timeoutMs: QUERY_TIMEOUT_MS, ...opts });
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { columns, rows, atCap: rows.length >= SP_TOP_N };
}

// ─── 호기 범위 선택도 판정 (2026-07-28 R04 — QA R02 지적2·5 근본 대응) ───────────────
//
// [문제] 웹이 "호기 From·To 가 둘 다 비어있지 않으면 좁혀졌다"고 **글자만 보고** 판정했다.
//        실측 반증(BizUnit=2, 전체 155호기):
//            serialNoFrom=0 & serialNoTo=z     → 154호기 통과 (99.4%)
//            serialNoFrom=0 & serialNoTo=9999  → 151호기 통과 (97.4%)
//        즉 "범위를 입력했다"와 "실제로 좁혀졌다"는 전혀 다른 명제다.
//        가드가 4번 뚫린(SpecSeq → '#' → '0' → 전각 '＃') 뿌리가 여기다.
//
// [해법] 글자를 보고 추정하지 말고, **범위가 실제 호기를 몇 개 통과시키는지 DB에게 묻는다.**
//        아래 SQL 의 **호기 조건 3줄**은 SP 원문에서 문자 하나 안 바꾸고 그대로 옮긴 것이다:
//            SELECT @SerialNoFrom = REPLACE(@SerialNoFrom, '#', '')
//            AND (@SerialNoFrom = '' OR REPLACE(A.SerialNo,'#','') >= @SerialNoFrom)
//            AND (@SerialNoTo   = '' OR REPLACE(A.SerialNo,'#','') <= @SerialNoTo)
//        같은 테이블·같은 콜레이션(Korean_Wansung_CI_AS)·같은 REPLACE 로 DB가 직접 세므로
//        **앱이 SQL 문자 규칙을 흉내낼 여지가 원천적으로 없다.**
//        전각 '＃' 이든 새 특수문자든 SP가 어떻게 보든 그대로 반영된다 — 규칙이 하나뿐이기 때문.
//
// ⚠ 이 판정의 기준 테이블 `Evdm_TPDSpecOrderInfo` 는 SP 본문에서 호기 조건이 걸리는 바로 그 테이블이다
//   (사본 SP 라인 231 `FROM Evdm_TPDSpecOrderInfo AS A`, 라인 285/289 호기 조건). 다른 테이블로 바꾸지 말 것.
//
// ⚠⚠ **"SP 원문 그대로"는 호기 조건 3줄에 한정된다** (R04 QA 지적 — 초판 주석이 과장이었다).
//    SP 는 이 테이블에 `Evdm_TPDSpecOrderInfoItem` 등을 INNER JOIN 하고 후속 필터를 더 건다.
//    이 판정 SQL 은 그 조인·필터를 **의도적으로 생략**한다. 목적이 다르기 때문이다 —
//    여기서 재는 것은 "결과가 몇 건인가"가 아니라 "입력 범위가 호기를 몇 개나 걸치는가"다.
//
//    생략의 안전성(설계자1 ARCH-02 §① 불변식 INV-1):
//      생략한 것은 전부 INNER JOIN 과 추가 필터 — **행을 줄이기만 하는 연산**이다.
//      따라서 `판정 SQL 결과 ⊇ SP 처리 집합` 이 항상 성립하고, 오차는 **과다차단(안전)** 방향으로만 난다.
//      과소차단(뚫림)은 구조적으로 일어나지 않는다.
//    ⚠ 이 불변식은 "SP 후속 단계에 호기 범위를 **다시 넓히는** 조건이 없다"에 의존한다.
//      SP 개정 시 이 전제를 먼저 확인할 것 — 깨지면 위 논거 전체가 무너진다.

// ─── 임계치 설계 (2026-07-28 R04 2차 — QA H-1 / ARCH-02 질문2 대응) ────────────────
//
// 🔴 앞선 두 번의 임계치(60 → 15)는 **근거가 무효**였다. QA·설계자1이 독립적으로 같은 지적을 했다:
//    근거로 쓴 "정상 최대 10호기(기종 ERL53C)"는 **기종 지정 요청**에서 나온 값인데,
//    이 가드는 `if (!ModelSeq)` 로 그 모집단을 **구조적으로 절대 보지 않는다.**
//    즉 가드가 보지도 않는 집단의 수치로 가드 임계치를 정했다.
//    "정상적인 호기범위 요청이 몇 호기인가"는 **한 번도 측정된 적이 없다.** 지금도 모른다.
//
// 그래서 역할을 분리했다. 모르는 것을 아는 척 하지 않는 것이 요점이다.
//
//   | 방어선 | 담당 | 성질 |
//   |---|---|---|
//   | 호기 선택도(이 상수들) | **명백한 전체 스캔 차단** | 입력 기준. 분포에 강건하게 설계 |
//   | **요청 타임아웃**(`QUERY_TIMEOUT_MS`) | **실제 비용 상한** | 분포 **비의존**. 진짜 방어선 |
//
//   QA 실측이 이 분리의 근거다: 15호기(11.9초)와 34호기(11.9초)의 **비용이 같았다.**
//   호기 1개짜리 정상 요청도 20,000행/5.6초다. → 호기 수는 비용의 대리지표가 못 된다.
//   비용을 제한하는 것은 타임아웃이고, 선택도 판정은 "전체를 훑으려는 의도"만 거른다.
//
// 판정 규칙(분포 무관하게 성립하도록 절대값 + 비율 병용):
//   matched = 0                        → NO_SERIAL (없는 호기)
//   matched <= SERIAL_ALWAYS_OK        → 통과      (작은 사업부문 보호)
//   matched >  SERIAL_MAX_ABS          → 차단
//   matched >= total * SERIAL_MAX_RATIO→ 차단      (사업부문 크기에 무관)
//
// 2026-07-28 운영 실측 — **출하완료제외와 무관한 일관된 값**(H-2 수정 후):
//
//   | 입력              | BizUnit=2(총 155) | BizUnit=1(총 393) | 판정 |
//   |-------------------|------------------:|------------------:|------|
//   | 0 ~ z             |               154 |               392 | 차단(절대+비율) |
//   | 0 ~ 9999          |               151 |               382 | 차단 |
//   | 0001 ~ 0132       |               100 |               123 | 차단(절대) |
//   | 2026_001~2026_015 |                15 |                 0 | 통과 |
//   | 2026_001~2026_005 |                 5 |                 0 | 통과 |
//   | 정확 1건          |                 1 |                 0 | 통과 |
//
//   비율 규칙이 필요한 이유: 작은 사업부문(BU10=11호기, BU5=23호기)에서는 `0~z` 가
//   절대값 30을 넘지 않는다. 비율이 없으면 그 사업부문만 전체 스캔이 뚫린다.
//   절대 하한(ALWAYS_OK)이 필요한 이유: 그 반대로 작은 사업부문에서 정상 조회가
//   비율에 걸려 과잉 차단되는 것을 막는다.

/** 이 이하는 무조건 통과 — 작은 사업부문에서 정상 조회가 비율 규칙에 걸리지 않게 한다. */
export const SERIAL_ALWAYS_OK = 10;
/** 절대 상한. 이보다 많으면 사업부문 크기와 무관하게 차단. */
export const SERIAL_MAX_ABS = 30;
/** 사업부문 전체 호기 대비 비율 상한. 작은 사업부문의 전체 스캔을 막는다. */
export const SERIAL_MAX_RATIO = 0.5;

/** @deprecated 하위호환용(기존 스모크 참조). 새 판정은 위 3상수를 쓴다. */
export const SERIAL_MAX = SERIAL_MAX_ABS;

/**
 * 선택도 판정 결과를 해석한다. API·테스트가 같은 규칙을 쓰도록 여기 한 곳에만 둔다.
 * @returns {{ok:boolean, reason:'NONE'|'TOO_BROAD'|null}}
 */
export function judgeSerialRange({ matched, total }) {
  if (matched === 0) return { ok: false, reason: 'NONE' };
  if (matched <= SERIAL_ALWAYS_OK) return { ok: true, reason: null };
  if (matched > SERIAL_MAX_ABS) return { ok: false, reason: 'TOO_BROAD' };
  if (total > 0 && matched >= total * SERIAL_MAX_RATIO) return { ok: false, reason: 'TOO_BROAD' };
  return { ok: true, reason: null };
}

/**
 * 호기 범위가 실제로 통과시키는 호기 수를 DB에 직접 조회한다.
 * @returns {Promise<{matched:number, total:number}>}
 *   matched=0 이면 존재하지 않는 호기(오타 등), matched>SERIAL_MAX 면 좁힘 실패.
 */
export async function countSerialsInRange(pool, params = {}, opts = {}) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, opts.companySeq ?? 1)
    .input('BizUnit', sql.Int, Number(params.BizUnit) || 0)
    .input('SpecSeq', sql.Int, Number(params.SpecSeq) || 0)
    .input('ModelSeq', sql.Int, Number(params.ModelSeq) || 0)
    .input('SerialNoFrom', sql.NVarChar(100), String(params.SerialNoFrom ?? ''))
    .input('SerialNoTo', sql.NVarChar(100), String(params.SerialNoTo ?? ''))
    .query(`
      /* SP evdm_SPDBomHubDelvInQuery_WEB 의 호기 조건을 그대로 옮긴 선택도 판정. READ-ONLY. */
      DECLARE @F NVARCHAR(100) = REPLACE(@SerialNoFrom, '#', '');
      DECLARE @T NVARCHAR(100) = REPLACE(@SerialNoTo,   '#', '');
      SELECT
        (SELECT COUNT(DISTINCT A.SerialNo)
           FROM Evdm_TPDSpecOrderInfo AS A WITH (NOLOCK)
          WHERE A.CompanySeq = @CompanySeq
            AND A.BizUnit    = @BizUnit
            AND (@SpecSeq  = 0 OR A.SpecSeq  = @SpecSeq)
            AND (@ModelSeq = 0 OR A.ModelSeq = @ModelSeq)
            AND (@F = '' OR REPLACE(A.SerialNo, '#', '') >= @F)
            AND (@T = '' OR REPLACE(A.SerialNo, '#', '') <= @T)
            /* ⚠ 출하완료제외(@InOutCheckYN)는 **일부러 반영하지 않는다** — R04 QA 지적 H-2.
               반영했더니 같은 호기 범위가 체크박스 상태에 따라 5호기 ↔ 100호기로 20배 흔들렸다.
               사용자 입장에서 "범위를 바꾸지 않았는데 갑자기 너무 넓다"는 오류가 나는 건 버그다.
               이 판정의 목적은 **입력 범위가 얼마나 넓은가**이지 결과가 몇 건인가가 아니므로,
               항상 전체 호기 기준으로 센다(= 판정이 조회 옵션과 무관하게 항상 같다). */
        ) AS matched,
        (SELECT COUNT(DISTINCT A.SerialNo)
           FROM Evdm_TPDSpecOrderInfo AS A WITH (NOLOCK)
          WHERE A.CompanySeq = @CompanySeq AND A.BizUnit = @BizUnit
        ) AS total;
    `);
  const row = r.recordset?.[0] ?? {};
  return { matched: Number(row.matched) || 0, total: Number(row.total) || 0 };
}
