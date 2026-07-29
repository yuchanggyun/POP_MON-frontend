// frontend/lib/ebomSummary.mjs
// Summarized 설계BOM조회_evdm (PgmSeq 2003393 / FrmPDSummarizedEBOM_evdm) SP 계약. READ-ONLY.
// SP: evdm_SPDSummarizedEBOMQuery (svc 2002876/1, ServiceType 131003 Data 직결)
//   → 내부에서 BOM 전개 엔진 EVDM_SPDEBOMSpread(@PartNo, @BIZ_GROUP) 호출
//   실측 근거: docs/bomhub-basic-web/probes/screen_2003393.md
//
// 이 화면은 **제품번호 하나를 받아 설계BOM을 하위 레벨까지 전개**해 보여준다.
// 소스는 PLM 1세대 인터페이스 `EVDM_TPPLM_EBOM_IF`(운영 1,349,167행 / 상위품번 83,865개, 오늘도 유입 중).
//
// ★ 2003774(구매입고현황)의 방어 장치를 복사하지 않았다. 운영 실측이 정반대 결론을 냈다:
//     · 최악 응답 3.9초 (IF행 최대 1,044 짜리 품번) — TOP N 절단 불필요
//     · 정렬 결정적 (동일 입력 3회 순서 불일치 0) — ORDER BY 사본 불필요
//     · 조건을 비워도 최대 7행 — 좁힘 가드·선택도 판정 불필요
//   ⚠ 같은 SP 가 **개발 DB 에서는 10분을 넘겼다.** 개발 수치로 설계했다면 전부 만들었을 것이다.
import { execQuerySp } from './ksXml.mjs';

export const SP_NAME = 'evdm_SPDSummarizedEBOMQuery';

/**
 * SP 가 소비하는 DataBlock2 필드 (OPENXML WITH 실측 12필드 중 이 경로가 실제로 쓰는 것).
 * 화면 컨트롤은 제품번호(txtItemNo)·사업부문(txtSBizUnit) 2개뿐이고,
 * SP 는 최종적으로 `EXEC EVDM_SPDEBOMSpread @PartNo=@ItemNo, @BIZ_GROUP=@BizUnit` 만 태운다.
 */
export const EBOM_FIELDS = ['ItemNo', 'BizUnit', 'ItemBomRev', 'Qty'];

/**
 * SP 내부 기본값 강제 규칙(본문 실측):
 *   ItemBomRev 가 NULL/빈값 → '00'
 *   Qty 가 0/NULL → 1.0
 * 웹에서 굳이 채워 보내지 않고 SP 기본 분기를 타게 둔다 — 원본 화면도 위젯이 없다.
 */
const DEFAULTS = { ItemNo: '', BizUnit: 0, ItemBomRev: '', Qty: 0 };

export function toEbomEnvelope(params = {}) {
  const out = {};
  for (const k of EBOM_FIELDS) {
    const v = params[k];
    out[k] = v === undefined || v === null || v === '' ? DEFAULTS[k] : v;
  }
  return out;
}

/**
 * ★ 화면 BizUnit → PLM BIZ_GROUP 매핑.
 *
 * `EVDM_SPDEBOMSpread` 본문에서 그대로 옮긴 것이고 운영 실측으로 4종 검증했다.
 * **이 표를 모르면 화면이 항상 0행을 준다** — 조사 중 매핑을 짐작해 넣었다가 0행이 나와
 * "SP 결함"으로 오독할 뻔했다(실제로는 내 입력 오류였다).
 *
 * 여기서는 **검증용으로만** 쓴다. SP 에 보내는 값은 화면의 BizUnit 그대로다(SP가 내부에서 변환).
 * ⚠ 33 과 2 가 같은 '5000' 으로 간다 — 두 사업부문이 같은 결과를 주는 것은 정상이다.
 */
export const BIZUNIT_TO_BIZGROUP = {
  1: '2000',   // CPT
  2: '5000',   // 특장
  5: '1000',   // ATT
  6: '3000',   // TC
  7: '7000',   // RD
  8: '6000',   // 소재
  9: '4000',   // 중장비
  10: '9000',  // 발전기
  11: '10000', // 트럭
  17: '12000', // 트럭
  25: '13000', // 믹서트럭
  33: '5000',  // 특장과 동일
};

/**
 * ★ 3세대(PLM3th) 매핑 — `EVDM_SPDEBOM3thSpread` 본문 실측.
 *
 * 1세대와 **10개 vs 12개**로 다르다. `17`(트럭)·`33`(특장 별칭)이 **없다.**
 * 즉 3세대 화면(2003548)에서 그 두 사업부문을 고르면 **항상 0행**이다.
 * 두 화면이 "같은 기능의 1세대/3세대"라고 매핑까지 같다고 가정하면 안 된다 — 실측이 다르다.
 */
