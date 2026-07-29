// frontend/lib/specBomList.mjs
// 사양BOM조회_EVDM (PgmSeq 2003268 / FrmPDSpecBomStructureList_evdm) SP 계약. READ-ONLY.
//
// 화면 구조(원본 실측): **마스터-디테일 2시트**
//   시트 161 (DataBlock1) 마스터 = 사양구조 목록  → 기존 /api/bom-hub-query/spec-structures 재사용
//   시트 4   (DataBlock3) 디테일 = 사양 상세 매트릭스 → 이 모듈
//
// SP: EVDM_SPDSpecOrderInfoItemListAll (svc 2002737/1, ServiceType 131003 Data 직결)
//   실측 근거: docs/bomhub-basic-web/probes/screen_2003268.md
//
// ★ 이 SP 는 **희소행렬(sparse matrix)을 3개 결과셋으로 나눠** 돌려준다. 흔한 "행 배열"이 아니다.
//
//   [1] 열 정의  ColIDX, Title, TitleSeq          예) 0, '37ZX_#1033', '20011519#1033'  ← 제작호기
//   [2] 행 정의  RowIDX, SpecSeq, SpecSerl, SpecGroupName, ManageCodeName,
//                SpecDetailName, SpecDetailNameK                                        ← 사양 상세
//   [3] 셀 값    RowIDX, ColIDX, Value                                                   ← 품번
//
//   즉 화면은 [행=사양 상세] × [열=제작호기] 매트릭스이고 셀에 품번이 들어간다.
//   전개하면 최대 276×254=70,104칸인데 값이 있는 셀은 34,405개(49%)뿐이라 **희소하게 전송**한다.
//   → 서버에서 2차원 배열로 펼치지 않는다. 펼치면 페이로드가 2배가 되고 대부분 null 이다.
import { execQuerySpAllRecordsets } from './ksXml.mjs';

export const SP_NAME = 'EVDM_SPDSpecOrderInfoItemListAll';

/**
 * SP 가 실제로 소비하는 DataBlock1 필드 화이트리스트 (OPENXML WITH 실측 3필드).
 * 개발/운영 본문 대조 결과 이 계약은 문자 단위로 동일하다(probe §4.3).
 */
export const DETAIL_FIELDS = ['BizUnit', 'SpecSeq', 'ModelSeq'];

/** 화면 컨트롤에 위젯이 없는 필드의 기본값. 원본 _TCAPgmControls 에 DefaultValue 설정은 0건이다. */
const DEFAULTS = { BizUnit: 0, SpecSeq: 0, ModelSeq: 0 };

export function toDetailEnvelope(params = {}) {
  const out = {};
  for (const k of DETAIL_FIELDS) {
    const v = params[k];
    out[k] = v === undefined || v === null || v === '' ? DEFAULTS[k] : v;
  }
  return out;
}

/**
 * 조회 1건의 실행 상한(ms).
 * 실측 최대가 713ms(BU1/SpecSeq=2002055, 276열×254행)이므로 10초면 충분히 여유롭다.
 * 2003774(25초)보다 짧게 잡는 이유: 이 화면에서 수 초가 걸린다는 것 자체가 이상 신호이기 때문이다.
 */
export const QUERY_TIMEOUT_MS = Number(process.env.SPEC_BOM_LIST_TIMEOUT_MS) || 10000;

/**
 * 사양BOM 상세 매트릭스 조회.
 *
 * ⚠ `SpecSeq` 가 없으면 SP 가 **0행**을 준다(실측: BizUnit 만 주면 전 사업부문에서 0행).
 *   이건 결함이 아니라 설계다 — 원본 화면도 마스터에서 사양구조를 선택해야 디테일이 뜬다.
 *   그래서 좁힘 가드를 따로 만들 필요가 없다. 대신 **API 계층에서 400 으로 거절**해야 한다
 *   (0행을 그대로 주면 사용자는 "데이터가 없다"고 오해한다).
 *
 * @returns {Promise<{columns, rows, cells, stats}>}
 *   columns : [{ colIdx, title, titleSeq }]  제작호기 (열)
 *   rows    : [{ rowIdx, specSeq, specSerl, specGroupName, manageCodeName,
 *                specDetailName, specDetailNameK }]  사양 상세 (행)
 *   cells   : [[rowIdx, colIdx, value], …]  희소 셀. 배열로 보내 JSON 크기를 줄인다
 *             (객체 키 반복이 없어 같은 데이터가 약 40% 작다).
 *   stats   : { colCount, rowCount, cellCount, density }
 */
export async function querySpecBomDetail(pool, params = {}, opts = {}) {
  const fields = toDetailEnvelope(params);
  const sets = await execQuerySpAllRecordsets(pool, SP_NAME, fields, {
    timeoutMs: QUERY_TIMEOUT_MS,
    ...opts,
  });

  // 결과셋이 3개가 아니면 SP 계약이 바뀐 것이다. 조용히 빈 화면을 그리지 말고 드러낸다.
  // (초판 검증에서 fetchall() 한 번만 하고 "3열짜리 이상한 결과"로 오독할 뻔했다.)
  if (!Array.isArray(sets) || sets.length < 3) {
    throw new Error(
      `${SP_NAME} 결과셋이 ${sets?.length ?? 0}개다. 3개(열정의/행정의/셀값)를 기대한다 — SP 계약 변경 가능성.`,
    );
  }
  const [colSet, rowSet, cellSet] = sets;

  const columns = colSet.map((r) => ({
    colIdx: Number(r.ColIDX),
    title: r.Title ?? '',
    titleSeq: r.TitleSeq ?? '',
  }));
  const rows = rowSet.map((r) => ({
    rowIdx: Number(r.RowIDX),
    specSeq: r.SpecSeq,
    specSerl: r.SpecSerl,
    specGroupName: r.SpecGroupName ?? '',
    manageCodeName: r.ManageCodeName ?? '',
    specDetailName: r.SpecDetailName ?? '',
    specDetailNameK: r.SpecDetailNameK ?? '',
  }));
  // 값이 빈 셀은 보내지 않는다 — 희소성이 이 계약의 요점이다.
  const cells = [];
  for (const c of cellSet) {
    const v = c.Value;
    if (v === null || v === undefined || String(v).trim() === '') continue;
    cells.push([Number(c.RowIDX), Number(c.ColIDX), String(v).trim()]);
  }

  const total = columns.length * rows.length;
  return {
    columns,
    rows,
    cells,
    stats: {
      colCount: columns.length,
      rowCount: rows.length,
      cellCount: cells.length,
      density: total > 0 ? Math.round((cells.length / total) * 1000) / 10 : 0,
    },
  };
}
