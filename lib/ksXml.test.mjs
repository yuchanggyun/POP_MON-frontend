// ksXml 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/ksXml.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { escapeXml, buildEnvelope, SP_WHITELIST, assertWhitelisted, execQuerySp } from './ksXml.mjs';

test('escapeXml — XML 특수문자 5종 이스케이프', () => {
  assert.equal(escapeXml(`a<b>&"'c`), 'a&lt;b&gt;&amp;&quot;&apos;c');
  assert.equal(escapeXml(123), '123');
  assert.equal(escapeXml(null), '');
  assert.equal(escapeXml(undefined), '');
});

test('buildEnvelope — element-centric 봉투 생성', () => {
  const xml = buildEnvelope('DataBlock2', { BizUnit: 2, SerialNo: '2026_002' });
  assert.equal(xml,
    '<ROOT><DataBlock2><BizUnit>2</BizUnit><SerialNo>2026_002</SerialNo></DataBlock2></ROOT>');
});

test('buildEnvelope — 값에 특수문자 포함 시 이스케이프', () => {
  const xml = buildEnvelope('DataBlock1', { SerialNo: 'A<&>B' });
  assert.ok(xml.includes('<SerialNo>A&lt;&amp;&gt;B</SerialNo>'));
});

test('SP_WHITELIST — 등재 목록 고정 (감사 없이 SP가 추가되면 여기서 깨진다)', () => {
  assert.deepEqual(Object.keys(SP_WHITELIST).sort(), [
    'EVDM_SDAItemRevStkQtyQuery',
    'EVDM_SDAItemWHStkQtyQuery',
    'EVDM_SPDBomHubMRPItemDetailQuery',
    'EVDM_SPDBomHubMRPItemPODateQuery',
    'EVDM_SPDBomHubMRPItemQuery',
    'EVDM_SPDBomHubMRPQuery',
    'EVDM_SPDBomHubMRPSimulateV2_WEB',
    'EVDM_SPDBomHubMRPSimulate_WEB',
    'EVDM_SPDGroupStructureClampPbomQuery_WEB',
    'EVDM_SPDGroupStructure_CP_PBOMQuery',
    'EVDM_SPDLabelPrint',
    'EVDM_SPDLabelPrintQuery',
    'EVDM_SPDSFCOutsourcingListQuery_WEB',
    'EVDM_SPDSpecOrderInfPriceSUMQuery',
    'EVDM_SPDSpecOrderInfoItemListAll',
    'EVDM_SPDSpecOrderInfoItemQuery_WEB',
    'EVDM_SPDSpecOrderInfoModelLstQuery',
    'EVDM_SPDSpecOrderInfoOptionMasterQuery',
    'EVDM_SPDSpecOrderInfoOptionModelQuery',
    'EVDM_SPDSpecOrderInfoProgressQuery',
    'EVDM_SPDSpecOrderInfoQuery_WEB',
    'EVDM_SPDSpecOrderInfoResult_AT',
    'EVDM_SPDSpecStructureQuery',
    'EVDM_SPUDealStatementFSCMSerialList_WEB',
    'EVDM_SPUDealStatementQuery',
    'EVDM_SPUDelvInItemListQuery',
    'EVDM_SPUORDPOListDQuery',
    'EVDM_SSLInvoiceItemInfoQuery',
    'EVDM_SSLOrderRegQuery',
    'EVDM_TPDSpecBomPartBook_FileQuery',
    'Evdm_SPDSpecBomPartBookQuery',
    'Evdm_SPDSpecBomPartBookSubQuery',
    'Evdm_SPDSpecMQuery_WEB',
    '_SCOMSourceDailyQuery',
    '_SPDMMOutProcItemGoodQuery',
    '_SPDMMOutProcItemListQuery',
    '_SPDMMOutReqGoodQuery',
    '_SPDMMOutReqItemListQuery',
    '_SPDMMOutReqListQuery',
    '_SPDMMOutReqQuery',
    '_SPDOSPMatDelvReqListQuery',
    '_SPDSFCMatProgressListQuery',
    '_SPDSFCWorkReportMatQuery',
    '_SPDSFCWorkReportQuery',
    '_SPUORDPOReqItemQuery',
    '_SPUORDPOReqQuery',
    '_SSLCustCreditLimitCheck',
    '_SSLInvoiceItemQuery',
    '_SSLInvoiceQuery',
    '_SSLItemMinPriceCheck',
    'evdm_SPDBomHubDelvInQuery',
    'evdm_SPDBomHubDelvInQuery_WEB',
    'evdm_SPDGroupStructurePBOMMatOutTracking_Query',
    'evdm_SPDGroupStructurePBOMMatOut_CP_Query',
    'evdm_SPDGroupStructurePBOMMatOut_Query',
    'evdm_SPDMMOutReqItemQuery',
    'evdm_SPDPBOMALLGroupPBOMQuery',
    'evdm_SPDPBOMALLQuery',
    'evdm_SPDPBOMALLQuery_WEB',
    'evdm_SPDPBOMAddQuery',
    'evdm_SPDPBOMChkQuery',
    'evdm_SPDPBOMEmpBuyStatusQuery',
    'evdm_SPDPBOMInvoiceItemJumpQuery',
    'evdm_SPDPBOMJumpQuery',
    'evdm_SPDPBOMWeeklyQuery',
    'evdm_SPDSummarizedEBOM3thQuery',
    'evdm_SPDSummarizedEBOMPBOMQuery_WEB',
    'evdm_SPDSummarizedEBOMQuery',
    'evdm_SPDSummarizedEBOMQuery_WEB',
    'evdm_SPDTDYexamPlanRegListQuery',
    'evdm_SPDTDYexamRegListQuery',
    'evdm_SSCMSFCWorkOrderQuery',
  ]);
});

