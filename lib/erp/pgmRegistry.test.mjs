import { test } from 'node:test';
import assert from 'node:assert';
import { resolvePgmRoute } from './pgmRegistry.mjs';
test('매핑된 PgmId → 경로 (일괄품의)', () => { assert.equal(resolvePgmRoute('FrmPDGroupStructureBuyReq_evdm'), '/bom-hub-buyreq'); });
test('매핑된 PgmId → 경로 (호기별)', () => { assert.equal(resolvePgmRoute('FrmPDGroupStructureQMergeOne_evdm'), '/bom-hub'); });
test('매핑된 PgmId → 경로 (MRP)', () => { assert.equal(resolvePgmRoute('FrmPDBomHubMRPBuyReqItem_evdm'), '/bom-hub-mrp'); });
test('대소문자 무시', () => { assert.equal(resolvePgmRoute('frmpdgroupstructureqmergeone_EVDM'), '/bom-hub'); });
test('미매핑 → null', () => { assert.equal(resolvePgmRoute('FrmZZUnknown'), null); });
