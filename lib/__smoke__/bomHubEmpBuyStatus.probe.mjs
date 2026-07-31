// READ-ONLY 회귀 — 화면8 BOMHub-담당자별구매진행상황조회 (2003638)
// 실행: node lib/__smoke__/bomHubEmpBuyStatus.probe.mjs   (frontend/ 에서, :3000 기동 필요)
//
// 이 화면 고유 검증 3가지 — 전부 실측에서 나온 것이라 회귀로 못박는다:
//   ① **빈값 함정** — InOutCheckYN·POchk 를 비우거나 POStatus=0 이면 **조용히 0행**이다.
//      웹이 항상 '0'/'1' 로 명시 전송하는지 검증한다. (POYn 은 무해 — 규칙이 필드마다 다르다)
//   ② **SpecSeq 필수** — 비우면 108,411행/21초. 400 으로 막는지 검증한다.
//   ③ **누적조회 의미** — 체크 하나로 0행 ↔ 827행. 실제로 결과가 갈리는지 확인한다.
import { getPool } from '../db.mjs';
import {
  queryRows, buildQueryFields, summarize,
} from '../bomHubEmpBuyStatus.mjs';
import {
  COLUMNS, QUERY_FIELDS, QUERY_DEFAULTS, PO_STATUS, QUERY_TIMEOUT_MS, ROW_CAP, isFlagOn,
} from '../bomHubEmpBuyStatusCodes.mjs';
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const SP = 'evdm_SPDPBOMEmpBuyStatusQuery';
const WRITE_SP = 'evdm_SPDPBOMEmpBuyStatusSave';

// 운영 실측 표본: BizUnit=5 / SpecSeq=2002028 → 기본값 상태 885행 / 297ms
const BIZ = 5, SPEC = 2002028;

let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('');

// ── 1. SP 계약 ────────────────────────────────────────────────────────────────
console.log('[1] SP 등록 · 봉투 계약');
{
  const m = SP_WHITELIST[SP];
  check('조회 SP 화이트리스트 등록', !!m, SP);
  check('serviceSeq === 2002876', m?.serviceSeq === 2002876, String(m?.serviceSeq));
  check("block === 'DataBlock2'", m?.block === 'DataBlock2', String(m?.block));
  check('pgmSeq === 2003638', m?.pgmSeq === 2003638, String(m?.pgmSeq));
  // ⛔ 쓰기 SP 는 등재되면 안 된다 — 등재 순간 294만 행 테이블에 쓰기 경로가 생긴다
  check('⛔ 쓰기 SP 는 화이트리스트에 없다', !SP_WHITELIST[WRITE_SP], WRITE_SP);
  check('봉투 14필드 (고정 기대값)', QUERY_FIELDS.length === 14, String(QUERY_FIELDS.length));
  check("기간 필드명이 원본 오타 'SrartDate' 그대로", QUERY_FIELDS.includes('SrartDate'));
  check("'StartDate'(정상 철자)는 쓰지 않는다", !QUERY_FIELDS.includes('StartDate'));
}
console.log('');

// ── 2. ★ 빈값 함정 — 봉투 조립이 항상 값을 확정하는가 ──────────────────────────
console.log('[2] 빈값 함정 — 플래그를 비워도 봉투는 확정값을 싣는다');
{
  const f = buildQueryFields({ BizUnit: BIZ, SpecSeq: SPEC });
  check("InOutCheckYN 기본 '1'", f.InOutCheckYN === QUERY_DEFAULTS.InOutCheckYN, f.InOutCheckYN);
  check("POYn 기본 '1'", f.POYn === QUERY_DEFAULTS.POYn, f.POYn);
  check("IsStop 기본 '1'", f.IsStop === QUERY_DEFAULTS.IsStop, f.IsStop);
  check("POchk 기본 '0' (원본 저장값 '' 을 그대로 보내면 0행)", f.POchk === '0', f.POchk);
  check('POStatus 기본 2000279001(선택안함)', f.POStatus === 2000279001, String(f.POStatus));

  const e = buildQueryFields({ BizUnit: BIZ, SpecSeq: SPEC, InOutCheckYN: '', POchk: '', POStatus: 0 });
  check("빈 문자를 넣어도 InOutCheckYN 이 '1' 로 교정된다", e.InOutCheckYN === '1', e.InOutCheckYN);
  check("빈 문자를 넣어도 POchk 가 '0' 으로 교정된다", e.POchk === '0', e.POchk);
  check('POStatus=0 이 기본코드로 교정된다', e.POStatus === 2000279001, String(e.POStatus));
  const bad = buildQueryFields({ BizUnit: BIZ, SpecSeq: SPEC, POStatus: 999 });
  check('알 수 없는 POStatus 도 기본코드로 교정', bad.POStatus === 2000279001, String(bad.POStatus));
  check('화이트리스트 밖 키는 봉투에서 제거', !('Evil' in buildQueryFields({ BizUnit: BIZ, SpecSeq: SPEC, Evil: 1 })));
}
console.log('');