test('SP_WHITELIST — 기존 3종 엔트리(serviceSeq/block)는 불변, pgmSeq 없음', () => {
  assert.deepEqual(SP_WHITELIST.Evdm_SPDSpecMQuery_WEB, { serviceSeq: 2002727, block: 'DataBlock1' });
  assert.deepEqual(SP_WHITELIST.EVDM_SPDSpecOrderInfoQuery_WEB, { serviceSeq: 2002728, block: 'DataBlock2' });
  assert.deepEqual(SP_WHITELIST.evdm_SPDPBOMALLQuery_WEB, { serviceSeq: 2002876, block: 'DataBlock2' });
});

test('SP_WHITELIST — BOMHub MRP 6종 신규 엔트리 (pgmSeq 포함)', () => {
  assert.equal(SP_WHITELIST.EVDM_SPDBomHubMRPQuery.pgmSeq, 2003695);
  assert.equal(SP_WHITELIST.EVDM_SPDBomHubMRPItemQuery.pgmSeq, 2003695);
  assert.equal(SP_WHITELIST.EVDM_SPDBomHubMRPItemPODateQuery.pgmSeq, 2003695);
  assert.equal(SP_WHITELIST.EVDM_SPDBomHubMRPItemDetailQuery.pgmSeq, 2003695);
  assert.equal(SP_WHITELIST.EVDM_SDAItemRevStkQtyQuery.pgmSeq, 2003700);
  assert.equal(SP_WHITELIST.EVDM_SDAItemWHStkQtyQuery.pgmSeq, 2003706);
});

test('SP_WHITELIST — sl-invoice 3종 신규 엔트리 (점프+사전통제, 읽기전용 검증분)', () => {
  assert.deepEqual(SP_WHITELIST.evdm_SPDPBOMInvoiceItemJumpQuery,
    { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003497 });
  assert.deepEqual(SP_WHITELIST._SSLCustCreditLimitCheck,
    { serviceSeq: 39, block: 'DataBlock1', pgmSeq: 2002821 });
  assert.deepEqual(SP_WHITELIST._SSLItemMinPriceCheck,
    { serviceSeq: 5640, block: 'DataBlock2', pgmSeq: 2002821 });
});

test('SP_WHITELIST — sl-invoice 단건조회 3종 신규 엔트리 (T2b, .206 DML-0 감사분)', () => {
  assert.deepEqual(SP_WHITELIST._SSLInvoiceQuery,
    { serviceSeq: 2328, block: 'DataBlock1', pgmSeq: 2002821 });
  assert.deepEqual(SP_WHITELIST._SSLInvoiceItemQuery,
    { serviceSeq: 2328, block: 'DataBlock2', pgmSeq: 2002821 });
  assert.deepEqual(SP_WHITELIST._SCOMSourceDailyQuery,
    { serviceSeq: 3181, block: 'DataBlock1', pgmSeq: 2002821 });
});

test('SP_WHITELIST — BOMHub 관리(2003430) 신규 엔트리 2종 (T3, pgmSeq 고정)', () => {
  assert.deepStrictEqual(SP_WHITELIST.EVDM_SPDSpecOrderInfoItemQuery_WEB,
    { serviceSeq: 2002732, block: 'DataBlock4', pgmSeq: 2003430 });
  assert.deepStrictEqual(SP_WHITELIST.evdm_SPDSummarizedEBOMQuery_WEB,
    { serviceSeq: 2002876, block: 'DataBlock2', pgmSeq: 2003430 });
});

