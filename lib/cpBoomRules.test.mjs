import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { boomItems, itemNo, SET_ORDER, STD_KEYS_NEW } from './cpBoomRules.mjs';

// import.meta.url 기준 — process.cwd() 의존이면 저장소 루트 등 다른 CWD 에서 실행 시
// 골든 테스트만 조용히 깨진다(리뷰 T2 I-2. 실증: `cd /g/ksystem_agent && node --test frontend/lib/cpBoomRules.test.mjs` → ENOENT).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.resolve(__dirname, '..', '..', 'ksystem_cli', 'tools', 'cp_boom_register', 'golden', 'boom_items_CP56CXN-BOOM.json');
const sortKeys = (o) => Array.isArray(o) ? o.map(sortKeys) : (o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])])) : o);

test('golden(파이썬 정본)과 동일', () => {
  const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
  assert.deepEqual(sortKeys(boomItems('CP56CXN-BOOM', 'CP56CXN', 20015358)), sortKeys(golden));
});

test('품번 규칙·반제품·승계값', () => {
  const rows = boomItems('CP38RZ2-BOOM', 'CP38RZ2', 20015358);
  assert.equal(rows.length, 8);
  assert.equal(itemNo('CP38RZ2-BOOM', 0), 'CP38RZ2-BOOM');
  assert.equal(itemNo('CP38RZ2-BOOM', 7), 'CPPOP-CP38RZ2-BOOM-0007');
  assert.equal(rows[0].asset_seq, 2, 'Sort0 기준품목 = 제품');
  assert.equal(rows[0].item_no, 'CP38RZ2-BOOM', 'Sort0 품번 = 붐 기종코드 그대로');
  assert.ok(rows.slice(1).every(r => r.asset_seq === 4));
  assert.ok(rows.every(r => r.unit_seq === 1 && r.sm_status === 2001001 && r.um_item_class_s === 20015358));
  assert.equal(rows[0].std_key, 'S01', '기종 품번의 공정 = 제관');
  assert.ok(rows.every((r) => r.std_key !== '683'), "683(ASS'Y 조립) 은 규칙에 없다 — 기종 품번이 곧 BOOM ASSY");
  assert.equal(rows[1].std_key, 'S01', 'Sort1 제관');
  assert.equal(rows[6].std_key, '1843');
  assert.equal(rows[6].item_name, 'CP38RZ2-BOOM 이송라인', "표기 '이송라인'(외주 공정 매핑 기준)");
  assert.equal(rows[7].std_key, 'S06');
});

test('잘못된 코드 거부', () => {
  for (const bad of ['', ' ', 'CP56CXN BOOM', 'CP56CXN#BOOM', 'x'.repeat(90)]) {
    assert.throws(() => boomItems(bad, 'CP56CXN', 20015358));
  }
});

test('정합 위반: boom 기종과 model 기종 불일치', () => {
  assert.throws(() => boomItems('CP56CXN-BOOM', 'CP38RZ2', 20015358));
});

test('정합 위반: boom 기종이 model 기종으로 시작하지 않음', () => {
  assert.throws(() => boomItems('CP38RZ2-BOOM', 'CP56CXN', 20015358));
});

// [P3 T1 N-2] boomCode 는 modelName + '-BOOM' 과 정확히 일치해야 한다(접두만 검사하면
// 'CP56CXN-ARM' 같은 접두만 같은 다른 접미가 통과했다 — cpw2-P2-final-review.md §B N-2).
test('N-2 boomCode 는 -BOOM 으로 끝나야 한다', () => {
  assert.throws(() => boomItems('CP56CXN-ARM', 'CP56CXN', 20015358), /BOOM/);
  assert.deepEqual(boomItems('CP56CXN-BOOM', 'CP56CXN', 20015358).length, 8); // 기종 품번 1 + 공정품목 7
});

test('선행 하이픈 거부', () => {
  assert.throws(() => boomItems('-CP56CXN-BOOM', 'CP56CXN', 20015358));
});

test('후행 하이픈 거부', () => {
  assert.throws(() => boomItems('CP56CXN-BOOM-', 'CP56CXN', 20015358));
});

// 길이 가드(ITEMNO_MAX_CHARS=100 / ITEMNAME_MAX_CHARS=200)는 현재 boomCode 상한(CODE_RE 40자)과
// 정합 제약(N-2: boomCode === modelName + '-BOOM' 정확일치, 접미 5자 고정 → modelName ≤ 35자) 하에서
// 실측 최대 51자/49자에 그쳐 throw 경로에 도달할 수 없다(파이썬 정본도 동일 구조 — 리뷰 T2 I-3/C-1).
// CODE_RE 를 완화하지 않는 한 이 상한을 넘기는 입력 자체를 만들 수 없으므로, 여기서는 "도달 불가"임을
// 흐르는 값으로 확인만 하고 throw 단언은 두지 않는다.
test('길이 상한 가드는 현 CODE_RE(40자) 하에서 도달 불가함을 확인', () => {
  const modelName = 'A'.repeat(35);
  const longCode = `${modelName}-BOOM`; // N-2 정확일치 하에서 CODE_RE 상 boomCode 최대 길이(40자)
  const rows = boomItems(longCode, modelName, 20015358);
  const maxNoLen = Math.max(...rows.map((r) => r.item_no.length));
  const maxNameLen = Math.max(...rows.map((r) => r.item_name.length));
  assert.ok(maxNoLen < 100 && maxNameLen < 200, `기대와 달리 상한 근접: no=${maxNoLen}, name=${maxNameLen}`);
});

test('SET_ORDER/STD_KEYS_NEW 는 깊은 동결 — 내부 원소 변조가 막힌다', () => {
  // ES 모듈은 항상 strict mode 이므로 frozen 배열/원소에 대입하면 TypeError 가 난다.
  assert.throws(() => { SET_ORDER[0][1] = '-MUTATED'; }, TypeError);
  assert.throws(() => { STD_KEYS_NEW[0] = 'ZZ'; }, TypeError);
});

test('boomCode/modelName 비문자열 입력은 명확한 Error 로 거부', () => {
  assert.throws(() => boomItems(123456, 'CP56CXN', 20015358));
  assert.throws(() => boomItems('CP56CXN-BOOM', null, 20015358));
});

// N-A(cpw2 Task4 잔여) — STD_KEYS_NEW 는 SET_ORDER 에서 파생되므로 신설 표준 공정흐름유형 6종(S01~S06)
// 순서까지 고정한다(cpBoomFabWrite.mjs setDRows 의 std_key 판정 순서와 정합).
test('STD_KEYS_NEW — S01~S06 순서 고정', () => {
  assert.deepEqual(STD_KEYS_NEW, ['S01', 'S02', 'S03', 'S04', 'S05', 'S06']);
});
