import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    title: "Application Form｜测试服务器版",
    description: "东证国际金融集团有限公司职位申请及入职资料测试流程",
    metadataBase: new URL(origin),
    openGraph: {
      title: "Application Form｜测试服务器版",
      description: "职位申请、入职资料及HR下载测试流程",
      images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "Application Form 职位申请" }],
    },
    twitter: { card: "summary_large_image", images: [`${origin}/og.png`] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
