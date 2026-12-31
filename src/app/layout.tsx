import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "AegisPay — Double-Entry Wallet Ledger & Payment Ops",
  description:
    "High-precision double-entry INR wallet ledger, deterministic velocity risk engine, async AI triage briefs, and daily reconciliation console.",
};

const themeInitScript = `
(function () {
  try {
    if (localStorage.getItem('aegispay_theme') === 'dark') {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-light-canvas dark:bg-dark-canvas text-light-on-canvas dark:text-dark-on-canvas font-sans selection:bg-light-primary selection:text-light-on-primary dark:selection:bg-dark-primary dark:selection:text-dark-on-primary">
        {children}
      </body>
    </html>
  );
}
