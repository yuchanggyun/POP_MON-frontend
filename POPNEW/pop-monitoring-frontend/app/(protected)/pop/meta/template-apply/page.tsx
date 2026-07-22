import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 재적용",
};

export default function Page() {
  return <Client />;
}
