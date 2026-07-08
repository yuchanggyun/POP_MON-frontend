// app/(protected)/parts/wh-stock/page.tsx
import WhStockClient from "./Client";

export const metadata = { title: "카테고리별 창고재고조회 | POP Monitoring" };
export default function Page() { return <WhStockClient />; }
