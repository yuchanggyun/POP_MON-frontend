// frontend/lib/bomHubProgress.mjs
// BOMHub 진행현황_EVDM (PgmSeq 2003568 / FrmPDGroupStructureProgressStatus_evdm) SP 계약. READ-ONLY.
// 실측 근거: docs/bomhub-basic-web/probes/screen_2003568.md
//
// ★ 탭 2개 화면이다. 원본 Lua 가 탭 인덱스로 분기해 서로 다른 SP 를 부른다:
//     local TabIDX = aKEditTab171.SelectedIndex
//     if TabIDX == 0 then RunPgmMethod('Tab1Query') else RunPgmMethod('Tab2Query') end
//   → 이벤트는 1개(`Query`)뿐이라 **이벤트 직접 연결만 보면 "SP 를 부르는 메서드가 없다"**고
//     오판하게 된다. Lua 경유 도달성을 반드시 함께 봐야 한다(PROBE-GUIDE §2.7).
//
//   Tab1 진행현황 : EVDM_SPDSpecOrderInfoProgressQuery — 단일 결과셋 32열
//   Tab2 금액합계 : EVDM_SPDSpecOrderInfPriceSUMQuery  — **희소행렬 3결과셋**(2003268과 같은 구조)
import { execQuerySp, execQuerySpAllRecordsets } from './ksXml.mjs';

export const SP_TAB1 = 'EVDM_SPDSpecOrderInfoProgressQuery';
export const SP_TAB2 = 'EVDM_SPDSpecOrderInfPriceSUMQuery';

/** 두 SP 공통 입력 (운영본 OPENXML WITH 실측, 블록 `/ROOT/DataBlock3`) */
export const PROGRESS_FIELDS = ['BizUnit', 'SpecSeq', 'ModelSeq', 'FDate', 'TDate', 'EndYN'];

/**
 * ★ `EndYN` 은 반드시 `'0'`/`'1'` 이어야 한다. `''` 를 보내면 **0행**이 된다.
 *
 *   @EndYN = ISNULL(EndYN, '0')                                   -- NULL 만 방어
 *   AND (@EndYn = '0' OR (@EndYN = '1' AND ISNULL(DvDate,'')=''))  -- '' 는 양쪽 다 거짓
 *
 * 원본 `DefaultValue` 는 `''` 지만 클라이언트가 미체크를 `'0'` 으로 직렬화하므로
 * **동작을 재현하려면 `'0'`** 을 보내야 한다(저장값이 아니라 동작이 기준).
 * 2003637 에서 같은 구조로 행수가 2.1배 어긋난 사례가 있다.
 */
const DEFAULTS = { BizUnit: 0, SpecSeq: 0, ModelSeq: 0, FDate: '', TDate: '', EndYN: '0' };

export function toProgressEnvelope(params = {}) {
  const out = {};
  for (const k of PROGRESS_FIELDS) {
    const v = params[k];
    out[k] = v === undefined || v === null || v === '' ? DEFAULTS[k] : v;
  }
  return out;
}

/**
 * 조회 상한(ms).
 * 운영 실측: 180~307행에서 0.27~1.7초. 다만 **BU1/SpecSeq=2002055 만 12.6초**로 튄다
 * (사양구조별 데이터 편차 추정, 원인 미측정). 그 사례를 감안해 20초로 잡는다.
 */
export const QUERY_TIMEOUT_MS = Number(process.env.BOMHUB_PROGRESS_TIMEOUT_MS) || 20000;

/**
 * Tab1 — 진행현황 (단일 결과셋 32열).
 * 호기별로 설계·구매 단계별 **미처리 건수 8종**을 집계한다:
 *   PDCnt(설계 미처리) · PDBomCnt(설계 미배포) · POCnt(구매 미처리) ·
 *   POReqQty(구매요청) · ApproReqQty(구매품의) · POQty(구매발주) · DelvQty(납품) · DelvInQty(입고)
 */
