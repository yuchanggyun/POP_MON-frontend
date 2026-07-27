// frontend/lib/ksXml.mjs
// K-System 표준 조회 SP 호출용 XML 봉투 유틸. READ-ONLY — SP_WHITELIST 외 EXEC 불가.
// 봉투 규격(2026-07-06 .206 실측): element-centric(xmlFlags=2),
//   EXEC <sp> @xmlDocument, @xmlFlags=2, @ServiceSeq, @WorkingTag='Q',
//        @CompanySeq=1, @LanguageSeq=1, @UserSeq=0, @PgmSeq=2003435
import { sql } from './db.mjs';

const PGM_SEQ = 2003435; // FrmPDGroupStructureQMergeOne_evdm (BOMHub조회-호기별)

/** 조회 전용 SP 화이트리스트 — 2026-07-06 .206 소스 전수검사(실테이블 DML 0건) 통과분만 등록 */
// 2026-07-06 웹 전용 _WEB SP로 교체 (원본 복사+튜닝, 동등성 전컬럼 검증 완료 — 원본 SP는 불변)
// 2026-07-07 BOMHub MRP(/bom-hub-mrp) 6종 추가 — 중첩 SP 포함 실테이블 DML 0건 재검증 (docs/erp-mrp-web/probes/agent1·3)
export const SP_WHITELIST = {
  Evdm_SPDSpecMQuery_WEB: { serviceSeq: 2002727, block: 'DataBlock1' },
  EVDM_SPDSpecOrderInfoQuery_WEB: { serviceSeq: 2002728, block: 'DataBlock2' },
  evdm_SPDPBOMALLQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // /bom-hub-query 클램프 사업부 — 원본(EVDM_SPDGroupStructureClampPbomQuery) write 블록 제거 후 배포·검증분.
  // read-only 확정: canary A(evdm_TPDSpecBomOrderBuyReq) delta 0 x5 EXEC, 73컬럼/266행 실측.
  // 근거: docs/superpowers/specs/_discovery/2026-07-27-clamp-web-deploy-verify.log
  EVDM_SPDGroupStructureClampPbomQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // /bom-hub-query 일반 사업부 — 원본(evdm_SPDSummarizedEBOMPBOMQuery) write 블록 제거 후 배포·검증분.
  // read-only 확정: canary A(evdm_TPDSpecBomOrderBuyReq) delta 0 x13 EXEC, 73컬럼/최대 8,357행 실측.
  // 근거: docs/superpowers/specs/_discovery/2026-07-28-general-web-deploy-verify.log
  evdm_SPDSummarizedEBOMPBOMQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
  // buyreq(일괄품의, 2003497) 자재생산BOM 집계 — 원본 읽기전용 검증(probe §5)·이미 ORDER BY(§1.3). _WEB 불요.
  evdm_SPDPBOMChkQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  EVDM_SPDBomHubMRPQuery: { serviceSeq: 2003182, block: 'DataBlock1', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemPODateQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SPDBomHubMRPItemDetailQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003695 },
  EVDM_SDAItemRevStkQtyQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003700 },
  EVDM_SDAItemWHStkQtyQuery: { serviceSeq: 2003182, block: 'DataBlock2', pgmSeq: 2003706 },
  // /bom-hub-mrp-sim(2003695) 호기 다중선택 MRP 시뮬레이션 — 신규 조회전용 SP(원본3종 합본, DML0), 동등성 게이트 PASS (docs/erp-mrp-web/sim-sp)
  EVDM_SPDBomHubMRPSimulate_WEB: { serviceSeq: 0, block: 'DataBlock2', pgmSeq: 0 },
  // v2: @CalcMode(1=총소요/2=진행반영) 추가 — Task1~2 .206·사본 배포 완료
  EVDM_SPDBomHubMRPSimulateV2_WEB: { serviceSeq: 0, block: 'DataBlock2', pgmSeq: 0 },
  // pu-poreq(구매요청 점프+단건조회) — probe screen_1125_poreq.md §1/§3 근거, 읽기전용 검증분(실테이블 DML 0건)
  evdm_SPDPBOMJumpQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  _SPUORDPOReqQuery: { serviceSeq: 2357, block: 'DataBlock1', pgmSeq: 1125 },
  _SPUORDPOReqItemQuery: { serviceSeq: 2357, block: 'DataBlock2', pgmSeq: 1125 },
  // sl-invoice(거래명세서 점프+사전통제) — probe screen_2002821_invoice.md §1.2 + invoice_206_contract.md §6 근거, 읽기전용 검증분(실테이블 DML 0건)
  evdm_SPDPBOMInvoiceItemJumpQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 },
  // sl-invoice 사전통제 2종(여신한도/최저단가) — invoice_206_contract.md §5.1~§5.4 실테이블 DML 0건 확정(전이 호출 _SCOMProgressTracking 포함, 동적SQL 리터럴도 #temp 대상만)
  _SSLCustCreditLimitCheck: { serviceSeq: 39, block: 'DataBlock1', pgmSeq: 2002821 },
  _SSLItemMinPriceCheck: { serviceSeq: 5640, block: 'DataBlock2', pgmSeq: 2002821 },
  // sl-invoice 단건조회 3종 — probe screen_2002821_invoice.md §3 + invoice_206_contract.md §9(T2b, 2026-07-16 .206 DML-0 감사) 근거.
  // T2가 판정보류(브리프 금지조항)했던 것을 T2b가 해소: 3종 전부 실테이블 DML 0건(전이호출 _SCAOpenXmlToTemp/_SCAOpenXmlToTempXML까지 동적SQL 리터럴 #temp 대상만 확인), 블록 실측이 §3과 일치.
  _SSLInvoiceQuery: { serviceSeq: 2328, block: 'DataBlock1', pgmSeq: 2002821 },
  _SSLInvoiceItemQuery: { serviceSeq: 2328, block: 'DataBlock2', pgmSeq: 2002821 },
  _SCOMSourceDailyQuery: { serviceSeq: 3181, block: 'DataBlock1', pgmSeq: 2002821 },
  // SCM 파일럿(협력사) 3종 — docs/scm-web/probes/pilot_contracts.md §3 DML-0 전수감사(중첩 EXEC 포함) 통과분.
  // CustSeq 스코핑은 lib/scm/scope.mjs 강제 주입 경유(스펙 §4) — API가 직접 CustSeq를 넣지 말 것.
  EVDM_SPUDealStatementQuery: { serviceSeq: 2000976, block: 'DataBlock1', pgmSeq: 2000955 },
  _SPDSFCWorkReportQuery: { serviceSeq: 2909, block: 'DataBlock1', pgmSeq: 1016 },
  // scm-p1b-task-3: SFC 작업지시 조회 — docs/scm-web/probes/osp_orders_contract.md Query 스텝 실측
  evdm_SSCMSFCWorkOrderQuery: { serviceSeq: 2000124, block: 'DataBlock1', pgmSeq: 2000080 },
  // scm-wr1-task-2: 실적등록 자재소요조회(1종) — docs/scm-web/probes/wr_contract.md §3/§6 DML-0 전수감사(정규식 오탐 4건 수동 재검증) 통과분.
  // CustSeq 미출력이라 enforceCustScope 후행 적용 금지 — 소유 검증은 선행 SP(evdm_SSCMSFCWorkOrderQuery) 결과로 완료된 상태에서만 EXEC.
  _SPDSFCWorkReportMatQuery: { serviceSeq: 2909, block: 'DataBlock2', pgmSeq: 2002609 },
  // scm-orders: 수주조회(협력사) 2000937 조회 — docs/scm-web/probes/orders_contract.md §3 DML-0 전수감사 통과
  // (정적 플래그 5건은 전건 `UPDATE A … FROM #temp AS A` 별칭 오탐으로 확정, 중첩 _SCOMProgressTracking은 P1 감사 상속).
  // SP의 CustSeq 필터는 런타임 유효(§4-2)하나 값 출처가 봉투 = 클라이언트 신뢰 구조라,
  // CustSeq는 lib/scm/scope.mjs 강제 주입 경유만 — API가 직접 넣지 말 것.
  EVDM_SPUORDPOListDQuery: { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2000937 },
  // scm-serial-list: 거래명세서 SerialNo 조회 2003134 — 원본 EVDM_SPUDealStatementFSCMSerialList의
  // 웹 전용 사본(docs/scm-web/web-sp/EVDM_SPUDealStatementFSCMSerialList_WEB.sql, .206 배포 2026-07-27).
  // 원본은 WHERE에서 B.CustSeq로 필터하면서 결과에는 CustSeq를 내보내지 않아 enforceCustScope가
  // 행의 소속을 검증할 수단이 없다 → 사본에 출력 1컬럼만 추가(로직 동일, 동등성 5케이스 8컬럼 전행 일치).
  // 근거: docs/scm-web/probes/serial_list_contract.md §2·§5 / 원복: DROP PROCEDURE …_WEB
  EVDM_SPUDealStatementFSCMSerialList_WEB: { serviceSeq: 2002577, block: 'DataBlock1', pgmSeq: 2003134 },
  // scm-order-status: 수주진행현황(협력사) 2001358 — svc2000954.m4 직결SP형.
  // DML-0 전수감사 통과(rest6_screens_survey.md §2, 중첩 _SCOMProgressTracking은 P1 감사 상속).
  // 스코핑 A형(봉투 신뢰) + CustSeq 출력 있음 → enforceCustScope 그대로 적용.
  EVDM_SSLOrderRegQuery: { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2001358 },
  // scm-osp-service-fees: 외주용역비 전표 현황(SCM) 2002726 — 원본 EVDM_SPDSFCOutsourcingListQuery의
  // 웹 전용 사본(docs/scm-web/web-sp/EVDM_SPDSFCOutsourcingListQuery_WEB.sql, .206 배포 2026-07-28).
  // 원본은 @UserSeq→_TDAEmpOutContract로 @LoginCustSeq를 서버측 산정해 외부사용자를 강제하지만
  // 결과에 거래처 Seq를 안 내보내 enforceCustScope가 검증 불가 → 사본에 CustSeq 출력 1컬럼만 추가.
  // ★@UserSeq 세션 전달이 기능의 전제(0이면 SP가 0행). 근거: osp_service_fees_contract.md
  EVDM_SPDSFCOutsourcingListQuery_WEB: { serviceSeq: 2000318, block: 'DataBlock1', pgmSeq: 2002726 },
  // scm-sales-ledger: 매출장(협력사) 2001277 — svc2001711.m1 직결SP형.
  // DML-0 전수감사 통과(rest6_screens_survey.md §2, 중첩 _SCOMSourceTracking은 P1 감사 상속).
  // 스코핑 A형 + CustSeq 출력 있음 → enforceCustScope 그대로. 봉투 20필드는 육안 판독 확정.
  EVDM_SPUDelvInItemListQuery: { serviceSeq: 2001711, block: 'DataBlock1', pgmSeq: 2001277 },
  // scm-purchase-ledger: 매입장(협력사) 2001278 — svc2001710.m1 직결SP형. DML-0 통과(rest6 §2).
  // ★원본 SP는 외주계약형 협력사(803계정)를 스코핑하지 못한다 — `IF _TCAUser.CustSeq<>0`
  //   조건이라 직결형 1계정만 보호되고 나머지는 봉투값이 그대로 쓰인다(전사 노출 실증,
  //   purchase_ledger_contract.md §3). 웹은 scope 강제주입+enforceCustScope로 방어한다.
  // ★IsDelvCfm은 '0' 고정 필수 — 빈값이면 SP가 조용히 0행(§2).
  EVDM_SSLInvoiceItemInfoQuery: { serviceSeq: 2001710, block: 'DataBlock1', pgmSeq: 2001278 },
  // bomhub-query Phase1 Task1.1: CP 주조회 SP — Phase0 확정 read-only(전이폐포 6종 DML-0 + 라이브 delta-0 2회,
  // docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md §CP). 클램프/일반은 web-copy/tbd라 미등록(원본 EXEC 금지).
  EVDM_SPDGroupStructure_CP_PBOMQuery: { serviceSeq: 2002876, block: 'DataBlock2' },
  // bomhub-query Phase4 Task4.1: 수주실적조회(클램프, 2003686) 주 그리드 SP — Phase0 Task0.4 확정 read-only
  // (전이폐포 4종 DML-0 + 라이브 delta-0 멱등3회, docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md §수주실적조회).
  // 입력 DataBlock3(BizUnit/SpecSeq/FDate만 실소비). 출력은 정적 SQL 동적 크로스탭(#DynamicDataSet) — 컬럼은 런타임에 결정.
  EVDM_SPDSpecOrderInfoResult_AT: { serviceSeq: 2002728, block: 'DataBlock3' },
  // bomhub-basic W1: BOMHub 구매입고현황_EVDM(2003774) 주 그리드 SP.
  // 체인 실측(2026-07-28): _TCAPgmMethodItem(138005) → svc 2002876(131003 Data) m50 'DelvIn_Query'
  //   → _TCAServiceMethodScript 직결 → SqlScriptSeq 2004844 = evdm_SPDBomHubDelvInQuery.
  //   ※ 이 화면은 KWF 브리지가 없다(NO KWF). 131003 서비스는 ServiceMethodScript 직결이 정답 체인.
  // read-only 확정: 정의 전수검사 결과 DML 대상이 #Temp_Order/#OrderTracking/#PODate_Result(임시테이블)뿐 —
  //   `UPDATE P`도 `FROM #PODate_Result AS P` 별칭이라 실테이블 DML 0건.
  // 입력 DataBlock2 실소비 12필드(OPENXML WITH 실측): BizUnit/SpecSeq/ModelSeq/SerialNoFrom/SerialNoTo/
  //   SrartDate/EndDate/InOutCheckYN/PartYN/POYn/IsStop/PDYn
  //   ★ SrartDate 는 SP 원본의 오타 그대로가 계약이다(StartDate 아님) — 고치면 조건이 무시된다.
  // 근거: docs/bomhub-basic-web/probes/screen_2003774.md
  evdm_SPDBomHubDelvInQuery: { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003774 },
  // ── 자재관리>자재출고 조회 3화면 (2026-07-28, K개발4) ──────────────────────────
  // 체인 실측: _TCAPgmMethodItem(138005) → _TCAServiceMethodScript 직결(131003 Data 서비스). KWF 브리지 없음.
  //   5369 자재출고요청조회         → svc 4594 m1 '조회' (데이터-자재출고요청현황)
  //   1037 자재출고요청품목조회(생산) → svc 3027 m1 '조회' (데이터-자재출고요청품목현황)
  //   1039 자재출고조회(자재별)      → svc 3083 m1 '조회' (데이터-자재출고품목현황)
  // 입력 블록은 3종 모두 OPENXML '/ROOT/DataBlock1' 실측.
  // read-only 확정: 중첩 EXEC 재귀 전수감사 8개 SP(_SCOMSourceTracking/_SCOMProgressTracking/
  //   _SLGGetInOutStock/_SACGetAcctTerm 포함) 실테이블 DML 0건.
  //   `UPDATE A ... FROM #TPDMMOutReq AS A` / `UPDATE #MatOutReq` 는 전부 임시테이블 대상(별칭 오탐).
  // ★ 날짜는 NCHAR(8) 'YYYYMMDD' 고정. 빈 문자열이면 SP가 전기간으로 확장되므로 API에서 필수 검증한다.
  // 근거: docs/erp-matout-web/probes/matout_contract.md §2·§3
  _SPDMMOutReqListQuery: { serviceSeq: 4594, block: 'DataBlock1', pgmSeq: 5369 },
  _SPDMMOutReqItemListQuery: { serviceSeq: 3027, block: 'DataBlock1', pgmSeq: 1037 },
  _SPDMMOutProcItemListQuery: { serviceSeq: 3083, block: 'DataBlock1', pgmSeq: 1039 },
};

