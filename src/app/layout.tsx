import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { WarningBanner } from "@/components/WarningBanner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Trading Chart Viewer",
  description: "Read-only candlestick chart viewer for the trading data pipeline.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <WarningBanner />
        {children}
      </body>
    </html>
  );
}
