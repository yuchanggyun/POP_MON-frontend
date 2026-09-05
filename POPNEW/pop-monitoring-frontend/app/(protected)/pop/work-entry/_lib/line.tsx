// app/(protected)/pop/work-entry/_lib/line.tsx
// 라인 전용 페이지 컨텍스트 — terms.tsx(TermsProvider)와 같은 관례.
// 통합 페이지(/pop/work-entry, /pop/order-entry)는 Provider 없이 렌더 → useLine() = null.
"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { LineProfile } from "./lineProfiles";

const LineContext = createContext<LineProfile | null>(null);

export function LineProvider({
  profile,
  children,
}: {
  profile: LineProfile;
  children: ReactNode;
}) {
  return <LineContext.Provider value={profile}>{children}</LineContext.Provider>;
}

export function useLine(): LineProfile | null {
  return useContext(LineContext);
}
