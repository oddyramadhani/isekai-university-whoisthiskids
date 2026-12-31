import type { Metadata } from "next";
import DemoNavBar from "./_components/DemoNavBar";

export const metadata: Metadata = {
  title: "Demo Uji Coba Desain · Isekai University",
  description:
    "Kumpulan semua halaman dalam mode demo untuk uji coba desain Isekai University.",
};

export default function DemoLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <DemoNavBar />
      {children}
    </div>
  );
}
