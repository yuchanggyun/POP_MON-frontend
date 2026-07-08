import { test } from 'node:test';
import assert from 'node:assert';
import { resolvePgmRoute } from './pgmRegistry.mjs';
test('매핑된 PgmId → 경로', () => { assert.equal(resolvePgmRoute('FrmPDGroupStructureBuyReq_evdm'), '/bom-hub-buyreq'); });
test('미매핑 → null', () => { assert.equal(resolvePgmRoute('FrmZZUnknown'), null); });