export function assertWhitelisted(spName) {
  if (!Object.prototype.hasOwnProperty.call(SP_WHITELIST, spName)) {
    throw new Error(`SP not in whitelist (read-only guard): ${spName}`);
  }
  return SP_WHITELIST[spName];
}

export function escapeXml(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** { BizUnit: 2, SerialNo: 'x' } → '<ROOT><DataBlock2><BizUnit>2</BizUnit>…</DataBlock2></ROOT>' */
export function buildEnvelope(blockName, fields) {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

/** 화이트리스트 SP를 표준 봉투로 EXEC — recordset 배열 반환 */
// 요청 타임아웃 60s는 db.mjs 풀 config(requestTimeout)에서 보장
// opts.companySeq/opts.userSeq: 세션 컨텍스트 (additive — 미지정 시 기존 하드코딩 1/0과 동일)
// SCM: EVDM_SPUDealStatementQuery가 IF @CompanySeq=5 분기 보유 — 세션값 전달 필수(pilot_contracts.md §2)
export async function execQuerySp(pool, spName, fields, opts = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, opts.companySeq ?? 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, opts.userSeq ?? 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}

/**
 * 화이트리스트 SP를 서수(ordinal) 행 모드로 EXEC — 동명 중복 컬럼 SP용.
 * @returns {{columns: string[], rows: any[][]}}
 */
export async function execQuerySpArray(pool, spName, fields) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.arrayRowMode = true;
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  const result = await req.execute(spName);
  const recordset = result.recordsets?.[0] ?? [];
  const columns = (recordset.columns ?? []).map((c) => c.name);
  return { columns, rows: recordset };
}

/**
 * 화이트리스트 SP를 EXEC하고 전체 recordsets(배열의 배열)를 그대로 반환 — 다중 SELECT(피벗 헤더/행/값 등)를
 * 반환하는 SP용. execQuerySp는 result.recordset(=recordsets[0])만 반환해 2번째 이후 SELECT를 버리므로 부적합할 때 사용.
 * (bomhub-query Phase4: EVDM_SPDSpecOrderInfoResult_AT가 #DynamicColunmSet/#DynamicFixDataSet/#DynamicDataSet
 *  3개 SELECT를 순서대로 반환하는 것을 실측 — lib/bomHubOrderResult.mjs 참조)
 * @returns {Promise<any[][]>}
 */
export async function execQuerySpAllRecordsets(pool, spName, fields, opts = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, opts.companySeq ?? 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, opts.userSeq ?? 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  const result = await req.execute(spName);
  return result.recordsets ?? [];
}

/**
 * 다중 행 봉투 — 선택 호기(제품) 여러 건을 같은 block 이름으로 반복해 한 ROOT에 담는다.
 * (buyreq 화면 evdm_SPDPBOMChkQuery: #TMP_Seq에 전 행 적재 + 필터 스칼라는 마지막 행값으로 브로드캐스트 — probe §1.3)
 * { blockName: 'DataBlock2', rows: [{BizUnit:2,...}, {BizUnit:2,...}] }
 *   → '<ROOT><DataBlock2>…</DataBlock2><DataBlock2>…</DataBlock2></ROOT>'
 */
export function buildMultiRowEnvelope(blockName, rows) {
  const inner = rows
    .map((fields) => {
      const fieldsXml = Object.entries(fields)
        .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
        .join('');
      return `<${blockName}>${fieldsXml}</${blockName}>`;
    })
    .join('');
  return `<ROOT>${inner}</ROOT>`;
}

/**
 * 화이트리스트 SP를 다중 행 봉투(buildMultiRowEnvelope)로 EXEC — execQuerySp와 동일 바인딩, xml만 다중행.
 * extraScalars: 표준 8개 파라미터 외 추가 스칼라 파라미터 { [name]: { type, value } } (mssql 타입).
 */
export async function execQuerySpRows(pool, spName, rows, extraScalars = {}) {
  const meta = assertWhitelisted(spName);
  const xml = buildMultiRowEnvelope(meta.block, rows);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, meta.pgmSeq ?? PGM_SEQ);
  for (const [name, spec] of Object.entries(extraScalars)) {
    req.input(name, spec.type, spec.value);
  }
  const result = await req.execute(spName);
  return result.recordset ?? [];
}
