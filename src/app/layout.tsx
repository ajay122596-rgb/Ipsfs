import type { Metadata } from "next";
import { Geist, Geist_Mono, Great_Vibes } from "next/font/google";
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

/* Calligraphy display face — the elegant script on the DNKM wordmark */
const greatVibes = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Project DNKM — File Hub & Live Chat",
  description:
    "Project DNKM's private hub — share files with notes, chat live, open it from anywhere.",
  keywords: ["file sharing", "group hub", "school project", "IP project", "DNKM", "Project DNKM"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${greatVibes.variable} antialiased text-foreground`}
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
