// READ-ONLY 회귀·동등성 게이트: BOMHub PBOM출고요청 2화면 (2003664 std / 2003699 cp).
// 실행: node lib/__smoke__/pbomMatOut.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 인수인계 배경: 구현·계약은 K개발3(Argo)이 정적 판독으로 확정했고 **업무 SP EXEC 0건**이었다.
//   즉 아래 3축이 통째로 비어 있었다 — 이 파일이 그 셋을 채운다.
//     ① 조회 동등성 (직접 SP 호출 vs 웹 API, 전셀 대조)
//     ② 정렬 결정성 (원본 ORDER BY 에 실 PK BomOrderSeq 결손 → tie-breaker 실효 확인)
//     ③ 성능 실측 (`_SCOMProgressTracking` 이 _TCOMSourceDaily 3,024만행을 훑는 구조)
//
// ⚠ EXECUTE 권한: 신규 SP 3종은 2026-07-29 15:2x 에 evdm_ro 로 GRANT 됐다. 그 전엔 전부 DB_ERROR 였다.
import { getPool } from '../db.mjs';
import {
  querySpecs, queryOrderInfos, queryPbom, queryOutHistory,
  buildPbomFields, buildOrderInfoFields, stableSort,
} from '../bomHubPbomMatOut.mjs';
import {
  VARIANTS, SORT_KEYS, ORDERINFO_DEFAULTS, pbomColumnsFor, ROW_CAP,
} from '../bomHubPbomMatOutCodes.mjs';
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
const API = '/api/bom-hub-pbom-matout';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}
const get = async (path) => (await fetch(BASE + API + path)).json();

const pool = await getPool();
console.log('DB :', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME, '/ user', process.env.DB_USER);
console.log('API:', BASE);
console.log('');

// ── 1. SP 등록 계약 ────────────────────────────────────────────────────────────
console.log('[1] SP 화이트리스트 계약');
{
  const expect = {
    evdm_SPDGroupStructurePBOMMatOut_Query: { serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003664 },
    evdm_SPDGroupStructurePBOMMatOut_CP_Query: { serviceSeq: 2003169, block: 'DataBlock2', pgmSeq: 2003699 },
    evdm_SPDGroupStructurePBOMMatOutTracking_Query: { serviceSeq: 2003169, block: 'DataBlock3', pgmSeq: 2003664 },
    Evdm_SPDSpecMQuery_WEB: { serviceSeq: 2002727, block: 'DataBlock1' },
    EVDM_SPDSpecOrderInfoQuery_WEB: { serviceSeq: 2002728, block: 'DataBlock2' },
  };
  for (const [sp, want] of Object.entries(expect)) {
    const got = SP_WHITELIST[sp];
    check(`${sp} 등재`, !!got);
    if (got) check(`${sp} 엔트리 고정`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
  }
  check('variant 맵 고정 (std=2003664 / cp=2003699)',
    VARIANTS.std.pgmSeq === 2003664 && VARIANTS.cp.pgmSeq === 2003699);
}
console.log('');

// ── 2. 표본 결정적 선정 ────────────────────────────────────────────────────────
console.log('[2] 표본 선정 (볼륨 아닌 업무키 기준, 결정적)');
const BIZ = 1;
const specs = await querySpecs(pool, { BizUnit: BIZ });
check('사양구조 목록이 비어 있지 않다 (표본 공허 통과 방지)', specs.rows.length > 0, `${specs.rows.length}건`);
const SPEC = specs.rows[0].SpecSeq;
const ois = await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: SPEC });
check('수주정보 목록이 비어 있지 않다', ois.rows.length > 0, `${ois.rows.length}건`);
// OrderInfoSeq 오름차순 상위 5건 — 실행마다 같은 표본이 나오도록 고정
const SAMPLES = [...ois.rows].map((r) => r.OrderInfoSeq).filter((n) => n > 0)
  .sort((a, b) => a - b).slice(0, 5);
console.log(`  BizUnit=${BIZ} SpecSeq=${SPEC} (${specs.rows[0].SpecName}) / 표본 OrderInfoSeq: ${SAMPLES.join(', ')}`);
check('표본 5건 확보', SAMPLES.length === 5, `${SAMPLES.length}건`);
console.log('');

// ── 3. DefaultValue 강제 (원본 컨트롤 초기상태 일치) ───────────────────────────
console.log('[3] DefaultValue — InOutCheckYN 미지정 시 서버가 출하완료제외를 강제');
{
  const f = buildOrderInfoFields({ BizUnit: BIZ, SpecSeq: SPEC });
  check("미지정 → '1' 강제", f.InOutCheckYN === ORDERINFO_DEFAULTS.InOutCheckYN, String(f.InOutCheckYN));
  const all = await queryOrderInfos(pool, { BizUnit: BIZ, SpecSeq: SPEC, InOutCheckYN: '0' });
  console.log(`  (기본 '1' → ${ois.rows.length}행 / 명시 '0' → ${all.rows.length}행)`);
  check("'0' 명시는 존중되어 결과가 달라진다(또는 최소한 줄지 않는다)", all.rows.length >= ois.rows.length,
    `${all.rows.length} vs ${ois.rows.length}`);
}
console.log('');

