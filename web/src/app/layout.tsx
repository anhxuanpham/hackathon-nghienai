import type { Metadata } from "next";
import { Be_Vietnam_Pro, Newsreader, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-newsreader",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-source-serif",
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-be-vietnam",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Hội Quán Trading — Bản tin Hàng hóa Phái sinh MXV",
    template: "%s | Hội Quán Trading",
  },
  description:
    "Tin tức, phân tích và số liệu thị trường hàng hóa phái sinh liên thông MXV (Nông sản, Năng lượng, Kim loại, Nguyên liệu công nghiệp) đồng bộ qua MCP Hội Quán Trading.",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Hội Quán Trading",
    title: "Hội Quán Trading — Bản tin Hàng hóa Phái sinh MXV",
    description:
      "Bản tin hàng hóa phái sinh liên thông MXV do ban biên tập kiểm chứng, tích hợp dữ liệu MCP cập nhật theo lịch.",
  },
  alternates: {
    types: {
      "application/rss+xml": `${siteUrl}/rss.xml`,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${newsreader.variable} ${sourceSerif.variable} ${beVietnamPro.variable}`}
    >
      <body className="bg-paper text-ink antialiased">{children}</body>
    </html>
  );
}
