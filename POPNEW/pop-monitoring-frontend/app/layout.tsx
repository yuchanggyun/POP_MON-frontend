import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { pretendard } from "./fonts";

export const metadata: Metadata = {
  title: "POP Monitoring",
  description: "CP 조립 라인 생산 공정 모니터링",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={`${pretendard.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
