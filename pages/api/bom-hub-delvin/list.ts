// GET /api/bom-hub-delvin/list — BOMHub 구매입고현황_EVDM(2003774) 조회. READ-ONLY. 무캐시.
// 원본: evdm_SPDBomHubDelvInQuery (svc 2002876 m50 'DelvIn_Query', SqlScriptSeq 2004844)
// 계약·실측 근거: docs/bomhub-basic-web/probes/screen_2003774.md
//
// ★ 좁힘 조건 강제 이유(2026-07-28 .206 실측):
//     BizUnit=2 단독                → 467,513행 / 59.1s
//     BizUnit=1 단독                → 210,846행 / 19.0s
//     BizUnit=2 + SpecSeq=2002041   → 223,215행 / 57.7s   ← ★사양구조는 거의 안 줄어든다
//     BizUnit=2 + ModelSeq          →  10,791행 /  3.9s
//     BizUnit=2 + 호기 1건          →   1,783행 /  1.1s
//   사업부문만으로 열면 웹 요청이 사실상 타임아웃/메모리 폭발이라, 원본 화면과 달리
//   좁힘 조건을 서버에서 강제한다. 원본 SP는 손대지 않는다.
//
//   ★ 유효한 좁힘 조건은 **기종(ModelSeq) 또는 제작호기(SerialNo)** 뿐이다.
//     사양구조(SpecSeq)는 좁힘 효과가 거의 없어(22.3만행/57.7초) 좁힘 조건으로 인정하지 않는다.
//     — 초판에서 SpecSeq를 좁힘 조건에 포함했다가 실측으로 가드가 뚫리는 것을 확인해 제외했다
//       (검증: specSeq 단독 요청이 223,215행/30.6초로 200 통과).
//     SpecSeq는 ModelSeq/SerialNo와 함께 쓰는 보조 필터로만 허용한다.
import type { NextApiRequest, NextApiResponse } from 'next';
// @ts-ignore — ESM .mjs 공통 모듈
import { getPool } from '../../../lib/db.mjs';
// @ts-ignore
import {
  queryDelvIn, countSerialsInRange, judgeSerialRange,
  SP_TOP_N, SERIAL_MAX_ABS, QUERY_TIMEOUT_MS,
} from '../../../lib/bomHubDelvIn.mjs';

type Ok = {
  ok: true;
  data: { rows: any[] };
  meta: {
    elapsedMs: number;
    rowCount: number;
    columns: string[];
    /** SP의 TOP 상한에 도달했는가. true 면 뒤에 더 있으며 **총건수는 알 수 없다**. */
    atCap: boolean;
    /** SP가 적용한 TOP 상한값(참고용) */
    capN: number;
  };
};
type Err = { ok: false; error: string; code: string };

// ─── 2026-07-28 R03: 정렬·절단을 SQL로 이관 ────────────────────────────────────
// 이전 구현은 앱 계층에서 (a) 전량 수신 후 JS 정렬 (b) 20,000행으로 슬라이스 했다. 둘 다 폐기했다.
//
//   (a) JS 정렬 폐기 — DB 콜레이션은 `Korean_Wansung_CI_AS` 인데 `localeCompare('ko-KR')` 와
//       실측 **27.1%**(ItemNo 60,000건 중 16,256건) 어긋난다. 다른 정렬 함수라 튜닝으로 못 맞춘다.
//       예: SQL 에서 'FS6200080' < 'FS620-0137A' 인데 JS 는 역전.
//   (b) 앱 슬라이스 폐기 — 방어가 아니었다. 46.7만행을 **전량 수신·정렬한 뒤** 잘랐으므로
//       48.6초·9.9MB 를 이미 다 치렀다(설계자1 ARCH-01).
//
// 이제 사본 SP `evdm_SPDBomHubDelvInQuery_WEB` 가 SQL 에서 처리한다:
//     SELECT TOP 20000 * … ORDER BY ItemNo, BomOrderSeq, BomOrderSerl, SpecSerl, ProdPlanSeq
// → **여기서 rows 를 다시 정렬하지 말 것.** 재정렬하면 (a) 문제가 그대로 되살아난다.
//
// 부작용(정직하게 계약에 반영): SP가 잘라서 주므로 **총건수를 알 수 없다.**
//   기존 `totalRowCount` 는 제거하고 `atCap` 으로 대체했다. 없는 숫자를 지어내지 않는다.
// ──────────────────────────────────────────────────────────────────────────────

