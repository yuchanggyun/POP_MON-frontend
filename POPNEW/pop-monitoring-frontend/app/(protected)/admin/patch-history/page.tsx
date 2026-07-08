import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = { title: "패치이력 조회" };

export default function Page() {
  return <Client />;
}
