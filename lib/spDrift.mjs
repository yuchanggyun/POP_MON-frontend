// frontend/lib/spDrift.mjs
// 운영 SP 본문에서 "웹이 복사해 온 조각"을 읽어 기준값과 대조한다. READ-ONLY.
//
// ─── 왜 필요한가 (설계자1 ARCH-02 §1.4 — "가장 중요한 권고") ────────────────────────
// 웹 API 의 조회조건 검증은 원본 SP 의 조건절을 **그대로 옮겨와** 동작한다.
// 이 방식의 유일한 약점은 **복사본이 원본과 링크가 없다**는 것이다.
// 나중에 누군가 운영 SP 의 조건절을 고치면, 웹은 낡은 규칙으로 계속 판정하면서도
// 아무 경고 없이 통과시킨다 — 조용히 틀리는 것이 가장 나쁘다.
//
// 설계자1 판정: "복사했는가"가 아니라 **틀리는 방향**과 **관측 가능성** 2축으로 봐야 한다.
//   - 방향: 불변식 INV-1 로 이미 안전하다(생략한 건 INNER JOIN·추가필터뿐 → 과다차단 방향으로만 오차).
//   - 관측: **비어 있었다.** 이 모듈이 그 자리를 메운다.
//
// ─── 설계 원칙 ──────────────────────────────────────────────────────────────────
// 1. **본문 전체를 해싱하지 않는다.** SP 는 이 화면과 무관한 이유로도 자주 바뀐다.
//    전체 해시로 감시하면 매번 깨져서 곧 무시당하고, 무시당하는 감시는 없는 것과 같다.
//    → 웹이 실제로 의존하는 **조각만** 지문으로 만든다.
// 2. **조회를 막지 않는다.** 드리프트는 "지금 답이 틀렸다"가 아니라 "전제가 흔들렸다"는 신호다.
//    운영 조회를 세우는 대신 경고를 남기고, 스모크/점검에서 실패로 드러나게 한다.
// 3. **못 읽으면 못 읽었다고 말한다.** 권한이 없어 NULL 이 오면 "이상 없음"이 아니라 `UNKNOWN` 이다.
//    확인하지 못한 것을 통과로 처리하지 않는다.
//
// ⚠ 권한: 이 모듈은 대상 SP 에 `VIEW DEFINITION` 이 필요하다.
//   2026-07-28 사장 결재 `ap-ms4dj1a6xcc` 로 `evdm_ro` 에게 SP 2건 한정 부여됨
//   (쓰기 권한은 일절 늘지 않았다: db_datawriter=0 / ALTER=0. 롤백은 REVOKE 2줄).
import crypto from 'node:crypto';

/** 공백 차이는 드리프트가 아니다 — 의미 비교를 위해 연속 공백을 1칸으로 정규화한다. */
const norm = (s) => String(s).replace(/\s+/g, ' ').trim();

/**
 * 운영 SP 본문을 읽는다.
 * @returns {Promise<string|null>} 권한이 없거나 오브젝트가 없으면 null
 */
export async function readSpDefinition(pool, spName) {
  const r = await pool
    .request()
    .input('sp', spName)
    .query('SELECT OBJECT_DEFINITION(OBJECT_ID(N\'dbo.\' + @sp)) AS def');
  return r.recordset?.[0]?.def ?? null;
}

/**
 * 기준(fixture)과 현재 SP 본문을 대조한다.
 *
 * fixture 형식:
 *   { sp: 'evdm_..._WEB', fingerprint: '<sha256>', snippets: { key: { count, text, pattern } } }
 *
 * @returns {Promise<{status:'OK'|'DRIFT'|'UNKNOWN', reason?:string, diffs:Array, fingerprint:string|null}>}
 */
export async function checkSpDrift(pool, fixture) {
  let def;
  try {
    def = await readSpDefinition(pool, fixture.sp);
  } catch (e) {
    return { status: 'UNKNOWN', reason: `본문 조회 실패: ${e.message}`, diffs: [], fingerprint: null };
  }
  if (def == null) {
    // 권한 없음(VIEW DEFINITION 미부여) 또는 오브젝트 없음. 둘 다 "확인 못 함"이지 "이상 없음"이 아니다.
    return {
      status: 'UNKNOWN',
      reason: `OBJECT_DEFINITION 이 NULL — VIEW DEFINITION 권한이 없거나 dbo.${fixture.sp} 가 없다`,
      diffs: [],
      fingerprint: null,
    };
  }

  const diffs = [];
  const parts = [];
  for (const key of Object.keys(fixture.snippets).sort()) {
    const exp = fixture.snippets[key];
    const found = def.match(new RegExp(exp.pattern, 'gi')) ?? [];
    const text = found.length ? norm(found[0]) : null;
    parts.push(`${key}|${found.length}|${text}`);

    if (found.length !== exp.count) {
      diffs.push({
        key,
        kind: found.length === 0 ? 'MISSING' : 'COUNT',
        expected: `${exp.count}회`,
        actual: `${found.length}회`,
        note: found.length === 0
          ? '조건절이 사라졌거나 표기가 바뀌었다 — 웹의 판정 근거가 없어졌다'
          : '출현 횟수가 달라졌다 — 조건이 추가·복제됐을 수 있다',
      });
    } else if (text !== exp.text) {
      diffs.push({ key, kind: 'TEXT', expected: exp.text, actual: text, note: '조건절 내용이 바뀌었다' });
    }
  }

  const fingerprint = crypto.createHash('sha256').update(parts.join('\n')).digest('hex');
  return {
    status: diffs.length === 0 && fingerprint === fixture.fingerprint ? 'OK' : 'DRIFT',
    diffs,
    fingerprint,
  };
}

/**
 * 조회 경로에서 부르는 비차단 감시.
 * 드리프트를 발견해도 **예외를 던지지 않는다**(조회를 세우지 않는다). 경고만 남긴다.
 * 프로세스당 1회만 검사해 매 요청 오버헤드를 없앤다.
 */
const _cache = new Map();
export async function warnOnDrift(pool, fixture) {
  if (_cache.has(fixture.sp)) return _cache.get(fixture.sp);
  let res;
  try {
    res = await checkSpDrift(pool, fixture);
  } catch (e) {
    res = { status: 'UNKNOWN', reason: e.message, diffs: [], fingerprint: null };
  }
  _cache.set(fixture.sp, res);
  if (res.status === 'DRIFT') {
    console.error(
      `[spDrift] 🔴 ${fixture.sp} 의 조건절이 기준과 다릅니다. ` +
      `웹의 조회조건 검증이 낡았을 수 있습니다.\n` +
      res.diffs.map((d) => `  - ${d.key}(${d.kind}): 기준=${d.expected} / 현재=${d.actual} — ${d.note}`).join('\n') +
      `\n  조치: 운영 SP 변경 내역을 확인하고 lib/__fixtures__/sp-drift/${fixture.sp}.json 을 갱신하세요.`,
    );
  } else if (res.status === 'UNKNOWN') {
    console.warn(`[spDrift] ⚠ ${fixture.sp} 드리프트 확인 불가 — ${res.reason}`);
  }
  return res;
}

/** 테스트에서 캐시를 비울 때 사용 */
export function _resetDriftCache() { _cache.clear(); }
