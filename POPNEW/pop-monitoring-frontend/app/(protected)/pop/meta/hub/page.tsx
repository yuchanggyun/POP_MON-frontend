import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 공정 메타 워크벤치",
};

export default function Page() {
  return <Client />;
}
