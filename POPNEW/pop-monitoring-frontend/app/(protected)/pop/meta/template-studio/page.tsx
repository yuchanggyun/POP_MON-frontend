import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 템플릿 스튜디오",
};

export default function Page() {
  return <Client />;
}
