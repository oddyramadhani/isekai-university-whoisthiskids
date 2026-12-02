import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, M_PLUS_Rounded_1c } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const mPlusRounded = M_PLUS_Rounded_1c({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-sans",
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
    <html
      lang="id"
      className={`${bricolage.variable} ${mPlusRounded.variable}`}
    >
      <body className="min-h-screen bg-[#0D111C] text-[#F4EFE6] antialiased">
        {children}
      </body>
    </html>
  );
}
