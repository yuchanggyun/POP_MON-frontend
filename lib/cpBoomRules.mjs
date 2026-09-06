/** CP 붐 제관 — 표준 ERP 하류 규칙 정본(스펙 2026-09-03-cp-boom-std-chain-design.md §2).
 * 파이썬 ksystem_cli/tools/cp_boom_register/std_rules.py 와 동일 인터페이스.
 * 순수·불변. 이 파일 자체는 DB 에 접속하지 않는다 — 길이 상수의 측정 주체는 T1(각 상수 주석 참조).
 */

export const ITEMNO_PREFIX = 'CPPOP';

/** 붐 품목이 승계하는 고정 속성.
 * ⚠ `UMItemClassS`(= `_TDAItem.ModelSeq`, 품목의 **기종**)는 여기 두지 않는다 — 등록 대상 붐 기종마다
 *   달라야 하는 값이기 때문이다. 한때 파일럿 조사값 `20013950`(=`ECP77CS`)이 상수로 박혀 있었고,
 *   그대로 두면 **어느 기종을 등록하든 품목 8건이 전부 ECP77CS 로 태깅**됐다.
 *   `_SDAItemUploadCheck_WEB:174` 는 `LEFT(UMItemClassS,4)='2001'`(기종 대분류)만 보므로 Check 도
 *   통과해 **조용히 잘못 들어간다**. 지금은 `boomItems(..., modelSeq)` 로 호출자가 넘긴다.
 *   (사용자 결정 2026-09-05: 품목 기종 = 선택한 **`-BOOM` 기종**의 MinorSeq — 세트 테이블과 동일 값)
 */
export const BOOM_INHERIT = Object.freeze({
  UnitSeq: 1,        // EA (_TDAUnit.UnitSeq=1 — 측정: ERP-DB-MAIN/EVDM · 2026-09-05 · READ-ONLY)
  SMStatus: 2001001, // 사용 (기존 운영 품목 실측값과 동일)
  BOMUnitSeq: 0,
});

// 파이썬 정본 std_rules.py:94 전재(측정 주체 T1 · c395a34). 상한 확정은 T4/T5 의
// min(봉투 CrTableSQL, _TDAItem 실컬럼) 대조까지 잠정 — 리뷰 T1 N-1.
export const ITEMNO_MAX_CHARS = 100;   // _TDAItem.ItemNo nvarchar(100) — 측정: ERP-DB-MAIN/EVDM · 2026-09-04 10:34 · READ-ONLY · prod_readonly.columns() max_chars(문자수)
export const ITEMNAME_MAX_CHARS = 200; // _TDAItem.ItemName nvarchar(200) — 같은 측정
// 방어선 도달성: 현 CODE_RE(40자) + 정합 제약(N-2: boomCode === modelName+'-BOOM' 정확일치,
// 접미 5자 고정) 하에서 boomCode ≤ 40자·modelName ≤ 35자이므로 실측 최대 item_no=51자/item_name=49자
// — 위 상한(100/200)에 도달 불가한 사문(死文)이다(리뷰 T2 I-3). 파이썬도 동일 구조라 스펙 이탈은
// 아니다. CODE_RE 완화 시에만 실효가 생긴다.

// 원소 자체도 동결한다 — 바깥 배열만 freeze 하면 내부 [sort, suffix, stdKey] 는 여전히
// 변조 가능해 SET_ORDER 는 모듈 싱글턴이므로 한 소비자의 실수가 이후 전체 호출을 오염시킨다(리뷰 T2 I-1).
const deepFreeze = (arr) => Object.freeze(arr.map((row) => Object.freeze(row)));

// [sort, 품명 접미(파이썬 _SET_WEB 의 'CP56CXN' 이후 부분), std_key, AssetSeq]
// [2026-09-06 사용자 결정] **8행**: Sort 0 = 기종 품번(제품, AssetSeq 2, 품번 = 붐 기종코드 그대로, 자기 공정 = 제관 S01)
// + Sort 1~7 = 공정품목(반제품, CPPOP-…-0001~0007). 기종 품번 자체가 BOOM ASSY 이므로 별도 'ASSY 반제품'(683 ASS'Y 조립)
// 행은 중복이라 뺐다(9/5 의 9행 모델에서 Sort1 제거). 683 은 더 이상 이 규칙에 등장하지 않는다.
export const SET_ORDER = deepFreeze([
  [0, '-BOOM ASSY', 'S01', 2],
  [1, '-BOOM 제관', 'S01', 4],
  [2, '-BOOM 로봇용접', 'S02', 4],
  [3, '-BOOM 수용접', 'S03', 4],
  [4, '-BOOM 교정마킹', 'S04', 4],
  [5, '-BOOM 가공', 'S05', 4],
  [6, '-BOOM 이송라인', '1843', 4],   // 표기 '이송라인' = 외주 공정 매핑 기준(사용자 결정 2026-09-06, TS75·rules.py 와 동일)
  [7, '-BOOM 쇼트하도', 'S06', 4],
]);