function one(v: unknown): string {
  return String(Array.isArray(v) ? v[0] : v ?? '').trim();
}
/**
 * 양의 32비트 정수만 통과시킨다. 범위 밖이면 0(=조건 없음)이 아니라 **-1(=무효)** 로 구분해 돌려준다.
 *
 * 🔴 2026-07-28 R04 QA Critical — 이 함수가 상한을 안 봐서 가드가 **다섯 번째로** 뚫렸다:
 *      GET …&modelSeq=2147483648  → HTTP 200 / 20,000행 / 13.2초 / 결과에 기종 19종 혼입
 *   경로: `Number.isInteger(2147483648) && >0` → 참 → 앱은 "기종 지정됨"으로 보고 선택도 검사를 건너뛴다
 *         → SP 의 OPENXML 이 INT 로 변환 실패 → NULL → `ISNULL(...,0)` → **기종 필터가 통째로 해제**.
 *   즉 "값이 있다"는 앱의 판정과 "값이 유효하다"는 DB의 판정이 갈렸다.
 *   SpecSeq → '#' → '0' → 전각 '＃' 에 이은 **같은 계열의 5번째 실패**다:
 *   전부 *앱이 DB의 해석 규칙을 자기 방식으로 추정*해서 생긴 문제였다.
 *
 * ⚠ 0 을 돌려주면 안 된다 — 0 은 SP 계약상 "조건 없음"이라, 잘못된 입력이 조용히
 *   "전체 조회"로 승격된다. 무효는 무효로 드러내고 400 으로 거절한다.
 */
const INT32_MAX = 2147483647;
function toInt(v: unknown): number {
  const raw = one(v);
  if (raw === '') return 0; // 미입력 = 조건 없음
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return -1;
  if (n > INT32_MAX) return -1; // SP 의 INT 컬럼 범위를 넘으면 DB에서 NULL 이 되어 필터가 풀린다
  return n;
}
/**
 * 체크박스류 → SP 계약상 '0'/'1' 문자열.
 *
 * ★ `dflt` 는 **원본 화면의 `_TCAPgmControls.DefaultValue`** 다(R02 QA 지적7).
 *   파라미터가 아예 오지 않았을 때 '0' 으로 떨어뜨리면 원본과 다른 화면이 된다 —
 *   실측: inOutCheckYN 생략 시 18,727행, 원본 기본값('1') 적용 시 1,818행. **10배 차이**.
 *   값이 명시되면(빈 문자열 포함) 그 값을 따르고, 키 자체가 없을 때만 기본값을 쓴다.
 */
// ⚠ R04 QA: 이전 구현 `s==='1'||s==='true'||s==='y' ? '1' : '0'` 는 **아는 참값 외 전부를 거짓**으로 봤다.
//   그래서 HTML 체크박스의 표준 전송값인 `on` 이 오면 조용히 '해제'로 뒤집혔다.
//   → 참/거짓을 **양쪽 다 명시**하고, 어느 목록에도 없는 값은 거짓이 아니라 **원본 기본값**으로 되돌린다.
//     모르는 입력을 임의의 방향으로 해석하지 않는다는 뜻이다.
const TRUE_TOKENS = new Set(['1', 'true', 'y', 'yes', 'on', 't']);
const FALSE_TOKENS = new Set(['0', 'false', 'n', 'no', 'off', 'f']);

function toFlag(v: unknown, dflt: '0' | '1' = '0'): '0' | '1' {
  if (v === undefined) return dflt;
  const s = one(v).toLowerCase();
  if (TRUE_TOKENS.has(s)) return '1';
  if (FALSE_TOKENS.has(s)) return '0';
  return dflt; // 빈 문자열·오타·예상 못한 값 → 원본 화면 기본값 유지
}

