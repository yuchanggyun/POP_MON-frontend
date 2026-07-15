// app/(protected)/monit/hed/wip/_config/atLayout.ts
// 이식 출처: app/(protected)/monit/at/_lib/constants.ts LOCATION_SECTIONS @ 6e6672c (2026-07-06)
// 원본에는 기하가 없어(세로 섹션 목록) 본 설계에서 신규 정의:
// 실측 공정순서(LocationProc.ProcSeq: 사상장329 → 세척장331 → 파워셀342 → 브라켓343)대로 가로 4칸.
// accent/tint는 원본 정의 그대로. CRUSHER(64·65·66)·비가동(40)·기타(56)는 기타밴드로 흐른다.
import type { WipLayout } from "./types";

export const AT_LAYOUT: WipLayout = {
  cols: 4,
  rows: 1,
  slots: [
    { key: "grinding", title: "사상장", procLocSeqs: [38], gridArea: "1 / 1 / 2 / 2", accent: "#D97706", tint: "#FEF3C7" },
    { key: "washing", title: "세척장", procLocSeqs: [39], gridArea: "1 / 2 / 2 / 3", accent: "#2B6CB0", tint: "#E7F0FA" },
    { key: "powercell", title: "파워셀조립", procLocSeqs: [36], gridArea: "1 / 3 / 2 / 4", accent: "#2F855A", tint: "#E6F4EA" },
    { key: "bracket", title: "브라켓 조립", procLocSeqs: [37], gridArea: "1 / 4 / 2 / 5", accent: "#805AD5", tint: "#EEE9FA" },
  ],
};
