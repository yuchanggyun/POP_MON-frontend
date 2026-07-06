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

test('SP_WHITELIST — 조회 3종만 등록', () => {
  assert.deepEqual(Object.keys(SP_WHITELIST).sort(), [
    'EVDM_SPDSpecOrderInfoQuery_WEB', 'Evdm_SPDSpecMQuery_WEB', 'evdm_SPDPBOMALLQuery_WEB',
  ]);
});

test('assertWhitelisted — 목록 외 SP는 거부', () => {
  assert.throws(() => assertWhitelisted('evdm_SPDPBOMProcSave'), /whitelist/i);
  assert.doesNotThrow(() => assertWhitelisted('evdm_SPDPBOMALLQuery_WEB'));
});
