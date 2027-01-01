import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const torus = localFont({
  src: [
    {
      path: "../assets/fonts/torus/Torus-Thin.otf",
      weight: "100",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-Light.otf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-Regular.otf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-SemiBold.otf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-Bold.otf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-Heavy.otf",
      weight: "800",
      style: "normal",
    },
    {
      path: "../assets/fonts/torus/Torus-Heavy.otf",
      weight: "900",
      style: "normal",
    },
  ],
  variable: "--font-torus",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Isekai University // Tactical Deduction & Tournament Arena",
  description:
    "Arena deduksi kartu karakter rahasia & turnamen bracket 1v1 real-time bertema Anime, Game, dan VTuber.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={torus.variable}>
      <body className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased">
        {children}
      </body>
    </html>
  );
}
