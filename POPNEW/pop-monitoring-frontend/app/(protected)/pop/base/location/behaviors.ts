// 화면1 공정로케이션 — Lua 수동 포팅 (스펙 §6)
// Lua 판정 (docs/pop-meta-crud/2026-07-07-base-location-spec.md §6):
// - Init(mtd15): SS1.IsDblClickRow=true → 더블클릭으로 행 편집 진입 (라이브, 이식)
// - CutSS1(mtd4): 빈 스크립트 (no-op, 미이식)
// - ChkProc(mtd12): SS2 잔재 — 현 화면에 SS2 없음 (미이식)
export const baseLocationBehaviors = {
  /** Init Lua 재현: 행은 더블클릭해야 편집 상태가 된다 (신규행 제외) */
  requireDoubleClickToEdit: true,

  /** 사업부문 콤보 변경 시 BizUnit(코드)+BizUnitName(명) 동시 반영.
   *  EditableGrid 코드헬프 셀은 onChange로 seq를 넘긴다 → dataField(BizUnitName)에는
   *  반드시 seq에 해당하는 '이름 문자열'을 기록한다(다음 렌더의 이름→seq 역룩업 계약). */
  applyCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    bizUnits: { BizUnit: number; BizUnitName: string }[],
  ): Record<string, unknown> {
    if (field === "BizUnitName") {
      const hit = bizUnits.find((b) => String(b.BizUnit) === String(value));
      return hit
        ? { ...data, BizUnit: hit.BizUnit, BizUnitName: hit.BizUnitName }
        : { ...data, BizUnitName: String(value) };
    }
    return { ...data, [field]: value };
  },
};
