// app/(protected)/monit/hed/wip/_config/cpLayout.ts
// 이식 출처: app/(protected)/monit/cp/_config/monitoringLayout.ts @ 6e6672c (2026-07-06)
// 기하(gridArea)·accent·tint는 원본 그대로, 키만 procKeys → procLocSeq로 재정의 (스펙 §3).
// CP 위치 15개(41~55) 전부 배치되므로 정상 시 기타밴드는 비어 있다.
import type { WipLayout } from "./types";

export const CP_LAYOUT: WipLayout = {
  cols: 9,
  rows: 5,
  slots: [
    { key: "main", title: "메인조립", procLocSeqs: [45], gridArea: "1 / 1 / 3 / 7", accent: "#805AD5", tint: "#EEE9FA" },
    { key: "chassis", title: "샤시탑재", procLocSeqs: [46], gridArea: "1 / 7 / 3 / 8", accent: "#2B6CB0", tint: "#E7F0FA" },
    { key: "chassis-mod", title: "샤시개조", procLocSeqs: [44], gridArea: "1 / 8 / 2 / 10", accent: "#D97706", tint: "#FEF3C7" },
    { key: "accessory", title: "액세서리", procLocSeqs: [50], gridArea: "2 / 8 / 3 / 10", accent: "#059669", tint: "#D1FAE5" },
    { key: "core-pump", title: "코어펌프", procLocSeqs: [42], gridArea: "3 / 1 / 6 / 2", accent: "#2F855A", tint: "#E6F4EA" },
    { key: "drive-unit", title: "드라이브 유닛", procLocSeqs: [41], gridArea: "3 / 2 / 6 / 4", accent: "#3A7CA5", tint: "#E2F0F7" },
    { key: "leg", title: "레그조립", procLocSeqs: [43], gridArea: "3 / 4 / 6 / 6", accent: "#4C6FFF", tint: "#E8ECFB" },
    // 원본 'etc' 통합칸: 붐탑재47·도장49·비가동53·BP_비가동54·붐조립55
    { key: "etc", title: "기타공정", procLocSeqs: [47, 49, 53, 54, 55], gridArea: "3 / 6 / 6 / 8", accent: "#6B7280", tint: "#F3F4F6" },
    { key: "test", title: "시험", procLocSeqs: [48], gridArea: "3 / 8 / 4 / 10", accent: "#B7791F", tint: "#FBF1DE" },
    { key: "final-check", title: "완성검사", procLocSeqs: [51], gridArea: "4 / 8 / 5 / 10", accent: "#C53030", tint: "#FBE8E8" },
    { key: "confirm-check", title: "확인검사", procLocSeqs: [52], gridArea: "5 / 8 / 6 / 10", accent: "#DC2626", tint: "#FEE2E2" },
  ],
};