// ─── 정렬 ────────────────────────────────────────────────────────────────────
// 🔴 Tab1 SP 의 최종 SELECT(`FROM #Result_OrderInfo WHERE 1=1 … RETURN`)에는 **`ORDER BY` 가 없다.**
//    스모크의 결정성 검사에서 실제로 걸렸다 — 동일 입력 2회(180행)에 순서가 달랐다.
//    2003637 과 같은 상황이고, 2003774 와는 다르다:
//      2003774 → 원본에 `ORDER BY ItemNo` 가 있어 **원본 순서를 보존**해야 했다(사본 SP 로 해결).
//      여기    → 원본에 순서 의도가 **없으므로** "원본과 같은 순서"라는 목표 자체가 없다.
//                따라서 앱 계층 정렬이 정당하다. 목적은 **화면이 새로고침마다 뒤바뀌지 않게** 하는 것.
export const TAB1_SORT_KEYS = ['ModelName', 'SerialNo', 'OrderInfoSeq'];

function cmpBy(keys) {
  return (a, b) => {
    for (const k of keys) {
      const x = a[k], y = b[k];
      if (x === y) continue;
      if (x === null || x === undefined) return -1;
      if (y === null || y === undefined) return 1;
      if (typeof x === 'number' && typeof y === 'number') return x - y;
      const r = String(x).localeCompare(String(y), 'ko-KR');
      if (r !== 0) return r;
    }
    return 0;
  };
}

export async function queryProgressTab1(pool, params = {}, opts = {}) {
  const fields = toProgressEnvelope(params);
  const raw = await execQuerySp(pool, SP_TAB1, fields, { timeoutMs: QUERY_TIMEOUT_MS, ...opts });
  const rows = raw.slice().sort(cmpBy(TAB1_SORT_KEYS));
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { columns, rows };
}

/**
 * Tab2 — 금액합계 (**희소행렬 3결과셋**).
 *
 *   [1] 열 정의  ColIDX, Title, TitleSeq
 *   [2] 행 정의  RowIDX, ModelSeq, ModelName, SerialNo   ← 원본 시트 206(DataBlock5)과 대응
 *   [3] 셀 값    RowIDX, ColIDX, Amt
 *
 * ⚠ `fetchall()` 한 번이면 열 정의만 받고 데이터를 통째로 놓친다 — `execQuerySpAllRecordsets` 필수.
 *   2003268 에서 같은 함정을 겪었다.
 *
 * @returns {{columns, rows, cells, stats}} — 2003268 과 동일한 희소 계약
 */
export async function queryProgressTab2(pool, params = {}, opts = {}) {
  const fields = toProgressEnvelope(params);
  const sets = await execQuerySpAllRecordsets(pool, SP_TAB2, fields, {
    timeoutMs: QUERY_TIMEOUT_MS, ...opts,
  });
  if (!Array.isArray(sets) || sets.length < 3) {
    throw new Error(
      `${SP_TAB2} 결과셋이 ${sets?.length ?? 0}개다. 3개(열정의/행정의/셀값)를 기대한다 — SP 계약 변경 가능성.`,
    );
  }
  const [colSet, rowSet, cellSet] = sets;
  // Tab2 도 SP 에 ORDER BY 가 없다. 다만 여기는 `RowIDX`/`ColIDX` 라는 **명시적 좌표**가 있어
  // 그것으로 정렬하면 결정적이면서 SP 가 의도한 배치를 그대로 따른다(임의 기준을 만들 필요가 없다).
  const columns = colSet
    .map((r) => ({ colIdx: Number(r.ColIDX), title: r.Title ?? '', titleSeq: r.TitleSeq ?? '' }))
    .sort((a, b) => a.colIdx - b.colIdx);
  const rows = rowSet
    .map((r) => ({
      rowIdx: Number(r.RowIDX), modelSeq: r.ModelSeq, modelName: r.ModelName ?? '', serialNo: r.SerialNo ?? '',
    }))
    .sort((a, b) => a.rowIdx - b.rowIdx);
  // 값이 없는 셀은 보내지 않는다(희소 전송) — 2003268 과 같은 이유
  const cells = [];
  for (const c of cellSet) {
    const v = c.Amt;
    if (v === null || v === undefined || String(v).trim() === '') continue;
    cells.push([Number(c.RowIDX), Number(c.ColIDX), Number(v)]);
  }
  const total = columns.length * rows.length;
  return {
    columns, rows, cells,
    stats: {
      colCount: columns.length, rowCount: rows.length, cellCount: cells.length,
      density: total > 0 ? Math.round((cells.length / total) * 1000) / 10 : 0,
    },
  };
}