// ── 4. 좁힘 3키 필수 ───────────────────────────────────────────────────────────
console.log('[4] 좁힘 강제 — SP 가 0 을 전체로 받지 않으므로 400 으로 거부해야 한다');
{
  for (const [q, why] of [
    ['?BizUnit=1&SpecSeq=' + SPEC, 'OrderInfoSeq 누락'],
    ['?BizUnit=1&OrderInfoSeq=' + SAMPLES[0], 'SpecSeq 누락'],
    ['?SpecSeq=' + SPEC + '&OrderInfoSeq=' + SAMPLES[0], 'BizUnit 누락'],
    ['?BizUnit=1&SpecSeq=0&OrderInfoSeq=' + SAMPLES[0], 'SpecSeq=0'],
  ]) {
    const r = await get(`/std/pbom${q}`);
    check(`${why} → BAD_PARAM`, r.ok === false && r.code === 'BAD_PARAM', JSON.stringify(r).slice(0, 80));
  }
  const bad = await get(`/xxx/pbom?BizUnit=1&SpecSeq=${SPEC}&OrderInfoSeq=${SAMPLES[0]}`);
  check('알 수 없는 variant → BAD_PARAM', bad.ok === false && bad.code === 'BAD_PARAM');
}
console.log('');

// ── 5. ★조회 동등성 게이트 — 직접 SP 호출 vs 웹 API 전셀 대조 ─────────────────
console.log('[5] 조회 동등성 — 직접 SP vs 웹 API (전셀)');
{
  let cells = 0, diffs = 0, cases = 0;
  for (const variant of ['std', 'cp']) {
    for (const oi of SAMPLES) {
      const direct = await queryPbom(pool, variant, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: oi });
      const web = await get(`/${variant}/pbom?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=${oi}`);
      cases++;
      if (!web.ok) { check(`${variant}/OI${oi} 웹 응답 ok`, false, JSON.stringify(web).slice(0, 90)); continue; }
      const a = direct.rows, b = web.data.rows;
      if (a.length !== b.length) {
        check(`${variant}/OI${oi} 행수 일치`, false, `직접 ${a.length} vs 웹 ${b.length}`);
        continue;
      }
      let d = 0;
      for (let i = 0; i < a.length; i++) {
        for (const k of Object.keys(a[i])) {
          cells++;
          const x = a[i][k], y = b[i][k];
          const xs = x instanceof Date ? x.toISOString() : x;
          if (JSON.stringify(xs) !== JSON.stringify(y)) d++;
        }
      }
      diffs += d;
      check(`${variant}/OI${oi} 전셀 일치 (${a.length}행)`, d === 0, `불일치 ${d}`);
    }
  }
  console.log(`  (케이스 ${cases} / 대조 셀 ${cells.toLocaleString()} / 불일치 ${diffs})`);
  check('전 케이스 불일치 0', diffs === 0, String(diffs));
}
console.log('');

// ── 6. ★정렬 결정성 — 원본 ORDER BY 에 BomOrderSeq 결손 ───────────────────────
console.log('[6] 정렬 결정성 — 동일 입력 2회 실행 시 행 순서 동일한가');
{
  check('SORT_KEYS 에 BomOrderSeq 포함 (tie-breaker)', SORT_KEYS.includes('BomOrderSeq'), SORT_KEYS.join(','));
  for (const oi of SAMPLES.slice(0, 3)) {
    const r1 = await queryPbom(pool, 'std', { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: oi });
    const r2 = await queryPbom(pool, 'std', { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: oi });
    const key = (r) => r.rows.map((x) => `${x.BomOrderSeq}|${x.BomOrderSerl}|${x.ItemNo}`).join('\n');
    const same = key(r1) === key(r2);
    let moved = 0;
    if (!same) {
      const k1 = key(r1).split('\n'), k2 = key(r2).split('\n');
      for (let i = 0; i < Math.max(k1.length, k2.length); i++) if (k1[i] !== k2[i]) moved++;
    }
    check(`OI${oi} 2회 실행 행 순서 동일 (${r1.rows.length}행)`, same, `위치변동 ${moved}행`);
  }
}
console.log('');

