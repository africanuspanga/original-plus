import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { VERIFY_URL } from "@/lib/brand";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(VERIFY_URL),
  title: { default: "Hakiki bidhaa yako | Original Plus", template: "%s | Original Plus" },
  description: "Hakiki kama bidhaa yako ya Original Plus ni halisi. Scan lebo, kwangua namba, pata majibu papo hapo.",
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sw" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