// SET_ORDER 에서 파생 — 독립 리터럴이면 한쪽만 바뀔 때 조용히 드리프트한다(리뷰 T2 N-5).
// S01 이 두 행(Sort0 기종 품번·Sort1 제관)에 쓰이므로 중복 제거한다.
export const STD_KEYS_NEW = Object.freeze(
  [...new Set(SET_ORDER.map((row) => row[2]).filter((key) => /^S\d\d$/.test(key)))]
);

// 붐 기종 코드: 선두=영숫자, 중간=영숫자·하이픈(0~38자), 말미=영숫자(하이픈 금지) → 최대 40자.
// ASCII 만 허용 — 한글·`_`·`.`·공백은 D4 명명 규칙(`CPPOP-{붐기종코드}-{순번}`) 상 미지원이다.
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}[A-Za-z0-9]$/;

/** D4: Sort 0(기종 품번) = 붐 기종코드 그대로 · Sort n(≥1) = CPPOP-{붐기종코드}-{n 4자리} (0001~0007) */
export function itemNo(boomCode, sort) {
  if (sort === 0) return boomCode;
  return `${ITEMNO_PREFIX}-${boomCode}-${String(sort).padStart(4, '0')}`;
}

/** 붐 세트 8품목(스펙 §4.1). 정본은 SET_ORDER(Sort·품명 접미·유형).
 * 품명은 SET_ORDER 의 접미(파이썬 _SET 의 'CP56CXN' 이후 부분)를 modelName 에 이어 붙여 만든다.
 * boom_code 는 품번 규칙에만 쓴다.
 * 웹 ①~③ 전용(D1: 전부 반제품 AssetSeq=4).
 * `boom_code`↔`model_name` 정합(품번 기종=품명 기종)과 ItemNo/ItemName 길이 상한은
 * 이 함수(규칙 정본)가 책임진다 — 호출자가 별도로 검증할 필요 없다(cpw2 리뷰 T1 I-1/I-2).
 */
export function boomItems(boomCode, modelName, modelSeq) {
  if (typeof boomCode !== 'string' || typeof modelName !== 'string') {
    throw new Error(
      `boomCode/modelName 은 문자열이어야 함: boomCode=${typeof boomCode}, modelName=${typeof modelName}`
    );
  }
  // 품목의 기종(_TDAItem.ModelSeq) — BOOM_INHERIT 주석 참조. 상수가 아니라 호출자가 넘긴다.
  if (!Number.isInteger(modelSeq) || modelSeq <= 0) {
    throw new Error(`modelSeq(붐 기종 MinorSeq)는 양의 정수여야 함: ${JSON.stringify(modelSeq)}`);
  }
  if (!CODE_RE.test(boomCode || '')) {
    throw new Error(`붐 기종 코드 형식 위반: ${boomCode}`);
  }
  if (!modelName || !modelName.trim()) {
    throw new Error('완제품 기종명 없음');
  }
  // [P3 T1 N-2] 접두 일치(startsWith)만으로는 'CP56CXN-ARM' 같은 접미 다른 코드가 통과했다 —
  // '-BOOM' 정확일치로 좁힌다(cpw2-P2-final-review.md §B N-2).
  const expectedBoomCode = `${modelName}-BOOM`;
  if (boomCode !== expectedBoomCode) {
    throw new Error(
      `붐 기종 코드와 완제품 기종명 불일치(-BOOM 정확일치 필요): boom_code=${JSON.stringify(boomCode)}, model_name=${JSON.stringify(modelName)}, expected=${JSON.stringify(expectedBoomCode)}`
    );
  }

  const out = [];
  for (const [sort, suffix, stdKey, assetSeq] of SET_ORDER) {
    // SET_ORDER 는 접미만 보유(파이썬 _SET_WEB 의 'CP56CXN' 이후 부분) — modelName 에 그대로 이어 붙인다.
    const itemName = modelName + suffix;
    // Sort 0 = 기종 품번(제품, 품번 = boomCode) · Sort 1~7 = 공정품목(반제품, CPPOP-…-000n). SET_ORDER 주석 참조.
    const no = itemNo(boomCode, sort);

    if (no.length > ITEMNO_MAX_CHARS) {
      throw new Error(
        `ItemNo 상한(${ITEMNO_MAX_CHARS}자) 초과: ${no.length}자 — ${JSON.stringify(no)}`
      );
    }
    if (itemName.length > ITEMNAME_MAX_CHARS) {
      throw new Error(
        `ItemName 상한(${ITEMNAME_MAX_CHARS}자) 초과: ${itemName.length}자 — ${JSON.stringify(itemName)}`
      );
    }

    out.push({
      sort,
      item_no: no,
      item_name: itemName,
      asset_seq: assetSeq,
      std_key: stdKey,
      unit_seq: BOOM_INHERIT.UnitSeq,
      sm_status: BOOM_INHERIT.SMStatus,
      um_item_class_s: modelSeq,
      bom_unit_seq: BOOM_INHERIT.BOMUnitSeq,
    });
  }
  return out;
}