export const BIZUNIT_TO_BIZGROUP_3TH = {
  1: '2000', 2: '5000', 5: '1000', 6: '3000', 7: '7000',
  8: '6000', 9: '4000', 10: '9000', 11: '10000', 25: '13000',
};

// ─── 세대별 설정 ────────────────────────────────────────────────────────────────
// 두 화면(2003393 1세대 / 2003548 3세대)은 **입력 계약과 출력 30컬럼이 동일**하다(운영 실행으로 확인).
// 다른 것은 ① SP 이름 ② PgmSeq ③ BizUnit 매핑 ④ 소스 인터페이스뿐이라, 그 넷만 설정으로 분리한다.
//
// ⚠ 설계자1 ARCH-02 경고("조건을 파라미터화한 범용 빌더는 두 번째 복제본이 된다")를 의식했다.
//   여기서 파라미터화하는 것은 **SQL 조건절이 아니라 상수(SP명·매핑표)** 다. 조건절은 SP 안에 있고
//   웹이 흉내내지 않는다. 그리고 "출력 30컬럼 동일"이라는 전제는 스모크가 **양쪽 다 검사**한다 —
//   전제가 깨지면 빨간불이 뜬다.
/**
 * 세대별 설정의 형태.
 *
 * `bizMap` 을 `Record<number,string>` 으로 둔 것이 핵심이다. 두 세대의 매핑은 **키 집합이 다르므로**
 * (1세대 12개 / 3세대 10개) 한쪽 상수의 리터럴 타입을 그대로 파라미터 타입으로 쓰면
 * 다른 쪽을 넘길 때 "17·33 이 없다"며 컴파일이 막힌다. 키 차이는 결함이 아니라 **실측된 사실**이다.
 *
 * @typedef {Object} EbomGeneration
 * @property {string} key
 * @property {string} sp
 * @property {number} pgmSeq
 * @property {Record<number, string>} bizMap
 * @property {string} source
 * @property {string} label
 */

/** @type {EbomGeneration} */
export const EBOM_GEN1 = {
  key: 'gen1',
  sp: 'evdm_SPDSummarizedEBOMQuery',
  pgmSeq: 2003393,
  bizMap: BIZUNIT_TO_BIZGROUP,
  source: 'EVDM_TPPLM_EBOM_IF',
  label: '설계BOM(1세대)',
};
/** @type {EbomGeneration} */
export const EBOM_GEN3 = {
  key: 'gen3',
  sp: 'evdm_SPDSummarizedEBOM3thQuery',
  pgmSeq: 2003548,
  bizMap: BIZUNIT_TO_BIZGROUP_3TH,
  source: 'EVDM_TPPLM_EBOM_THIRD_IF',
  label: '설계BOM(PLM3세대)',
};

/**
 * SP 가 인식하는 사업부문인가 — 매핑에 없는 값은 BOM 전개가 아예 안 된다(항상 0행).
 * @param gen 생략 시 1세대 기준(기존 호출부 호환)
 */
export function isSupportedBizUnit(bizUnit, gen = EBOM_GEN1) {
  return Object.prototype.hasOwnProperty.call(gen.bizMap, Number(bizUnit));
}

/**
 * 조회 1건의 실행 상한(ms).
 *
 * 운영 실측 최악이 3,908ms(IF행 최대 1,044 품번)이므로 15초면 4배 여유다.
 * 좁힘 가드가 없는 화면이라 **이것이 유일한 분포 비의존 방어선**이다 —
 * 데이터가 늘어 BOM 이 깊어지면 조건 검증으로는 막을 수 없고 시간만이 상한을 준다.
 */
export const QUERY_TIMEOUT_MS = Number(process.env.EBOM_SUMMARY_TIMEOUT_MS) || 15000;

/**
 * 3세대 조회 상한 — 운영 실측 최악 **1,504ms**(272행)라 1세대(3.9초)보다 가볍다.
 * 그래도 분포 비의존 방어선은 있어야 하므로 10초로 둔다.
 */
export const QUERY_TIMEOUT_MS_3TH = Number(process.env.EBOM_SUMMARY_3TH_TIMEOUT_MS) || 10000;

/**
 * Summarized 설계BOM 조회 (1세대/3세대 공용).
 *
 * @param gen `EBOM_GEN1`(기본) 또는 `EBOM_GEN3`
 * @returns {Promise<{columns: string[], rows: any[]}>}
 *   columns 는 런타임 결정(정적 그리드 금지). 양쪽 다 실측 30컬럼이지만
 *   SP 개정 시 조용히 깨지지 않도록 고정 목록을 박지 않는다(검증은 스모크가 한다).
 */
export async function queryEbomSummary(pool, params = {}, opts = {}, gen = EBOM_GEN1) {
  const fields = toEbomEnvelope(params);
  const timeoutMs = gen.key === 'gen3' ? QUERY_TIMEOUT_MS_3TH : QUERY_TIMEOUT_MS;
  const rows = await execQuerySp(pool, gen.sp, fields, { timeoutMs, ...opts });
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { columns, rows };
}