test('assertWhitelisted — 목록 외 SP는 거부', () => {
  assert.throws(() => assertWhitelisted('evdm_SPDPBOMProcSave'), /whitelist/i);
  assert.doesNotThrow(() => assertWhitelisted('evdm_SPDPBOMALLQuery_WEB'));
});

// --- SCM 파일럿 (2026-07-21) ---
test('scm: 파일럿 2종 화이트리스트 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SPUDealStatementQuery'),
    { serviceSeq: 2000976, block: 'DataBlock1', pgmSeq: 2000955 });
  assert.deepStrictEqual(assertWhitelisted('_SPDSFCWorkReportQuery'),
    { serviceSeq: 2909, block: 'DataBlock1', pgmSeq: 1016 });
});

test('scm: 외주발주조회 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('evdm_SSCMSFCWorkOrderQuery'),
    { serviceSeq: 2000124, block: 'DataBlock1', pgmSeq: 2000080 });
});

test('scm: 실적등록 자재소요조회 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('_SPDSFCWorkReportMatQuery'),
    { serviceSeq: 2909, block: 'DataBlock2', pgmSeq: 2002609 });
});

test('scm: 출장검사 후보조회 등재 (Phase2 대상)', () => {
  assert.deepStrictEqual(assertWhitelisted('evdm_SPDTDYexamRegListQuery'),
    { serviceSeq: 2000089, block: 'DataBlock1', pgmSeq: 2000061 });
});

test('scm: 매입장(협력사) 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SSLInvoiceItemInfoQuery'),
    { serviceSeq: 2001710, block: 'DataBlock1', pgmSeq: 2001278 });
});

test('scm: 매출장(협력사) 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SPUDelvInItemListQuery'),
    { serviceSeq: 2001711, block: 'DataBlock1', pgmSeq: 2001277 });
});

test('scm: 수주조회(협력사) 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SPUORDPOListDQuery'),
    { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2000937 });
});

test('scm: 수주진행현황(협력사) 등재', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SSLOrderRegQuery'),
    { serviceSeq: 2000954, block: 'DataBlock1', pgmSeq: 2001358 });
});

test('scm: 외주용역비 웹 사본 등재 (원본이 아닌 _WEB 만 허용)', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SPDSFCOutsourcingListQuery_WEB'),
    { serviceSeq: 2000318, block: 'DataBlock1', pgmSeq: 2002726 });
  assert.throws(() => assertWhitelisted('EVDM_SPDSFCOutsourcingListQuery'), /whitelist/);
});

test('scm: SerialNo 조회 웹 사본 등재 (원본이 아닌 _WEB 만 허용)', () => {
  assert.deepStrictEqual(assertWhitelisted('EVDM_SPUDealStatementFSCMSerialList_WEB'),
    { serviceSeq: 2002577, block: 'DataBlock1', pgmSeq: 2003134 });
  // 원본은 CustSeq를 출력하지 않아 앱 스코핑이 불가 — 등재 금지 상태를 고정한다.
  assert.throws(() => assertWhitelisted('EVDM_SPUDealStatementFSCMSerialList'), /whitelist/);
});

// ★보안 회귀: xmlFlags는 반드시 2(element-centric).
// 0(속성중심)이면 봉투 필드가 전부 NULL로 파싱되어 CustSeq 필터가 사라지고
// 협력사가 전사 데이터를 보게 된다 — 예외도 경고도 없이 조용히 붕괴한다.
// 실측: docs/scm-web/probes/orders_contract.md §2
//   flags=0 + CustSeq=50886 → 66,053행(타사 혼입) / flags=2 → 2행(자사만)
test('execQuerySp — xmlFlags를 항상 2로 바인딩 (0이면 협력사 전사 노출)', async () => {
  const inputs = {};
  const fakePool = {
    request: () => ({
      input(name, _type, value) { inputs[name] = value; return this; },
      async execute(spName) { return { recordset: [{ ok: spName }] }; },
    }),
  };
  await execQuerySp(fakePool, 'EVDM_SPUORDPOListDQuery', { CustSeq: 50886 },
    { companySeq: 1, userSeq: 332 });

  assert.strictEqual(inputs.xmlFlags, 2, 'xmlFlags가 2가 아니면 스코핑이 무력화된다');
  // 봉투가 element-centric으로 생성되는지도 함께 고정 (flags=2와 짝을 이뤄야 의미가 있다)
  assert.match(inputs.xmlDocument, /<ROOT><DataBlock1><CustSeq>50886<\/CustSeq><\/DataBlock1><\/ROOT>/);
  assert.strictEqual(inputs.ServiceSeq, 2000954);
  assert.strictEqual(inputs.PgmSeq, 2000937);
  assert.strictEqual(inputs.CompanySeq, 1);
  assert.strictEqual(inputs.UserSeq, 332);
});
