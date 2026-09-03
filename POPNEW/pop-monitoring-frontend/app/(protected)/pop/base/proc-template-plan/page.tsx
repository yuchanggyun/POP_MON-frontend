import type { Metadata } from "next";
import { Suspense } from "react";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 공정템플릿계획",
};

// useSearchParams(딥링크 ?templateSeq=)는 App Router 규약상 Suspense 경계가 필요하다(빌드 시 CSR bailout 오류 방지).
export default function Page() {
  return (
    <Suspense fallback={null}>
      <Client />
    </Suspense>
  );
}
