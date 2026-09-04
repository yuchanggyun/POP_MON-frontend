/** CP 붐 제관 — 표준 ERP 하류 규칙 정본(스펙 2026-09-03-cp-boom-std-chain-design.md §2).
 * 파이썬 ksystem_cli/tools/cp_boom_register/std_rules.py 와 동일 인터페이스.
 * 순수·불변.
 * 측정: ERP-DB-MAIN/EVDM · 2026-09-04 · READ-ONLY
 */

export const ITEMNO_PREFIX = 'CPPOP';

export const BOOM_INHERIT = Object.freeze({
  UnitSeq: 1,
  SMStatus: 2001001,
  UMItemClassS: 20013950,
  BOMUnitSeq: 0,
});

export const ITEMNO_MAX_CHARS = 100;   // _TDAItem.ItemNo nvarchar(100) — 측정: ERP-DB-MAIN/EVDM · 2026-09-04 10:34 · READ-ONLY · prod_readonly.columns() max_chars(문자수)
export const ITEMNAME_MAX_CHARS = 200; // _TDAItem.ItemName nvarchar(200) — 같은 측정

// [sort, 품명 접미(파이썬 _SET 의 'CP56CXN' 이후 부분), std_key]
export const SET_ORDER = Object.freeze([
  [0, '-BOOM ASSY', '683'],
  [1, '-BOOM 제관', 'S01'],
  [2, '-BOOM 로봇용접', 'S02'],
  [3, '-BOOM 수용접', 'S03'],
  [4, '-BOOM 교정마킹', 'S04'],
  [5, '-BOOM 가공', 'S05'],
  [6, '-BOOM 이송관용접', '1843'],
  [7, '-BOOM 쇼트하도', 'S06'],
]);

export const STD_KEYS_NEW = Object.freeze(['S01', 'S02', 'S03', 'S04', 'S05', 'S06']);

// 붐 기종 코드: 선두=영숫자, 중간=영숫자·하이픈(0~38자), 말미=영숫자(하이픈 금지) → 최대 40자.
// ASCII 만 허용 — 한글·`_`·`.`·공백은 D4 명명 규칙(`CPPOP-{붐기종코드}-{순번}`) 상 미지원이다.
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}[A-Za-z0-9]$/;

const PILOT_MODEL_NAME = 'CP56CXN';

/** D4: CPPOP-{붐기종코드}-{순번 4자리}, 순번 = Sort+1 (0001~0008) */
export function itemNo(boomCode, sort) {
  return `${ITEMNO_PREFIX}-${boomCode}-${String(sort + 1).padStart(4, '0')}`;
}

/** 붐 세트 8품목(스펙 §4.1). 정본은 SET_ORDER(Sort·품명 접미·유형).
 * 품명은 SET_ORDER 의 파이썬 _SET 'CP56CXN' 접두를 model_name 으로 치환.
 * boom_code 는 품번 규칙에만 쓴다.
 * 웹 ①~③ 전용(D1: 전부 반제품 AssetSeq=4).
 * `boom_code`↔`model_name` 정합(품번 기종=품명 기종)과 ItemNo/ItemName 길이 상한은
 * 이 함수(규칙 정본)가 책임진다 — 호출자가 별도로 검증할 필요 없다(cpw2 리뷰 T1 I-1/I-2).
 */
export function boomItems(boomCode, modelName) {
  if (!CODE_RE.test(boomCode || '')) {
    throw new Error(`붐 기종 코드 형식 위반: ${boomCode}`);
  }
  if (!modelName || !modelName.trim()) {
    throw new Error('완제품 기종명 없음');
  }
  if (!boomCode.startsWith(modelName + '-')) {
    throw new Error(
      `붐 기종 코드와 완제품 기종명 불일치: boom_code=${JSON.stringify(boomCode)}, model_name=${JSON.stringify(modelName)}`
    );
  }

  const out = [];
  for (const [sort, suffix, stdKey] of SET_ORDER) {
    // _SET 품명 치환: 'CP56CXN' 을 modelName 으로 치환
    const itemName = (PILOT_MODEL_NAME + suffix).replace(PILOT_MODEL_NAME, modelName, 1);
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
      asset_seq: 4,
      std_key: stdKey,
      unit_seq: BOOM_INHERIT.UnitSeq,
      sm_status: BOOM_INHERIT.SMStatus,
      um_item_class_s: BOOM_INHERIT.UMItemClassS,
      bom_unit_seq: BOOM_INHERIT.BOMUnitSeq,
    });
  }
  return out;
}
