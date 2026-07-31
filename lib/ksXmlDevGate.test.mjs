// 호스트 게이트 화이트리스트 계약 락 — `assertWhitelisted` / `isDevDb`
// 실행: cd frontend && node --test lib/ksXmlDevGate.test.mjs
//
// 🔴 이 게이트가 틀리면 **운영에 쓰기가 열린다.** 그래서 막아야 할 쪽과 통과해야 할 쪽을
//   둘 다 실행해 분모와 함께 확인한다(가드를 고칠 때의 원칙 — AGENT-BOOTSTRAP G4).
//
// 불변식:
//   D-A  DB_HOST 미설정/운영/미상 → 개발 전용 SP 거부 (기본 거부)
//   D-B  DB_HOST 가 .71 → 개발 전용 SP 통과
//   D-C  공용 SP 는 어느 DB 에서도 통과 (무회귀)
//   D-D  어느 목록에도 없는 SP 는 항상 거부
//   D-E  두 목록에 같은 이름이 있으면 공용이 이긴다(운영 우선 — 조용한 개발 전용화 방지)
//   D-F  호스트 파싱: `host,port` / `host:port` 형태에서도 정확히 판정

import test from 'node:test';
import assert from 'node:assert/strict';

import { SP_WHITELIST, DEV_ONLY_SP_WHITELIST, assertWhitelisted, isDevDb } from './ksXml.mjs';

const PROD = '172.18.100.206';
const DEV = '172.18.100.71';

function withHost(host, fn) {
  const prevHost = process.env.DB_HOST;
  const prevServer = process.env.DB_SERVER;
  if (host === undefined) { delete process.env.DB_HOST; delete process.env.DB_SERVER; }
  else { process.env.DB_HOST = host; delete process.env.DB_SERVER; }
  try { return fn(); } finally {
    if (prevHost === undefined) delete process.env.DB_HOST; else process.env.DB_HOST = prevHost;
    if (prevServer === undefined) delete process.env.DB_SERVER; else process.env.DB_SERVER = prevServer;
  }
}

// 테스트 전용 등재 (실제 목록을 오염시키지 않도록 종료 시 제거)
const FAKE_DEV_SP = '__test_dev_only_sp__';
const FAKE_SHARED_SP = '__test_shared_sp__';

test.before(() => {
  DEV_ONLY_SP_WHITELIST[FAKE_DEV_SP] = { serviceSeq: 1, block: 'DataBlock1', pgmSeq: 1 };
});
test.after(() => {
  delete DEV_ONLY_SP_WHITELIST[FAKE_DEV_SP];
  delete DEV_ONLY_SP_WHITELIST[FAKE_SHARED_SP];
  delete SP_WHITELIST[FAKE_SHARED_SP];
});

// ─── D-A. 기본 거부 ───────────────────────────────────────────────────────────
test('D-A: DB_HOST 미설정이면 개발 전용 SP 를 거부한다 (기본 거부)', () => {
  withHost(undefined, () => {
    assert.equal(isDevDb(), false);
    assert.throws(() => assertWhitelisted(FAKE_DEV_SP), /dev-only/);
  });
});

test('D-A2: 운영 호스트에서 개발 전용 SP 를 거부한다', () => {
  withHost(PROD, () => {
    assert.equal(isDevDb(), false);
    assert.throws(() => assertWhitelisted(FAKE_DEV_SP), /dev-only/);
  });
});

test('D-A3: 알 수 없는 호스트도 거부한다 (판정 불가 = 운영 취급)', () => {
  for (const h of ['10.0.0.5', 'localhost', 'some-db.internal', '172.18.100.226']) {
    withHost(h, () => {
      assert.equal(isDevDb(), false, h);
      assert.throws(() => assertWhitelisted(FAKE_DEV_SP), /dev-only/, h);
    });
  }
});

test('D-A4: 거부 메시지에 현재 DB_HOST 가 담긴다 (진단 가능해야 한다)', () => {
  withHost(PROD, () => {
    assert.throws(() => assertWhitelisted(FAKE_DEV_SP), (e) => e.message.includes(PROD));
  });
});

