import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 생산로케이션작업공정",
};

export default function Page() {
  return <Client />;
}
