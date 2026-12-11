export interface DemoRouteItem {
  href: string;
  label: string;
  group: "Game Flow" | "Explore & Profile" | "Admin";
  description: string;
}

export const DEMO_ROUTES: DemoRouteItem[] = [
  {
    href: "/demo",
    label: "Hub",
    group: "Game Flow",
    description: "Indeks semua halaman demo uji coba desain",
  },
  {
    href: "/demo/home",
    label: "Beranda",
    group: "Game Flow",
    description: "Halaman utama (Landing) dengan hero card & leaderboard",
  },
  {
    href: "/demo/lobby",
    label: "Lobby",
    group: "Game Flow",
    description: "Ruang tunggu pemain sebelum ronde dimulai",
  },
  {
    href: "/demo/assigning",
    label: "Pilih Kartu",
    group: "Game Flow",
    description: "Fase pemilihan kartu karakter rahasia untuk lawan",
  },
  {
    href: "/demo/playing",
    label: "Meja Poker",
    group: "Game Flow",
    description: "Meja permainan utama: Q&A, catatan, dan tebak karakter",
  },
  {
    href: "/demo/results",
    label: "Buka Segel",
    group: "Game Flow",
    description: "Hasil akhir ronde & pengungkapan kartu rahasia",
  },
  {
    href: "/demo/leaderboard",
    label: "Leaderboard",
    group: "Explore & Profile",
    description: "Papan peringkat top pemain Isekai University",
  },
  {
    href: "/demo/characters",
    label: "Karakter",
    group: "Explore & Profile",
    description: "Katalog lengkap karakter Anime, Game, dan VTuber",
  },
  {
    href: "/demo/profile",
    label: "Profil Saya",
    group: "Explore & Profile",
    description: "Halaman profil pengguna & kustomisasi Profile Studio",
  },
  {
    href: "/demo/u",
    label: "Profil Publik",
    group: "Explore & Profile",
    description: "Tampilan profil publik pemain (/u/[username])",
  },
  {
    href: "/demo/admin",
    label: "Admin",
    group: "Admin",
    description: "Panel admin manajemen karakter & pengguna",
  },
  {
    href: "/demo/admin/import",
    label: "Bulk Import",
    group: "Admin",
    description: "Studio import massal karakter dari AniList / Wiki",
  },
];