// ─── 호기 조건 유효성 — SP 원문 근거 (2026-07-28 운영 DB에서 직접 확인) ───────────
//   /*호기From~TO 특수문자 제거*/
//   SELECT @SerialNoFrom = REPLACE(@SerialNoFrom, '#', '')
//   SELECT @SerialNoTo   = REPLACE(@SerialNoTo,   '#', '')
//   AND (@SerialNoFrom = '' OR REPLACE(A.SerialNo,'#','') >= @SerialNoFrom)
//   AND (@SerialNoTo   = '' OR REPLACE(A.SerialNo,'#','') <= @SerialNoTo)
//
// 여기서 나오는 우회 2종(QA R01 지적1, 재현 확증):
//   (a) serialNoFrom='#'  → REPLACE 후 '' → 조건 단락 → 467,519행 / 48.6초
//   (b) serialNoFrom='0'  → >= 하한만 걸려 SerialNo 301개 중 300개(99.7%) 통과 / 43.4초
// 대응: **정규화(#제거) 후 From·To 둘 다 비어있지 않을 때만** 좁힘으로 인정한다.
//   범위 비교이므로 한쪽만으로는 실효 좁힘이 되지 않는다.
//
// ⚠ 이것은 **임시 방어**다. 설계자1 ARCH-01 판정: "SP 조건을 웹이 흉내내는 접근 자체가 틀렸다"
//   (복제본은 원본과 링크가 없어 조용히 낡고, 입력→행수는 데이터 분포 의존이라 정적 판정 불가).
//   근본 해소는 `_WEB` 사본 SP의 TOP N — 뚫려도 피해가 0이 되게 하는 것. 결재 후 적용 예정.
//   또한 ROW_CAP 은 방어가 아니다: 전량 수신·정렬 후 자르므로 시간·메모리는 이미 다 치른다.
// ⚠ 2026-07-28 R02 QA 지적(High) — 이전 구현 `s.replace(/#/g,'')` 는 **전각 `＃`(U+FF03) 한 글자로 뚫렸다**
//   (HTTP 200 / 46.07초 / 9.94MB / 20,000행). 원인: JS `replace` 는 코드포인트 비교인데
//   SP `REPLACE` 는 `Korean_Wansung_CI_AS` 콜레이션이라 운영에서 `N'＃' = N'#'` → 1 로 같다고 본다.
//   즉 SP는 지우는데 웹은 안 지워서 "값이 있다"고 오판했다.
//
//   교훈은 R03 §5와 같다: **SQL의 문자 규칙을 앱에서 흉내내면 반드시 어긋난다.**
//   그래서 "SP와 같게 지우기"를 포기하고 **입력 화이트리스트**로 방식을 바꿨다.
//   유효 문자(영숫자·한글·하이픈·언더스코어)만 남겨 판정하므로, 전각·기호·공백·제어문자는
//   무엇이 오든 제거되어 빈 문자열이 된다. 새 특수문자가 나와도 자동으로 막힌다.
//
//   ※ 이 정규화는 **유효성 판정용**이다. SP로 보내는 값은 원본 그대로다(원본 동작 보존).
//     예) '#1002~#1005' → 판정용 '10021005'(비어있지 않음 → 유효) / SP에는 '#1002~#1005' 전송.
const normalizeSerial = (s: string): string =>
  String(s ?? '').normalize('NFKC').replace(/[^0-9A-Za-z가-힣_-]/g, '').trim();