// ── 7. variant 분기 — 컬럼 차이가 CP 전용분뿐인가 ─────────────────────────────
console.log('[7] variant 분기 — std 37열 / cp 41열');
{
  const oi = SAMPLES[0];
  const s = await get(`/std/pbom?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=${oi}`);
  const c = await get(`/cp/pbom?BizUnit=${BIZ}&SpecSeq=${SPEC}&OrderInfoSeq=${oi}`);
  check('std 컬럼 37개', s.meta?.columns?.length === 37, String(s.meta?.columns?.length));
  check('cp 컬럼 41개', c.meta?.columns?.length === 41, String(c.meta?.columns?.length));
  const extra = (c.meta?.columns || []).filter((x) => !(s.meta?.columns || []).includes(x));
  check('차이는 CP 전용 4열뿐', extra.length === 4, extra.join(','));
  // pbomColumnsFor 는 컬럼 **기술자 객체**(field/title/hidden/type)를, API meta.columns 는
  // **필드명 문자열**을 준다. 형이 다르므로 field 만 뽑아 대조한다(순서까지 일치해야 한다).
  check('pbomColumnsFor 의 field 순서와 API 응답 컬럼이 일치',
    JSON.stringify(pbomColumnsFor('cp').map((x) => x.field)) === JSON.stringify(c.meta?.columns));
}
console.log('');

// ── 8. ★성능 실측 ─────────────────────────────────────────────────────────────
console.log('[8] 성능 실측 (K개발3 probe 는 "미측정"으로 남긴 축)');
{
  const times = [];
  for (const variant of ['std', 'cp']) {
    for (const oi of SAMPLES) {
      const t0 = Date.now();
      const r = await queryPbom(pool, variant, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: oi });
      const ms = Date.now() - t0;
      times.push({ variant, oi, rows: r.rows.length, ms });
    }
  }
  for (const t of times) console.log(`  ${t.variant}/OI${t.oi}  ${String(t.rows).padStart(5)}행  ${String(t.ms).padStart(6)}ms`);
  const worst = times.reduce((a, b) => (b.ms > a.ms ? b : a));
  console.log(`  최악: ${worst.variant}/OI${worst.oi} ${worst.rows}행 ${worst.ms}ms`);
  check('최악 케이스가 타임아웃(90초) 미만', worst.ms < 90_000, `${worst.ms}ms`);
  check('최악 케이스가 10초 미만 (실사용 가능선)', worst.ms < 10_000, `${worst.ms}ms`);
  check('행 상한 미도달 (표본이 cap 에 걸리지 않음)', times.every((t) => t.rows < ROW_CAP), `cap=${ROW_CAP}`);
}
console.log('');

// ── 9. 출고이력 + 출고 6열 — ★실데이터가 있는 표본으로만 검증한다 ─────────────
//
// 🔴 이 절은 한 번 잘못 만들었다. 초판은 §2 표본(BizUnit=1/SpecSeq=2002055)만 썼는데
//    그 사양은 구매요청까지만 진행돼 출고 열이 전부 빈다. 그걸 보고 "출고이력은 구조적으로
//    상시 공집합"이라는 **틀린 결론**을 문서에 확정으로 썼다가 전량 철회했다.
//    → 아래 표본은 `_TCOMSourceDaily`(FromTableSeq=2000006 → ToTableSeq=24 자재출고요청,
//      SUM(ADD_DEL)<>0)에서 역산한 **출고 실적이 확실히 있는** 조건이다. 바꾸지 마라.
const OUT_BIZ = 2, OUT_SPEC = 2002215, OUT_OI = 478;
console.log(`[9] 출고이력·출고 6열 — 실적 있는 표본 BU${OUT_BIZ}/Spec${OUT_SPEC}/OI${OUT_OI}`);
{
  const r0 = await get(`/out-history?BomOrderSeq=0&BomOrderSerl=0`);
  check('BomOrderSeq=0 → BAD_PARAM', r0.ok === false && r0.code === 'BAD_PARAM');

  const base = await queryPbom(pool, 'std',
    { BizUnit: OUT_BIZ, SpecSeq: OUT_SPEC, OrderInfoSeq: OUT_OI }, { limit: 3000 });
  const withOut = base.rows.filter((r) => r.OutReqNo || r.MatOutNo);
  const withQty = base.rows.filter((r) => r.OutReqQty || r.OutQty);
  console.log(`  (${base.rows.length}행 중 출고번호 보유 ${withOut.length}행 / 출고수량 보유 ${withQty.length}행)`);

  // 공허 통과 봉쇄 — "0건이라 통과"를 절대 허용하지 않는다.
  check('표본이 비어 있지 않다', base.rows.length > 0, `${base.rows.length}행`);
  check('★출고번호(OutReqNo/MatOutNo)가 실제로 채워진다', withOut.length > 0, `${withOut.length}행`);
  check('★출고수량(OutReqQty/OutQty)이 실제로 채워진다', withQty.length > 0, `${withQty.length}행`);
  check('출고 열 충전율이 과반 (표본 대표성)', withOut.length * 2 > base.rows.length,
    `${withOut.length}/${base.rows.length}`);

  const target = withOut[0];
  const h = await get(`/out-history?BomOrderSeq=${target.BomOrderSeq}&BomOrderSerl=${target.BomOrderSerl}`);
  check('출고이력 조회 성공(200/ok)', h.ok === true, JSON.stringify(h).slice(0, 90));
  const direct = await queryOutHistory(pool,
    { BomOrderSeq: target.BomOrderSeq, BomOrderSerl: target.BomOrderSerl });
  const cnt = (o) => (o?.outReqHistory?.length ?? o?.outReq?.length ?? 0)
                   + (o?.matOutHistory?.length ?? o?.matOut?.length ?? 0);
  const dn = cnt(direct), wn = cnt(h.data);
  console.log(`  (BomOrderSeq=${target.BomOrderSeq}/${target.BomOrderSerl} → 직접 ${dn}건 / 웹 ${wn}건)`);
  check('★출고이력이 실제로 반환된다 (0건 통과 봉쇄)', wn > 0, `${wn}건`);
  check('출고이력 직접 vs 웹 건수 일치', dn === wn, `직접 ${dn} vs 웹 ${wn}`);
}
console.log('');