// ─── D-B. 개발에서는 통과 ─────────────────────────────────────────────────────
test('D-B: 개발 호스트(.71)에서는 개발 전용 SP 가 통과한다', () => {
  withHost(DEV, () => {
    assert.equal(isDevDb(), true);
    assert.deepEqual(assertWhitelisted(FAKE_DEV_SP), { serviceSeq: 1, block: 'DataBlock1', pgmSeq: 1 });
  });
});

// ─── D-C. 무회귀 — 공용 SP 는 어디서나 통과 ──────────────────────────────────
test('D-C: 기존 공용 SP 는 운영·개발 양쪽에서 통과한다 (무회귀)', () => {
  const samples = ['Evdm_SPDSpecMQuery_WEB', 'evdm_SPDPBOMALLGroupPBOMQuery', 'Evdm_SPDSpecBomPartBookQuery'];
  for (const host of [PROD, DEV, undefined]) {
    withHost(host, () => {
      for (const sp of samples) {
        assert.ok(assertWhitelisted(sp), `${sp} @ ${host}`);
      }
    });
  }
});

test('D-C2: 공용 목록이 비어 있지 않다 (테스트가 공허하지 않다)', () => {
  assert.ok(Object.keys(SP_WHITELIST).length > 30, String(Object.keys(SP_WHITELIST).length));
});

// ─── D-D. 미등재는 항상 거부 ──────────────────────────────────────────────────
test('D-D: 어느 목록에도 없는 SP 는 개발에서도 거부한다', () => {
  for (const host of [PROD, DEV, undefined]) {
    withHost(host, () => {
      assert.throws(() => assertWhitelisted('__nope__'), /not in whitelist/);
    });
  }
});

test('D-D2: 실테이블 쓰기 SP 는 어느 목록에도 없다 (현 시점 스냅샷)', () => {
  const mustNotBeShared = [
    'EVDM_SPDSpecOrderInfoItemQuery',   // 캐시 테이블 DELETE+INSERT
    'EVDM_SPDSpecOrderInfoSave',
    'evdm_SPDPBOMProcSave',
    'Evdm_SPDSpecBomPartBookSave',
    'EVDM_TPDSpecBomPartBook_FileSave',
    'evdm_SPLMBOM_GroupStructure_SubQry',
  ];
  for (const sp of mustNotBeShared) {
    assert.equal(Object.prototype.hasOwnProperty.call(SP_WHITELIST, sp), false,
      `${sp} 가 공용 화이트리스트에 있으면 운영에 쓰기가 열린다`);
  }
});

// ─── D-E. 이름 충돌 시 공용이 이긴다 ──────────────────────────────────────────
test('D-E: 같은 이름이 양쪽에 있으면 공용이 이긴다 (조용한 개발 전용화 방지)', () => {
  SP_WHITELIST[FAKE_SHARED_SP] = { serviceSeq: 9, block: 'DataBlock9' };
  DEV_ONLY_SP_WHITELIST[FAKE_SHARED_SP] = { serviceSeq: 1, block: 'DataBlock1' };
  withHost(PROD, () => {
    assert.deepEqual(assertWhitelisted(FAKE_SHARED_SP), { serviceSeq: 9, block: 'DataBlock9' });
  });
});

// ─── D-F. 호스트 파싱 ─────────────────────────────────────────────────────────
test('D-F: host,port / host:port 형태에서도 정확히 판정한다', () => {
  for (const h of [`${DEV},1433`, `${DEV}:1433`, ` ${DEV} `]) {
    withHost(h, () => assert.equal(isDevDb(), true, h));
  }
  for (const h of [`${PROD},14233`, `${PROD}:14233`]) {
    withHost(h, () => assert.equal(isDevDb(), false, h));
  }
});

test('D-F2: 개발 호스트를 접두어로 흉내내도 통과하지 않는다', () => {
  for (const h of ['172.18.100.710', '172.18.100.71.evil.com', 'x172.18.100.71']) {
    withHost(h, () => assert.equal(isDevDb(), false, h));
  }
});