export default async function handler(req: NextApiRequest, res: NextApiResponse<Ok | Err>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'GET only', code: 'METHOD' });
  }

  const BizUnit = toInt(req.query.bizUnit);
  const ModelSeq = toInt(req.query.modelSeq);
  const SpecSeq = toInt(req.query.specSeq);
  const SerialNoFrom = one(req.query.serialNoFrom);
  const SerialNoTo = one(req.query.serialNoTo);

  // 무효 정수(-1)는 조용히 "조건 없음"으로 떨어뜨리지 않고 즉시 거절한다 (R04 QA Critical)
  const badInts = ([['bizUnit', BizUnit], ['modelSeq', ModelSeq], ['specSeq', SpecSeq]] as const)
    .filter(([, v]) => v === -1)
    .map(([k]) => k);
  if (badInts.length) {
    return res.status(400).json({
      ok: false,
      code: 'BAD_PARAM',
      error: `${badInts.join(', ')} 값이 올바르지 않습니다 — 1 이상 ${INT32_MAX} 이하의 정수여야 합니다.`,
    });
  }
  if (!BizUnit) {
    return res.status(400).json({ ok: false, error: '사업부문(bizUnit)은 필수입니다', code: 'BAD_PARAM' });
  }
  // 좁힘 조건 강제 — SpecSeq는 좁힘 효과가 없어 제외(위 헤더 주석의 실측 근거)
  // 1차(형식): 호기는 정규화 후 From·To 둘 다 있어야 후보가 된다. 이건 **빠른 거절**일 뿐이고,
  //            실제 좁혀졌는지는 아래 2차에서 DB가 판정한다(형식만으로는 4번 뚫렸다).
  const serialFromN = normalizeSerial(SerialNoFrom);
  const serialToN = normalizeSerial(SerialNoTo);
  const hasSerialRange = serialFromN !== '' && serialToN !== '';

  if (!ModelSeq && !hasSerialRange) {
    // 왜 막혔는지 구체적으로 알려준다(사용자가 '#'만 넣고 왜 안 되는지 모르면 안 됨)
    const hint =
      (SerialNoFrom || SerialNoTo) && !hasSerialRange
        ? (serialFromN === '' && serialToN === ''
            ? " 입력한 제작호기가 '#' 뿐이라 조건으로 성립하지 않습니다(SP가 '#'을 제거합니다)."
            : ' 제작호기는 시작·끝을 모두 입력해야 합니다(범위 비교라 한쪽만으로는 걸러지지 않습니다).')
        : '';
    return res.status(400).json({
      ok: false,
      code: 'TOO_BROAD',
      error:
        '기종 또는 제작호기(시작~끝)를 지정하세요. ' +
        '사업부문·사양구조만으로는 22만~47만행(30~59초)이라 조회할 수 없습니다.' + hint,
    });
  }

  const params = {
    BizUnit,
    ModelSeq,
    SpecSeq,
    SerialNoFrom,
    SerialNoTo,
    // 원본 화면 체크박스 2종 — 기본값은 원본 `_TCAPgmControls.DefaultValue` 실측치
    InOutCheckYN: toFlag(req.query.inOutCheckYN, '1'), // 출하완료제외 (원본 DefaultValue='1')
    PartYN: toFlag(req.query.partYN, '0'),             // 미입고       (원본 DefaultValue='')
  };

  try {
    const t0 = Date.now();
    const pool = await getPool();

    // ── 2차(실측): 기종 없이 호기 범위만으로 들어온 요청은 **실제 선택도를 DB에 확인**한다 ──────
    //   형식 판정만으로는 4번 뚫렸다(SpecSeq → '#' → '0' → 전각 '＃').
    //   `0 ~ z` 처럼 형식은 멀쩡한데 155호기 중 154호기(99.4%)를 통과시키는 범위를 여기서 잡는다.
    //   기종이 지정된 경우는 기종 자체가 좁힘이므로(최대 52호기/7.1초) 이 조회를 생략해 왕복을 아낀다.
    if (!ModelSeq) {
      const { matched, total } = await countSerialsInRange(pool, params);
      const verdict = judgeSerialRange({ matched, total });
      if (!verdict.ok && verdict.reason === 'NONE') {
        return res.status(400).json({
          ok: false,
          code: 'NO_SERIAL',
          error:
            `입력한 제작호기 범위(${SerialNoFrom} ~ ${SerialNoTo})에 해당하는 호기가 없습니다. ` +
            '호기 번호를 확인하세요(입력칸의 후보 목록에서 고를 수 있습니다).',
        });
      }
      if (!verdict.ok) {
        return res.status(400).json({
          ok: false,
          code: 'TOO_BROAD',
          error:
            `제작호기 범위가 너무 넓습니다 — 이 범위는 호기 ${matched.toLocaleString()}개` +
            `(사업부문 전체 ${total.toLocaleString()}개 중)를 포함합니다. ` +
            `호기 ${SERIAL_MAX_ABS}개 이하이면서 전체의 절반 미만이 되도록 좁히거나, 기종을 함께 지정하세요.`,
        });
      }
    }

    // rows 는 SQL이 이미 ORDER BY 5키로 정렬하고 TOP 20000 으로 자른 결과다. **재정렬·재절단 금지.**
    const { columns, rows, atCap } = await queryDelvIn(pool, params);
    return res.status(200).json({
      ok: true,
      data: { rows },
      meta: {
        elapsedMs: Date.now() - t0,
        rowCount: rows.length,
        columns,
        atCap,
        capN: SP_TOP_N,
      },
    });
  } catch (e: any) {
    // 타임아웃은 장애가 아니라 **의도된 방어**다. 원인을 숨기지 말고 사용자가 할 수 있는 행동을 알려준다.
    if (e?.code === 'SP_TIMEOUT' || e?.code === 'ECANCEL') {
      console.warn('[bom-hub-delvin/list] 실행 상한 초과로 중단', { params, timeoutMs: QUERY_TIMEOUT_MS });
      return res.status(400).json({
        ok: false,
        code: 'TIMEOUT',
        error:
          `조회가 실행 상한(${Math.round(QUERY_TIMEOUT_MS / 1000)}초)을 넘어 중단했습니다. ` +
          '기종을 함께 지정하거나 제작호기 범위를 좁혀 다시 조회하세요.',
      });
    }
    console.error('[bom-hub-delvin/list]', e);
    return res.status(500).json({ ok: false, error: 'DB 조회 실패', code: 'DB_ERROR' });
  }
}
