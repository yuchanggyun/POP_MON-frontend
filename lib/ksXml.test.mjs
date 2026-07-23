// ksXml 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/ksXml.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { escapeXml, buildEnvelope, SP_WHITELIST, assertWhitelisted } from './ksXml.mjs';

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

test('SP_WHITELIST — 조회 25종 등록 (BOMHub 3 + MRP 6 + buyreq 1 + sim 2 + poreq 3 + sl-invoice 6 + scm 4)', () => {
  assert.deepEqual(Object.keys(SP_WHITELIST).sort(), [
    'EVDM_SDAItemRevStkQtyQuery', 'EVDM_SDAItemWHStkQtyQuery',
    'EVDM_SPDBomHubMRPItemDetailQuery', 'EVDM_SPDBomHubMRPItemPODateQuery',
    'EVDM_SPDBomHubMRPItemQuery', 'EVDM_SPDBomHubMRPQuery',
    'EVDM_SPDBomHubMRPSimulateV2_WEB',
    'EVDM_SPDBomHubMRPSimulate_WEB',
    'EVDM_SPDSpecOrderInfoQuery_WEB',
    'EVDM_SPUDealStatementQuery',
    'Evdm_SPDSpecMQuery_WEB',
    '_SCOMSourceDailyQuery',
    '_SPDSFCWorkReportMatQuery', '_SPDSFCWorkReportQuery',
    '_SPUORDPOReqItemQuery', '_SPUORDPOReqQuery',
    '_SSLCustCreditLimitCheck', '_SSLInvoiceItemQuery', '_SSLInvoiceQuery', '_SSLItemMinPriceCheck',
    'evdm_SPDPBOMALLQuery_WEB', 'evdm_SPDPBOMChkQuery',
    'evdm_SPDPBOMInvoiceItemJumpQuery', 'evdm_SPDPBOMJumpQuery', 'evdm_SSCMSFCWorkOrderQuery',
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
