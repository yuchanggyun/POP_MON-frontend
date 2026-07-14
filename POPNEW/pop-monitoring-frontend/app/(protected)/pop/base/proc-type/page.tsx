import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 공정흐름유형등록",
};

export default function Page() {
  return <Client />;
}
