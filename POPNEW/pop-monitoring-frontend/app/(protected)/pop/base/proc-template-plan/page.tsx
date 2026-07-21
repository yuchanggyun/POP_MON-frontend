import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 공정템플릿계획",
};

export default function Page() {
  return <Client />;
}