// ── 10. READ-ONLY canary — 조회가 실테이블을 건드리지 않는가 ──────────────────
console.log('[10] READ-ONLY canary — 조회 전후 실테이블 delta 0');
{
  // ⚠ 실재하는 테이블명이어야 한다. 초판의 evdm_TPDSpecBomOrder/_TPDMMOutReq/_TPDMMOut 는
  //   .206 에 존재하지 않아(OBJECT_ID=NULL) 조용히 skip 되어 카나리가 1종만 돌았다.
  //   아래는 메인 SP 의 FROM/JOIN 에서 추출한 실테이블 중 쓰기 위험이 있는 것들이다.
  const TABLES = [
    'evdm_TPDSpecBomOrderBuyReq',      // @TableName 으로 _SCOMProgressTracking 에 전달되는 그 테이블
    'evdm_TPDSpecBomOrderBuyReq_Prog', // 위 테이블의 진행 테이블 (JOIN 대상)
    '_TPDMMOutReqM',                   // 자재출고요청 마스터
    '_TPDMMOutM',                      // 자재출고 마스터
    '_TPDSFCWorkOrder',                // 작업지시
    'Evdm_TPDSpecOrderInfo',           // 수주정보
  ];
  const countOf = async (t) => {
    try {
      const r = await pool.request().query(`SELECT COUNT(*) AS n FROM dbo.${t} WITH(NOLOCK)`);
      return r.recordset[0].n;
    } catch { return null; }
  };
  const before = {};
  for (const t of TABLES) before[t] = await countOf(t);
  for (const variant of ['std', 'cp']) {
    for (const oi of SAMPLES.slice(0, 3)) {
      await queryPbom(pool, variant, { BizUnit: BIZ, SpecSeq: SPEC, OrderInfoSeq: oi });
    }
  }
  // ⚠ 운영 라이브 테이블이라 **다른 사용자의 쓰기**로 delta 가 0 이 아닐 수 있다
  //   (실제로 실행 간 _TPDMMOutM 이 328,626 → 328,631 로 늘었다 — 우리와 무관한 정상 업무).
  //   그 경우 이 절은 거짓 FAIL 을 낸다. 안전한 방향(누락이 아니라 과검출)이므로 그대로 둔다.
  //   FAIL 이 나면 먼저 "우리 조회가 그 테이블에 쓸 수 있는가"(§SP 감사)를 확인하고,
  //   쓸 수 없다면 동시 업무로 판정하고 재실행하라. 증상만 보고 통과시키지 마라.
  let measured = 0;
  for (const t of TABLES) {
    const after = await countOf(t);
    // "측정 못 함"을 "이상 없음"으로 넘기지 않는다 — 실패로 드러낸다.
    if (before[t] === null || after === null) { check(`${t} 카나리 측정 가능`, false, '조회 불가'); continue; }
    measured++;
    check(`${t} delta 0 (${before[t].toLocaleString()}행)`, before[t] === after, `${before[t]} -> ${after}`);
  }
  check('카나리가 실제로 측정된 테이블 수 >= 4', measured >= 4, `${measured}종`);
}
console.log('');

// ── 판정 ───────────────────────────────────────────────────────────────────────
console.log('='.repeat(70));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) { for (const f of fails) console.log('  FAIL ' + f); process.exitCode = 1; }
else console.log('전건 PASS');
process.exit(fails.length ? 1 : 0);