// ── 3. ★ SpecSeq 필수 ────────────────────────────────────────────────────────
console.log('[3] SpecSeq 필수 (비우면 실측 108,411행 / 21초)');
{
  let threw = null;
  try { buildQueryFields({ BizUnit: BIZ }); } catch (e) { threw = e; }
  check('SpecSeq 없으면 예외', !!threw, threw ? '' : '통과해 버림');
  check('code 가 BAD_PARAM', threw?.code === 'BAD_PARAM', String(threw?.code));
  check('사유를 메시지에 담는다', /10만|20초/.test(String(threw?.message)), String(threw?.message).slice(0, 60));
  let t2 = null;
  try { buildQueryFields({ SpecSeq: SPEC }); } catch (e) { t2 = e; }
  check('BizUnit 없으면 예외', !!t2);
}
console.log('');

// ── 4. 조회 결과 계약 ────────────────────────────────────────────────────────
console.log('[4] 조회 결과 — 원본 기본값 상태');
let baseRows = [];
{
  const s = Date.now();
  const r = await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const ms = Date.now() - s;
  baseRows = r.rows;
  console.log(`  (실측 ${r.rows.length}행 / ${ms}ms)`);
  check('결과가 1행 이상', r.rows.length > 0, `${r.rows.length}행`);
  check('30초 안에 끝난다', ms < QUERY_TIMEOUT_MS, `${ms}ms`);
  check(`행 상한 ${ROW_CAP} 규약 노출`, r.cap === ROW_CAP, String(r.cap));
  // 업무 핵심 — 단계별 진행수량 5종 + 강조 플래그
  for (const c of ['POReqQty', 'ApproReqQty', 'POQty', 'DelvQty', 'DelvInQty', 'OrderQty', 'RequestYN']) {
    check(`컬럼 ${c}`, Object.prototype.hasOwnProperty.call(r.rows[0] ?? {}, c));
  }
  check('그리드 정의 36열 (원본 _TCAPgmSheets 실측)', COLUMNS.length === 36, String(COLUMNS.length));
  const hid = COLUMNS.filter((c) => c.hidden).length;
  check('숨김 10열 (원본 HID 실측)', hid === 10, String(hid));
}
console.log('');

// ── 5. 정렬 결정성 — 원본이 결정적이므로 재정렬하지 않는다 ────────────────────
console.log('[5] 정렬 결정성 (원본이 결정적 → 재정렬 금지)');
{
  const a = await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const b = await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  const k = (o) => JSON.stringify(o.rows.map((r) => [r.BomOrderSeq, r.BomOrderSerl, r.ItemNo]));
  check('동일 입력 2회 행 순서 동일', k(a) === k(b), `${a.rows.length} vs ${b.rows.length}행`);
}
console.log('');

// ── 6. ★ 누적조회 — 체크 하나로 결과가 갈린다 ────────────────────────────────
console.log('[6] 누적조회 의미 (실측: 구매입고 미진행 일반 0행 / 누적 827행)');
{
  const ex = await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC, POStatus: 2000279006, POchk: '0' });
  const cum = await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC, POStatus: 2000279006, POchk: '1' });
  console.log(`  (일반 ${ex.rows.length}행 / 누적 ${cum.rows.length}행)`);
  check('누적이 일반보다 많거나 같다 (앞단계 완료조건을 떼므로)',
    cum.rows.length >= ex.rows.length, `${ex.rows.length} → ${cum.rows.length}`);
  check('누적조회로 결과가 실제로 늘어난다 (이 표본에서)',
    cum.rows.length > ex.rows.length, `${ex.rows.length} → ${cum.rows.length}`);
  check('진행상황 코드 6종 정의', PO_STATUS.length === 6, String(PO_STATUS.length));
}
console.log('');

