import type { Metadata } from "next";
import Client from "./Client";

export const metadata: Metadata = {
  title: "POP 공정로케이션",
};

export default function Page() {
  return <Client />;
}
