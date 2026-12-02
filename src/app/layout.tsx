import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionConfig } from "framer-motion";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";
import { Backdrop } from "@/components/hub/backdrop";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "DNKM — Team File Hub & Live Chat",
  description:
    "DNKM is Team DNK's private workspace — share files with notes, chat live, open it from anywhere.",
  keywords: ["file sharing", "group hub", "DNKM", "Team DNK", "team workspace"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <MotionConfig reducedMotion="user">
            <Backdrop />
            <div className="flex min-h-screen flex-col">{children}</div>
          </MotionConfig>
        </ThemeProvider>
        <Toaster />
      </body>
    </html>
  );
}