// ── 7. 집계·정규화 ───────────────────────────────────────────────────────────
console.log('[7] 집계 · 플래그 정규화');
{
  const s = summarize(baseRows);
  check('itemCount = 행수', s.itemCount === baseRows.length);
  check('단계 5종 집계 존재', ['poReq', 'appro', 'po', 'delv', 'delvIn'].every((k) => k in s.stage));
  check('단계 집계가 전체 행수를 넘지 않는다',
    Object.values(s.stage).every((v) => v <= baseRows.length));
  // ★ IsStop 운영 분포: '0 ' 135만 / '' 86만 / '1 ' 58만 / NULL 14만 → 정규화 필수
  check("nchar 패딩 '1 ' 을 체크로 인식", isFlagOn('1 '));
  check("빈 문자는 미체크", !isFlagOn(''));
  check('NULL 은 미체크', !isFlagOn(null));
  check("'0 ' 은 미체크", !isFlagOn('0 '));
}
console.log('');

// ── 8. API 가드 ──────────────────────────────────────────────────────────────
console.log('[8] API 가드');
{
  const get = async (qs) => (await (await fetch(`${BASE}/api/bom-hub-emp-buy-status/rows${qs}`)).json());
  const cases = [
    ['정상', `?BizUnit=${BIZ}&SpecSeq=${SPEC}`, 'ok'],
    ['★ SpecSeq 누락 → 400', `?BizUnit=${BIZ}`, 'BAD_PARAM'],
    ['BizUnit 누락 → 400', `?SpecSeq=${SPEC}`, 'BAD_PARAM'],
    ['INT32 초과 → 400', `?BizUnit=${BIZ}&SpecSeq=2147483648`, 'BAD_PARAM'],
    ['날짜 형식 오류 → 400', `?BizUnit=${BIZ}&SpecSeq=${SPEC}&SrartDate=2026-07-01`, 'BAD_PARAM'],
    ['기간 역방향 → 400', `?BizUnit=${BIZ}&SpecSeq=${SPEC}&SrartDate=20260731&EndDate=20260701`, 'BAD_PARAM'],
  ];
  for (const [label, qs, expect] of cases) {
    const j = await get(qs);
    check(label, (j.ok ? 'ok' : j.code) === expect, `기대 ${expect} / 실제 ${j.ok ? 'ok' : j.code}`);
  }
  const m = await fetch(`${BASE}/api/bom-hub-emp-buy-status/rows`, { method: 'POST' });
  check('⛔ POST → 405 (쓰기 경로를 만들지 않는다)', m.status === 405, String(m.status));

  const ok = await get(`?BizUnit=${BIZ}&SpecSeq=${SPEC}`);
  check('meta 에 sent(실제 전송 봉투) 노출', !!ok.meta?.sent, '빈값 함정 때문에 무엇을 보냈는지가 곧 결과다');
  check("meta.sent 의 플래그가 전부 '0'/'1'",
    ['InOutCheckYN', 'POYn', 'IsStop', 'POchk'].every((k) => ['0', '1'].includes(ok.meta?.sent?.[k])));
  check('meta 에 summary 포함', !!ok.meta?.summary);
}
console.log('');

// ── 9. READ-ONLY canary ──────────────────────────────────────────────────────
console.log('[9] READ-ONLY canary — 조회 전후 실테이블 delta 0');
{
  const tables = ['evdm_TPDSpecBomOrderBuyReq', 'Evdm_TPDSpecOrderInfo', 'Evdm_TPDSpecOrderInfoItem'];
  const snap = async () => {
    const o = {};
    for (const t of tables) {
      const r = await pool.request().query(`SELECT COUNT(*) AS n FROM [${t}] WITH(NOLOCK)`);
      o[t] = r.recordset[0].n;
    }
    return o;
  };
  const before = await snap();
  await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC });
  await queryRows(pool, { BizUnit: BIZ, SpecSeq: SPEC, POchk: '1', POStatus: 2000279006 });
  const after = await snap();
  for (const t of tables) {
    check(`${t} delta 0 (${after[t].toLocaleString()}행)`, before[t] === after[t], `${before[t]} → ${after[t]}`);
  }
}
console.log('');

console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
else console.log('전건 PASS');
await pool.close();
process.exit(fails.length ? 1 : 0);
