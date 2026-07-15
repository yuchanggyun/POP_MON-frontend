/**
 * 실행: cd frontend && node lib/__smoke__/slPartsAuto.smoke.mjs
 * 실 DB(.206 EVDM) READ-ONLY 접속. 수동 실행 전용.
 */
import { getPool } from '../db.mjs';
import { getFiscalStartYM } from '../slPartsAuto.mjs';

const pool = await getPool();
const ym = await getFiscalStartYM(pool);
console.log('FiscalStartYM =', ym);

if (!/^\d{6}$/.test(ym)) throw new Error(`형식 오류: ${ym}`);
const nowYM = new Date().toISOString().slice(0, 7).replace('-', '');
if (ym > nowYM) throw new Error(`시작월이 현재월보다 미래: ${ym} > ${nowYM}`);
console.log('OK');
process.exit(0);
