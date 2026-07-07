// app/(protected)/pop/order-entry/page.tsx
// 사내 하도급법 대응 버전 — 작업지시성 용어를 구매발주 용어로 표시 (내부 처리는 /pop/work-entry와 동일)
// 용어 매핑: ../work-entry/_lib/terms.tsx 의 PO_TERMS
import PopWorkEntryClient from "../work-entry/Client";
import { TermsProvider } from "../work-entry/_lib/terms";

export const metadata = {
  title: "POP 발주실적등록(N) | POP Monitoring",
};

export default function Page() {
  return (
    <TermsProvider mode="po">
      <PopWorkEntryClient />
    </TermsProvider>
  );
}
