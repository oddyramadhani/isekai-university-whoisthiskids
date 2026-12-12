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
  title: "Isekai University - Who is this kids??",
  description:
    "Game multiplayer meja kartu tebak karakter rahasia bertema anime, game anime style, streamer/VTuber, meme anime, dan kultur Jepang.",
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
      <body className="min-h-screen bg-[#0D111C] text-[#F4EFE6] antialiased">
        {children}
      </body>
    </html>
  );
}
