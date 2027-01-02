"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import iuLogo from "@/assets/brand/iu-logo.png";
import { type PreviewCharacter } from "@/data/preview-data";
import {
  UserProfileCard,
  type UserProfileConfig,
} from "./ProfileStudio";
import {
  RevealedIdentityCard,
  SealedIdentityCard,
} from "./StudentTarotCard";
import {
  ChevronLeftIcon,
  HelpGuideIcon,
  ShuffleThemeIcon,
  TrophyRankIcon,
} from "./Icons";

export interface CodLeaderboardRowView {
  key: string;
  rank: number;
  slug: string;
  name: string;
  kanji: string;
  avatarUrl: string;
  bannerUrl: string;
  bannerId: string;
  wins: number;
  points: number;
  isMe: boolean;
}

interface CodDemoLandingProps {
  activePlayerName: string;
  nickname: string;
  selectedSigil: string;
  discordConnected: boolean;
  discordLabel?: string;
  userWins: number;
  userPoints: number;
  totalCatalogCount: number;
  totalDisplayCharacters: number;
  fullCatalog: PreviewCharacter[];
  isCatalogLoading?: boolean;
  oshiCharactersOverride?: PreviewCharacter[];
  effectiveProfileConfig: UserProfileConfig;
  showcaseCard: PreviewCharacter;
  onShuffleShowcase: () => void;
  onInspectCard: (
    character: PreviewCharacter,
    originRect?: DOMRect | null,
    sourceEl?: HTMLElement | null
  ) => void;
  joinCode: string;
  onChangeJoinCode: (value: string) => void;
  entryError: string;
  roomSubmitting: boolean;
  onCreateRoom: (event?: React.FormEvent) => void;
  onJoinRoom: (event: React.FormEvent) => void;
  leaderboardRows: CodLeaderboardRowView[];
  onOpenTutorial: () => void;
  onOpenStudio?: () => void;
  onOpenProfilePage: () => void;
  onToggleDiscord: () => void;
  onJumpStage: (stage: "lobby" | "assign" | "play" | "reveal") => void;
  currentUserSlug: string;
  showAdminLink: boolean;
  isLiveMode?: boolean;
}

const WALKTHROUGH_STEPS = [
  {
    id: "lobby",
    num: "01",
    label: "Atur Lobby & Aturan",
    title: "Buka Room Privat atau Gabung Kode",
    summary:
      "Tentukan jumlah pemain dari 1v1 hingga 8 orang, pilih mode permainan, atur jumlah nyawa tebakan, dan aktifkan timer giliran atau Full Ranking sesuai gaya main circle kamu.",
    details: [
      "Kapasitas fleksibel 1v1, 4 Pemain, atau 8 Pemain dalam satu room.",
      "Kontrol ritme Turn-Based dengan timer atau Free-Flow santai.",
      "Opsi selesai di Juara 1 atau Full Ranking supaya semua menebak.",
    ],
    href: "/demo/lobby",
    cta: "Buka Demo Lobby",
  },
  {
    id: "assign",
    num: "02",
    label: "Pilihkan Kartu Lawan",
    title: "Saring Mappool & Segel Target",
    summary:
      "Setiap pemain memilih karakter rahasia untuk lawan menggunakan Mappool Sheet 8/4. Kamu bisa mencari judul seri tertentu, memfilter kategori Anime, Game, atau VTuber, atau memakai Acak Kartu.",
    details: [
      "Filter kategori Anime, Game, VTuber, dan pencarian seri spesifik.",
      "Klik kartu preview untuk memeriksa Fakta Karakter sebelum disegel.",
      "Tombol Auto-Assign Acak untuk host bila ada pemain yang lama memilih.",
    ],
    href: "/demo/assigning",
    cta: "Buka Pilih Kartu",
  },
  {
    id: "play",
    num: "03",
    label: "Tanya-Jawab di Meja",
    title: "Meja Perspektif 16:9 Satu Layar Penuh",
    summary:
      "Semua kartu lawan menghadap ke tengah meja sesuai jumlah peserta tanpa perlu scroll layar. Ajukan pertanyaan Ya/Tidak, catat petunjuk di drawer, dan klik kartu lawan untuk membuka Dossier 3D.",
    details: [
      "Formasi kursi otomatis menyesuaikan 2 sampai 8 pemain dalam rasio 16:9.",
      "Fuzzy Match menerima typo ringan dan alias populer saat menebak.",
      "Panah fokus animasi menandai giliran aktif dengan tombol Skip Host.",
    ],
    href: "/demo/playing",
    cta: "Buka Meja 16:9",
  },
  {
    id: "reveal",
    num: "04",
    label: "Buka Segel & Bagikan",
    title: "Pengungkapan Kartu 3D & Peringkat Musim",
    summary:
      "Saat identitas berhasil ditebak atau nyawa habis, segel kartu terbuka penuh dalam animasi flip 3D. Pemain yang login Discord otomatis mencatat poin kemenangan ke papan klasemen musim.",
    details: [
      "Ringkasan seluruh karakter yang dipegang pemain di meja setelah ronde usai.",
      "Ekspor gambar hasil pertandingan ke PNG lewat tombol Bagikan.",
      "Skor terhubung dengan Leaderboard Musim Ini dan profil publik.",
    ],
    href: "/demo/results",
    cta: "Lihat Hasil Ronde",
  },
];

const EXTRA_MODES = [
  {
    name: "Reverse",
    spec: "Asimetris",
    desc: "Satu pemegang kartu rahasia menjawab pertanyaan seluruh meja dalam ronde cepat.",
  },
  {
    name: "Draft Battle",
    spec: "Strategi 3v3",
    desc: "Susun tim berisi 3 kartu terbaik dari 9 kandidat untuk mengejar sinergi dan counter seri.",
  },
  {
    name: "Pokajan",
    spec: "Max 4 Pemain",
    desc: "Kumpulkan kombinasi set karakter bergaya mahjong hingga mencapai Tenpai dan Tsumo.",
  },
  {
    name: "Undercover",
    spec: "Deduksi Sosial",
    desc: "Cari pemain yang memegang karakter berbeda lewat pertanyaan pancingan yang halus.",
  },
  {
    name: "Speed Trivia",
    spec: "Reaksi Cepat",
    desc: "Adu cepat menebak identitas karakter dari 4 tahap petunjuk yang terbuka bertahap.",
  },
];

const FAQS = [
  {
    num: "01",
    tag: "AKUN",
    q: "Apakah harus login Discord dulu baru bisa ikut bermain?",
    a: "Tidak wajib. Kamu bisa langsung bermain sebagai Tamu cukup dengan mengisi nickname. Login Discord hanya diperlukan kalau kamu ingin poin kemenangan masuk ke Leaderboard Musim Ini, menyimpan streak Daily Challenge, dan mengatur koleksi Oshi di profil.",
  },
  {
    num: "02",
    tag: "TEBAKAN",
    q: "Bagaimana jika salah ketik satu-dua huruf saat menebak nama karakter?",
    a: "Isekai University dilengkapi sistem Fuzzy Match. Typo ringan seperti kurang satu huruf atau penggunaan alias populer karakter tetap dianggap cocok tanpa memotong nyawamu.",
  },
  {
    num: "03",
    tag: "KAPASITAS",
    q: "Satu room bisa menampung berapa pemain maksimal?",
    a: "Mulai dari duel 2 pemain (1v1) sampai 8 pemain dalam satu meja perspektif 16:9, kecuali mode Pokajan yang dibatasi maksimal 4 pemain. Posisi kursi lawan otomatis menyesuaikan jumlah peserta.",
  },
  {
    num: "04",
    tag: "MODE",
    q: "Apa perbedaan Mode Klasik dengan mode lainnya di lobby?",
    a: "Mode Klasik dan Reverse berfokus pada tanya-jawab Ya/Tidak. Draft Battle menantang penyusunan komposisi 3 kartu; Pokajan mengadu kombinasi set dek ala mahjong; Undercover memancing peran penyusup; sedangkan Speed Trivia menguji kecepatan membaca petunjuk.",
  },
  {
    num: "05",
    tag: "ATURAN",
    q: "Untuk apa fitur Mode Taboo dan Custom Pack?",
    a: "Mode Taboo memblokir kata kunci yang terlalu mudah ditebak supaya pertanyaan lebih seru, sedangkan Custom Pack memungkinkan host membatasi pilihan karakter ke seri atau paket tertentu saja.",
  },
  {
    num: "06",
    tag: "ANTI-AFK",
    q: "Bagaimana jika ada pemain yang lama tidak merespons di tengah permainan?",
    a: "Host memiliki tombol Auto-Assign Acak saat memilih kartu agar fase persiapan tidak tertahan, serta opsi Timer Giliran, tombol Skip Giliran, dan Kick pemain AFK langsung dari bilah kontrol meja.",
  },
  {
    num: "07",
    tag: "DEMO",
    q: "Apa bedanya halaman /demo/* dengan room live di app utama?",
    a: "Tata letak meja 16:9, animasi flip kartu 3D, drawer Tanya-Jawab dan Catatan, serta alurnya sama persis. Bedanya di /demo/* semua interaksi berjalan menggunakan simulasi lokal agar kamu bebas mencoba tiap fase tanpa menunggu orang lain.",
  },
  {
    num: "08",
    tag: "KATALOG",
    q: "Apakah koleksi karakter bisa terus ditambah?",
    a: "Bisa. Halaman /admin menyediakan fitur Bulk Import yang terhubung dengan database dan pencarian AniList sehingga karakter, alias, serta fakta seri baru bisa ditambahkan kapan saja.",
  },
];

export default function LandingEditorialSections({
  activePlayerName,
  discordConnected,
  discordLabel,
  userWins,
  userPoints,
  totalCatalogCount,
  totalDisplayCharacters,
  fullCatalog,
  isCatalogLoading = false,
  oshiCharactersOverride,
  effectiveProfileConfig,
  showcaseCard,
  onShuffleShowcase,
  onInspectCard,
  joinCode,
  onChangeJoinCode,
  entryError,
  roomSubmitting,
  onCreateRoom,
  onJoinRoom,
  leaderboardRows,
  onOpenTutorial,
  onOpenStudio,
  onOpenProfilePage,
  onToggleDiscord,
  onJumpStage,
  nickname,
  selectedSigil,
  currentUserSlug,
  showAdminLink,
  isLiveMode = false,
}: CodDemoLandingProps) {
  const [activeWalkthroughIdx, setActiveWalkthroughIdx] = useState(0);
  const [openFaqNum, setOpenFaqNum] = useState<string | null>("01");

  // Slideshow state: pause toggle + keyboard arrows (R-32, R-39)
  const slideshowCards = useMemo(() => {
    const base = fullCatalog.slice(0, 12);
    return base.length > 0 ? base : [showcaseCard];
  }, [fullCatalog, showcaseCard]);

  const [isSlideshowPaused, setIsSlideshowPaused] = useState(false);
  const [isStripHovered, setIsStripHovered] = useState(false);
  const [focusedSlideIdx, setFocusedSlideIdx] = useState(0);
  const stripRef = useRef<HTMLDivElement | null>(null);

  // Bidirectional smooth snap strictly at the #hero <-> #card-gallery boundary
  const heroSnapRafRef = useRef<number | null>(null);
  const heroSnapLockUntilRef = useRef<number>(0);
  const heroSnapDirectionRef = useRef<-1 | 0 | 1>(0);

  const stopHeroSnap = useCallback(() => {
    if (heroSnapRafRef.current !== null) {
      window.cancelAnimationFrame(heroSnapRafRef.current);
      heroSnapRafRef.current = null;
    }
    heroSnapLockUntilRef.current = 0;
    heroSnapDirectionRef.current = 0;
  }, []);

  const getGallerySnapTop = useCallback(() => {
    const galleryEl = document.getElementById("card-gallery");
    if (!galleryEl) return 0;
    const headerEl = document.querySelector("header");
    const headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
    const demoNavRaw = getComputedStyle(
      document.documentElement
    ).getPropertyValue("--demo-nav-h");
    const demoNavH = Number.parseFloat(demoNavRaw) || 0;
    return Math.max(
      0,
      Math.round(
        galleryEl.getBoundingClientRect().top +
          window.scrollY -
          (headerH + demoNavH)
      )
    );
  }, []);

  const animateHeroScrollTo = useCallback(
    (targetTop: number) => {
      const startY = window.scrollY;
      const distance = targetTop - startY;
      if (Math.abs(distance) <= 4) return;

      stopHeroSnap();
      const durationMs = 560;
      heroSnapDirectionRef.current = distance > 0 ? 1 : -1;
      heroSnapLockUntilRef.current = performance.now() + durationMs + 160;
      const startTime = performance.now();

      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        window.scrollTo({
          top: Math.round(startY + distance * eased),
          behavior: "instant",
        });
        if (t < 1) {
          heroSnapRafRef.current = window.requestAnimationFrame(tick);
        } else {
          heroSnapRafRef.current = null;
        }
      };

      heroSnapRafRef.current = window.requestAnimationFrame(tick);
    },
    [stopHeroSnap]
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      // Absorb trailing trackpad momentum in same direction, cancel immediately on reversal
      if (performance.now() < heroSnapLockUntilRef.current) {
        const reversed =
          (heroSnapDirectionRef.current === 1 && event.deltaY < -16) ||
          (heroSnapDirectionRef.current === -1 && event.deltaY > 16);
        if (reversed) {
          stopHeroSnap();
          return;
        }
        event.preventDefault();
        return;
      }

      if (window.innerWidth < 1024) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        target.closest("input, textarea, select, [data-no-hero-snap]")
      ) {
        return;
      }

      const galleryTop = getGallerySnapTop();
      if (galleryTop <= 200) return;

      // Down from Hero fold -> #card-gallery
      if (event.deltaY > 8 && window.scrollY <= 120) {
        event.preventDefault();
        animateHeroScrollTo(galleryTop);
        return;
      }

      // Up from #card-gallery top boundary (or mid-Hero) -> back to Hero top
      if (
        event.deltaY < -8 &&
        window.scrollY > 80 &&
        window.scrollY <= galleryTop + 60
      ) {
        event.preventDefault();
        animateHeroScrollTo(0);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (window.innerWidth < 1024) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;

      const activeTag = document.activeElement?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        activeTag === "BUTTON" ||
        activeTag === "A"
      ) {
        return;
      }

      const galleryTop = getGallerySnapTop();
      if (galleryTop <= 200) return;

      if (
        window.scrollY <= 120 &&
        (event.key === "ArrowDown" ||
          event.key === "PageDown" ||
          (event.key === " " && !event.shiftKey))
      ) {
        event.preventDefault();
        animateHeroScrollTo(galleryTop);
        return;
      }

      if (
        window.scrollY > 80 &&
        window.scrollY <= galleryTop + 60 &&
        (event.key === "ArrowUp" ||
          event.key === "PageUp" ||
          (event.key === " " && event.shiftKey))
      ) {
        event.preventDefault();
        animateHeroScrollTo(0);
      }
    };

    const onTouchStart = () => {
      if (heroSnapRafRef.current !== null) {
        stopHeroSnap();
      }
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      stopHeroSnap();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchstart", onTouchStart);
    };
  }, [animateHeroScrollTo, getGallerySnapTop, stopHeroSnap]);

  useEffect(() => {
    if (isSlideshowPaused || isStripHovered) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const el = stripRef.current;
      if (el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0) {
          el.scrollLeft += 34 * dt;
          if (el.scrollLeft >= halfWidth) {
            el.scrollLeft -= halfWidth;
          }
          const approxCardWidth = halfWidth / slideshowCards.length;
          if (approxCardWidth > 0) {
            const nextIdx =
              Math.floor((el.scrollLeft + 40) / approxCardWidth) %
              slideshowCards.length;
            setFocusedSlideIdx((prev) => (prev === nextIdx ? prev : nextIdx));
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [isSlideshowPaused, isStripHovered, slideshowCards.length]);

  const handleStepSlideshow = (direction: -1 | 1) => {
    setIsSlideshowPaused(true);
    const el = stripRef.current;
    const len = slideshowCards.length;
    setFocusedSlideIdx((prev) => (prev + direction + len) % len);
    if (!el) return;
    const halfWidth = el.scrollWidth / 2;
    const stepPx = 224;
    if (direction < 0 && el.scrollLeft <= stepPx && halfWidth > 0) {
      el.scrollLeft = Math.max(0, halfWidth - stepPx);
    } else if (
      direction > 0 &&
      el.scrollLeft + stepPx >= halfWidth &&
      halfWidth > 0
    ) {
      el.scrollLeft = el.scrollLeft - halfWidth + stepPx;
    } else {
      el.scrollBy({ left: direction * stepPx, behavior: "smooth" });
    }
  };

  const activeWalkthrough =
    WALKTHROUGH_STEPS[activeWalkthroughIdx] ?? WALKTHROUGH_STEPS[0];
  const activeSlideCard = slideshowCards[focusedSlideIdx] ?? showcaseCard;

  const top1 = leaderboardRows[0] ?? null;
  const top2 = leaderboardRows[1] ?? null;
  const top3 = leaderboardRows[2] ?? null;
  const podiumSlots = [top2, top1, top3].filter(
    (x): x is CodLeaderboardRowView => Boolean(x)
  );
  const restRows = leaderboardRows.slice(3);
  const charCountLabel =
    totalDisplayCharacters > 0
      ? `${totalDisplayCharacters.toLocaleString("id-ID")}+`
      : `${totalCatalogCount}+`;

  return (
    <div className="flex w-full min-w-0 flex-col bg-[#111318] text-[#ECEAE4]">
      {/* ==================== BAND 1: FULL-VIEWPORT NIGHT-SKY CENTERED HERO ==================== */}
      <section
        id="hero"
        className="hero-night-sky relative flex w-full flex-col justify-between overflow-x-clip lg:min-h-[calc(100dvh-61px)]"
      >
        {/* Multi-layer CSS Starfield + Delicate 4-Point Celestial Sparkles */}
        <div
          aria-hidden="true"
          className="night-stars-static pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="night-stars-twinkle pointer-events-none absolute inset-0"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 840"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        >
          <path d="M180 120l3 10 10 3-10 3-3 10-3-10-10-3 10-3 3-10z" fill="#ECEAE4" fillOpacity="0.65" />
          <path d="M1240 160l2.5 8 8 2.5-8 2.5-2.5 8-2.5-8-8-2.5 8-2.5 2.5-8z" fill="#8EB0EC" fillOpacity="0.7" />
          <path d="M400 660l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2 2-6.5z" fill="#CFA861" fillOpacity="0.6" />
          <path d="M1070 690l3 9.5 9.5 3-9.5 3-3 9.5-3-9.5-9.5-3 9.5-3 3-9.5z" fill="#ECEAE4" fillOpacity="0.55" />
          <path d="M310 210l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5 1.5-5z" fill="#8EB0EC" fillOpacity="0.55" />
          <path d="M1125 250l1.8 5.5 5.5 1.8-5.5 1.8-1.8 5.5-1.8-5.5-5.5-1.8 5.5-1.8 1.8-5.5z" fill="#ECEAE4" fillOpacity="0.5" />
          <path d="M84 520l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z" fill="#ECEAE4" fillOpacity="0.45" />
          <path d="M1355 560l2.2 6.5 6.5 2.2-6.5 2.2-2.2 6.5-2.2-6.5-6.5-2.2 6.5-2.2 2.2-6.5z" fill="#CFA861" fillOpacity="0.5" />
        </svg>

        <div className="relative z-10 mx-auto my-auto flex w-full max-w-[1440px] flex-col items-center gap-8 px-4 pb-6 pt-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-12 lg:py-8 xl:gap-14">
          {/* Center Focal Column: IU Crest, Headline, Subcopy, Room Command Bar & Quick Links */}
          <div className="order-1 w-full min-w-0 flex-1 space-y-5 text-center lg:order-2">
            <div className="flex flex-col items-center gap-2">
              <img
                src={iuLogo.src}
                alt="Isekai University Emblem"
                width={72}
                height={72}
                className="h-16 w-16 object-contain sm:h-[72px] sm:w-[72px]"
              />
              <span className="text-xs font-semibold text-[#8EB0EC]">
                2–8 Pemain · Main Tanpa Login
              </span>
            </div>

            <div>
              <h1 className="mx-auto max-w-[18ch] break-words font-display text-[clamp(1.75rem,6.5vw,3.75rem)] font-bold uppercase leading-[1.05] tracking-tight text-[#ECEAE4]">
                Siapa di Balik{" "}
                <span className="text-[#8EB0EC]">Kartu Rahasiamu?</span>
              </h1>
              <p className="mx-auto mt-3.5 max-w-[50ch] text-sm font-light leading-relaxed text-[#B8BDC8] sm:text-base">
                Duduk melingkar bareng teman, pilih karakter Anime, Game, atau
                VTuber untuk lawanmu, lalu buka segel kartumu lewat tanya-jawab
                cepat sebelum nyawa habis.
              </p>
            </div>

            {/* Matte Room Command Bar */}
            <div className="mx-auto w-full max-w-[580px] rounded-xl border border-[#2B303C] bg-[#181B22] p-3.5 text-left sm:p-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
                <form onSubmit={onCreateRoom} className="shrink-0">
                  <button
                    type="submit"
                    disabled={roomSubmitting}
                    className="min-h-[48px] w-full rounded-lg bg-[#3D67B5] px-6 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#4974C4] active:translate-y-[1px] disabled:opacity-60 sm:w-auto"
                  >
                    {roomSubmitting ? "MEMBUKA..." : "+ BUAT ROOM PRIVAT"}
                  </button>
                </form>

                <form
                  onSubmit={onJoinRoom}
                  className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[#2B303C] bg-[#111318] p-1 focus-within:border-[#5682D4]"
                >
                  <label htmlFor="cod-room-code-input" className="sr-only">
                    Kode Room
                  </label>
                  <input
                    id="cod-room-code-input"
                    type="text"
                    value={joinCode}
                    onChange={(e) => onChangeJoinCode(e.target.value.toUpperCase())}
                    placeholder="Kode: ISU-742"
                    className="min-h-[40px] min-w-0 flex-1 bg-transparent px-3 text-xs font-semibold uppercase tracking-widest text-[#ECEAE4] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#949BA8] focus:outline-none sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={roomSubmitting}
                    className="min-h-[40px] shrink-0 rounded-md bg-[#1F232C] px-4 text-xs font-semibold uppercase tracking-wider text-[#ECEAE4] transition-colors hover:bg-[#262B36] disabled:opacity-60"
                  >
                    MASUK
                  </button>
                </form>
              </div>

              {entryError ? (
                <p
                  role="alert"
                  className="mt-2.5 inline-block border-l-2 border-[#D96B78] pl-3 text-xs font-semibold text-[#E68A95]"
                >
                  {entryError}
                </p>
              ) : null}
            </div>

            {/* Clean Centered Hyperlink Row */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
              <Link href="/tournaments" className="ui-text-link">
                Turnamen 1v1
              </Link>
              <Link href="/daily" className="ui-text-link">
                Daily Decrypt
              </Link>
              <Link href="/characters" className="ui-text-link">
                <span className="font-bold text-[#CFA861] tabular-nums">
                  {charCountLabel}
                </span>
                Karakter
              </Link>
              <button
                type="button"
                onClick={onOpenTutorial}
                className="ui-text-link ui-text-link-accent"
              >
                <HelpGuideIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Cara Main
              </button>
            </div>
          </div>

          {/* Flanking Tilted Cards (Desktop: spaced wide left/right columns via lg:contents; Mobile: centered flex pair below) */}
          <div className="order-2 flex w-full flex-wrap items-start justify-center gap-3 pt-2 sm:gap-5 lg:contents">
            {/* Left Flank: Classified Card gently tilted left */}
            <div className="w-[calc(50%-0.375rem)] min-w-[124px] max-w-[180px] -rotate-2 transition-transform duration-300 hover:rotate-0 motion-reduce:transition-none sm:w-[190px] sm:max-w-none sm:-rotate-3 lg:order-1 lg:w-[204px] lg:shrink-0 xl:w-[224px] [&>div]:w-full">
              <SealedIdentityCard
                ownerName={activePlayerName}
                livesRemaining={3}
                maxLives={3}
                matteTone
                size="sm"
              />
            </div>

            {/* Right Flank: Target // Lawan Card gently tilted right */}
            <div className="flex w-[calc(50%-0.375rem)] min-w-[124px] max-w-[180px] flex-col items-center sm:w-[190px] sm:max-w-none lg:order-3 lg:w-[204px] lg:shrink-0 xl:w-[224px]">
              <div className="w-full rotate-2 transition-transform duration-300 hover:rotate-0 motion-reduce:transition-none sm:rotate-3 [&>div]:w-full">
                <RevealedIdentityCard
                  ownerName="Target // Lawan"
                  character={showcaseCard}
                  highlightSelected
                  priorityImage
                  matteTone
                  isLoading={isCatalogLoading}
                  inspectOnCardClick
                  onInspectFacts={(rect, sourceEl) =>
                    onInspectCard(showcaseCard, rect ?? null, sourceEl ?? null)
                  }
                  size="sm"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs sm:gap-2">
                <button
                  type="button"
                  onClick={onShuffleShowcase}
                  title="Acak contoh karakter"
                  aria-label="Ganti sampel kartu karakter"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#CFA861] transition-colors hover:bg-[#1F232C] hover:text-[#ECEAE4]"
                >
                  <ShuffleThemeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <Link
                  href="/demo/playing"
                  className="ui-text-link ui-text-link-accent min-h-[32px] text-center text-xs leading-tight"
                >
                  Buka Meja Demo
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex justify-center pb-7 pt-2">
          <a
            href="#card-gallery"
            onClick={(event) => {
              if (
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ) {
                return;
              }
              event.preventDefault();
              animateHeroScrollTo(getGallerySnapTop());
            }}
            className="ui-text-link text-xs font-semibold text-[#949BA8] hover:text-[#ECEAE4]"
          >
            <span aria-hidden="true">↓</span>
            Gulir ke Galeri Kartu
          </a>
        </div>
      </section>

      {/* ==================== BAND 1B: FULL-WIDTH CARD GALLERY ==================== */}
      <section
        id="card-gallery"
        className="scroll-mt-16 w-full border-y border-[#2B303C] bg-[#151820] py-12"
      >
        <div className="w-full">
          <div className="mx-auto mb-4 flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 sm:px-8 lg:px-12">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#ECEAE4] sm:text-base">
                Galeri Kartu Aktif ({slideshowCards.length} Sampel Mappool)
              </h2>
              <p className="mt-0.5 break-words text-xs font-normal text-[#949BA8]">
                Klik kartu mana saja untuk inspeksi 3D · Target hero:{" "}
                <strong className="font-semibold text-[#CFA861]">
                  {showcaseCard.name}
                </strong>{" "}
                · Posisi strip: {activeSlideCard.name} ({activeSlideCard.origin})
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStepSlideshow(-1)}
                aria-label="Geser slideshow kartu ke kiri"
                className="flex h-10 w-10 items-center justify-center rounded-md text-[#B8BDC8] transition-colors hover:bg-[#1F232C] hover:text-[#ECEAE4]"
              >
                <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={isSlideshowPaused}
                onClick={() => setIsSlideshowPaused((prev) => !prev)}
                className={`inline-flex min-h-[36px] items-center border-b-2 px-1.5 text-xs font-semibold uppercase tracking-wide transition-colors ${
                  isSlideshowPaused
                    ? "border-[#CFA861] text-[#CFA861]"
                    : "border-transparent text-[#B8BDC8] hover:border-[#2B303C] hover:text-[#ECEAE4]"
                }`}
              >
                {isSlideshowPaused ? "Putar" : "Jeda"}
              </button>
              <button
                type="button"
                onClick={() => handleStepSlideshow(1)}
                aria-label="Geser slideshow kartu ke kanan"
                className="flex h-10 w-10 items-center justify-center rounded-md text-[#B8BDC8] transition-colors hover:bg-[#1F232C] hover:text-[#ECEAE4]"
              >
                <ChevronLeftIcon className="h-4 w-4 rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={stripRef}
            onMouseEnter={() => setIsStripHovered(true)}
            onMouseLeave={() => setIsStripHovered(false)}
            onFocusCapture={() => setIsStripHovered(true)}
            onBlurCapture={() => setIsStripHovered(false)}
            className="flex w-full items-start gap-4 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-8 [&::-webkit-scrollbar]:hidden"
          >
            {[...slideshowCards, ...slideshowCards].map((char, idx) => (
              <div
                key={`${char.id}-${idx}`}
                className="w-[172px] shrink-0 self-start transition-transform duration-200 hover:-translate-y-1 sm:w-[200px]"
              >
                <RevealedIdentityCard
                  character={char}
                  hideOwnerHeader
                  disableMarquee
                  inspectOnCardClick
                  matteTone
                  isLoading={isCatalogLoading}
                  neutralIdleBorder={char.id !== showcaseCard.id}
                  highlightSelected={char.id === showcaseCard.id}
                  onInspectFacts={(rect, sourceEl) => {
                    setIsSlideshowPaused(true);
                    onInspectCard(char, rect ?? null, sourceEl ?? null);
                  }}
                  size="sm"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ==================== BAND 2: MATTE PROFIL & KLASEMEN MUSIM ==================== */}
      <section
        id="case-study"
        className="w-full border-b border-[#2B303C] bg-[#181B22]"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-12 lg:py-14">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[#2B303C] pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8EB0EC]">
                01 // Musim Berjalan
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-[#ECEAE4] sm:text-3xl">
                Kartu Profil &amp; Podium Klasemen
              </h2>
            </div>
            {!isLiveMode ? (
              <Link
                href="/demo/leaderboard"
                className="ui-text-link ui-text-link-accent text-xs uppercase tracking-wide"
              >
                Buka Leaderboard
              </Link>
            ) : null}
          </div>

          <div className="flex flex-col items-stretch gap-6 lg:flex-row">
            <div className="w-full min-w-0 rounded-xl border border-[#2B303C] bg-[#111318] p-1.5 lg:w-[360px] lg:shrink-0 xl:w-[400px]">
              <UserProfileCard
                id="profile-card"
                nickname={nickname}
                sigilId={selectedSigil}
                discordConnected={discordConnected}
                discordLabel={discordLabel}
                wins={userWins}
                points={userPoints}
                catalog={fullCatalog}
                oshiCharactersOverride={oshiCharactersOverride}
                config={effectiveProfileConfig}
                onOpenStudio={onOpenStudio}
                onOpenProfilePage={onOpenProfilePage}
                onToggleDiscord={onToggleDiscord}
                matteTone
              />
            </div>

            <div className="flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-[#2B303C] bg-[#111318] p-4 sm:p-6">
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#2B303C] pb-3">
                  <div className="flex items-center gap-2">
                    <TrophyRankIcon className="h-4 w-4 text-[#CFA861]" aria-hidden="true" />
                    <h3 className="font-display text-lg font-bold uppercase tracking-tight text-[#ECEAE4]">
                      Peringkat Musim Ini
                    </h3>
                  </div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#8EB0EC]">
                    Skor Terverifikasi
                  </span>
                </div>

                {leaderboardRows.length === 0 ? (
                  <div className="py-6 text-center">
                    <p className="text-sm font-bold text-[#ECEAE4]">
                      Belum ada pemenang tercatat di musim ini.
                    </p>
                    <p className="mt-1 text-xs font-normal text-[#949BA8]">
                      Login Discord lalu menangkan duel multiplayer untuk
                      mencatat skor di papan klasemen.
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      className={`flex flex-col items-stretch gap-3 sm:flex-row sm:items-end ${
                        podiumSlots.length === 1 ? "mx-auto max-w-xs" : ""
                      }`}
                    >
                      {podiumSlots.map((slot) => {
                        const isFirst = slot.rank === 1;
                        return (
                          <Link
                            key={slot.key}
                            href={`/u/${slot.slug}`}
                            className={`flex min-w-0 flex-1 flex-col items-center rounded-xl border px-3 text-center transition-colors ${
                              isFirst
                                ? "border-[#CFA861] bg-[#1F232C] py-5"
                                : "border-[#2B303C] bg-[#181B22] py-4 hover:border-[#5682D4]"
                            }`}
                          >
                            <span
                              className={`text-xs font-black tabular-nums ${
                                isFirst
                                  ? "text-[#CFA861]"
                                  : slot.rank === 2
                                    ? "text-[#8EB0EC]"
                                    : "text-[#949BA8]"
                              }`}
                            >
                              #{slot.rank}
                            </span>

                            <span className="mt-2.5 flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-[#2B303C] bg-[#111318] font-display text-base font-bold text-[#ECEAE4]">
                              {slot.avatarUrl ? (
                                <img
                                  src={slot.avatarUrl}
                                  alt=""
                                  width={44}
                                  height={44}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                slot.kanji
                              )}
                            </span>

                            <p className="mt-2 w-full truncate text-sm font-bold text-[#ECEAE4]">
                              {slot.name}
                            </p>
                            <p className="mt-0.5 text-[11px] font-semibold text-[#949BA8] tabular-nums">
                              {slot.wins} MENANG
                            </p>
                            <p
                              className={`mt-1 text-sm font-extrabold tabular-nums ${
                                isFirst ? "text-[#CFA861]" : "text-[#8EB0EC]"
                              }`}
                            >
                              {slot.points.toLocaleString("id-ID")} PT
                            </p>
                          </Link>
                        );
                      })}
                    </div>

                    {restRows.length > 0 ? (
                      <div className="mt-5">
                        <div className="flex items-center gap-2 border-b border-[#2B303C] pb-2 text-[11px] font-semibold uppercase tracking-wider text-[#949BA8] sm:gap-4">
                          <span className="w-8 shrink-0 sm:w-10">RK</span>
                          <span className="min-w-0 flex-1">PEMAIN</span>
                          <span className="w-12 shrink-0 text-right sm:w-16">MENANG</span>
                          <span className="w-16 shrink-0 text-right sm:w-20">POIN</span>
                        </div>
                        <div className="divide-y divide-[#2B303C] text-xs">
                          {restRows.map((row) => (
                            <div
                              key={row.key}
                              className={`flex items-center gap-2 py-2.5 sm:gap-4 ${
                                row.isMe ? "font-semibold text-[#8EB0EC]" : "font-normal text-[#B8BDC8]"
                              }`}
                            >
                              <span className="w-8 shrink-0 font-bold tabular-nums text-[#8EB0EC] sm:w-10">
                                #{row.rank}
                              </span>
                              <Link
                                href={`/u/${row.slug}`}
                                className="min-w-0 flex-1 truncate pr-1 font-semibold text-[#ECEAE4] underline-offset-4 hover:text-[#8EB0EC] hover:underline"
                              >
                                {row.name}
                              </Link>
                              <span className="w-12 shrink-0 text-right font-normal tabular-nums text-[#949BA8] sm:w-16">
                                {row.wins}x
                              </span>
                              <span className="w-16 shrink-0 text-right font-extrabold tabular-nums text-[#CFA861] sm:w-20">
                                {row.points.toLocaleString("id-ID")}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== BAND 3: INTERACTIVE 4-STAGE WALKTHROUGH (EDITORIAL DIVIDED) ==================== */}
      <section
        id="how-it-works"
        className="w-full border-b border-[#2B303C] bg-[#111318]"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-12 lg:py-14">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8EB0EC]">
                02 // Alur Permainan
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-[#ECEAE4] sm:text-3xl">
                Empat Tahap dari Lobby Sampai Buka Segel
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenTutorial}
              className="ui-text-link ui-text-link-accent text-xs uppercase tracking-wide"
            >
              <HelpGuideIcon className="h-4 w-4" aria-hidden="true" />
              Panduan Singkat
            </button>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row">
            <div className="flex w-full min-w-0 flex-col divide-y divide-[#2B303C] border-y border-[#2B303C] lg:w-[42%] lg:shrink-0">
              {WALKTHROUGH_STEPS.map((st, idx) => {
                const isSelected = idx === activeWalkthroughIdx;
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setActiveWalkthroughIdx(idx)}
                    className={`flex min-h-[58px] w-full items-center justify-between gap-4 border-l-2 px-4 py-3.5 text-left transition-colors ${
                      isSelected
                        ? "border-l-[#5682D4] bg-[#181B22] text-[#ECEAE4]"
                        : "border-l-transparent bg-transparent text-[#949BA8] hover:bg-[#181B22]/60 hover:text-[#ECEAE4]"
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          isSelected ? "text-[#CFA861]" : "text-[#949BA8]"
                        }`}
                      >
                        {st.num}
                      </span>
                      <span
                        className={`font-display text-sm uppercase tracking-tight sm:text-base ${
                          isSelected ? "font-bold" : "font-semibold"
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-semibold uppercase ${
                        isSelected ? "text-[#8EB0EC]" : "text-[#949BA8]"
                      }`}
                    >
                      {isSelected ? "Aktif" : "Pilih"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-[#2B303C] bg-[#181B22] p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[#2B303C] pb-3 text-xs">
                  <span className="font-semibold uppercase text-[#CFA861]">
                    Tahap {activeWalkthrough.num}
                  </span>
                  <span className="font-normal text-[#949BA8]">{activeWalkthrough.href}</span>
                </div>

                <h3 className="mt-4 font-display text-2xl font-bold uppercase tracking-tight text-[#ECEAE4]">
                  {activeWalkthrough.title}
                </h3>
                <p className="mt-3 text-sm font-normal leading-relaxed text-[#B8BDC8] sm:text-base">
                  {activeWalkthrough.summary}
                </p>

                <ul className="mt-5 space-y-2.5 text-sm font-normal text-[#ECEAE4]">
                  {activeWalkthrough.details.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#5682D4]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-3 pt-2">
                <Link
                  href={activeWalkthrough.href}
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#4974C4]"
                >
                  {activeWalkthrough.cta}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== BAND 4: MODE PERMAINAN (MATTE HIGHLIGHT + DIVIDED LEDGER) ==================== */}
      <section
        id="pricing"
        className="w-full border-b border-[#2B303C] bg-[#181B22]"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 lg:px-12 lg:py-14">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8EB0EC]">
                03 // Variasi Mode
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight text-[#ECEAE4] sm:text-3xl">
                Enam Mode Permainan dalam Satu Room
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-normal text-[#949BA8]">
              <span>
                <strong className="font-bold text-[#ECEAE4] tabular-nums">
                  {charCountLabel}
                </strong>{" "}
                Karakter Terdaftar
              </span>
              <span aria-hidden="true" className="text-[#2B303C]">
                /
              </span>
              <span>
                <strong className="font-bold text-[#CFA861]">6</strong> Mode Permainan
              </span>
              <span aria-hidden="true" className="text-[#2B303C]">
                /
              </span>
              <span>
                <strong className="font-bold text-[#8EB0EC]">2–8</strong> Kursi
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-6 lg:flex-row">
            <div className="w-full min-w-0 rounded-xl border border-[#2B303C] border-t-2 border-t-[#5682D4] bg-[#111318] p-6 sm:p-7 lg:w-[42%] lg:shrink-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold uppercase text-[#CFA861]">
                  Mode Inti
                </span>
                <span className="font-normal text-[#949BA8]">2–8 Pemain</span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold uppercase tracking-tight text-[#ECEAE4]">
                Mode Klasik &amp; Party Table
              </h3>
              <p className="mt-3 text-sm font-normal leading-relaxed text-[#B8BDC8]">
                Aturan standar Isekai University di atas meja perspektif 16:9.
                Kamu bisa menyalakan Mode Taboo supaya pertanyaan tidak terlalu
                mudah, atau memilih Full Ranking agar semua peserta ikut
                menyelesaikan ronde.
              </p>

              <ul className="mt-5 space-y-2 border-t border-[#2B303C] pt-4 text-sm font-normal text-[#ECEAE4]">
                <li>Dossier 3D Flip interaktif untuk setiap kartu di meja</li>
                <li>Fuzzy Match otomatis + 1x Trait Hint gratis per ronde</li>
                <li>Simpan hasil akhir pertandingan dalam gambar PNG</li>
              </ul>

              <div className="mt-6 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onJumpStage("lobby")}
                  className="min-h-[44px] rounded-lg bg-[#3D67B5] px-5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-[#4974C4]"
                >
                  Atur di Lobby
                </button>
                <button
                  type="button"
                  onClick={() => onJumpStage("play")}
                  className="ui-text-link ui-text-link-accent text-xs uppercase tracking-wide"
                >
                  Coba Meja 16:9
                </button>
              </div>
            </div>

            <div className="w-full min-w-0 flex-1 rounded-xl border border-[#2B303C] bg-[#111318] px-5 py-2 sm:px-6">
              <div className="divide-y divide-[#2B303C]">
                {EXTRA_MODES.map((m) => (
                  <div
                    key={m.name}
                    className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center sm:gap-6"
                  >
                    <div className="min-w-0 sm:w-44 sm:shrink-0">
                      <h3 className="font-display text-base font-bold uppercase tracking-tight text-[#ECEAE4]">
                        {m.name}
                      </h3>
                      <span className="text-[11px] font-semibold uppercase text-[#8EB0EC]">
                        {m.spec}
                      </span>
                    </div>
                    <p className="text-sm font-normal leading-relaxed text-[#B8BDC8]">
                      {m.desc}
                    </p>
                  </div>
                ))}

                <div className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
                  <div className="min-w-0 sm:w-44 sm:shrink-0">
                    <h3 className="font-display text-base font-bold uppercase tracking-tight text-[#CFA861]">
                      Turnamen 1v1
                    </h3>
                    <span className="text-[11px] font-semibold uppercase text-[#949BA8]">
                      Sistem Bracket
                    </span>
                  </div>
                  <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-normal leading-relaxed text-[#B8BDC8]">
                      Kompetisi eliminasi dengan tema seri khusus per babak dan
                      gelar juara otomatis.
                    </p>
                    <Link
                      href="/tournaments"
                      className="ui-text-link ui-text-link-accent shrink-0 text-xs uppercase tracking-wide"
                    >
                      Lihat Turnamen
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== BAND 5: EDITORIAL FAQ (DIVIDED ROWS, BARE +/-) ==================== */}
      <section
        id="faqs"
        className="scroll-mt-24 w-full border-b border-[#2B303C] bg-[#111318]"
      >
        <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-12 sm:px-8 lg:flex-row lg:px-12 lg:py-14">
          <div className="w-full min-w-0 lg:w-[33%] lg:shrink-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8EB0EC]">
              04 // Pertanyaan Umum
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold uppercase tracking-tight text-[#ECEAE4]">
              Hal yang Sering Ditanyakan
            </h2>
            <p className="mt-3 text-sm font-light leading-relaxed text-[#949BA8]">
              Ringkasan aturan main, sistem tebakan Fuzzy Match, kontrol AFK,
              dan perbedaan mode simulasi demo dengan room live.
            </p>
          </div>

          <div className="flex min-w-0 flex-1 flex-col divide-y divide-[#2B303C] border-y border-[#2B303C]">
            {FAQS.map((item) => {
              const isOpen = openFaqNum === item.num;
              const panelId = `cod-faq-panel-${item.num}`;
              return (
                <div
                  key={item.num}
                  className={`border-l-2 transition-colors ${
                    isOpen
                      ? "border-l-[#5682D4] bg-[#181B22]"
                      : "border-l-transparent bg-transparent hover:bg-[#181B22]/50"
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() =>
                      setOpenFaqNum((prev) =>
                        prev === item.num ? null : item.num
                      )
                    }
                    className="flex min-h-[58px] w-full items-center justify-between gap-4 px-4 py-4 text-left sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <span
                        className={`shrink-0 text-base font-extrabold tabular-nums ${
                          isOpen ? "text-[#CFA861]" : "text-[#8EB0EC]"
                        }`}
                      >
                        {item.num}
                      </span>
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#949BA8]">
                          {item.tag}
                        </span>
                        <p className="font-display text-sm font-bold uppercase leading-snug tracking-tight text-[#ECEAE4] sm:text-base">
                          {item.q}
                        </p>
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`shrink-0 px-1 text-xl font-black leading-none transition-colors ${
                        isOpen ? "text-[#8EB0EC]" : "text-[#949BA8]"
                      }`}
                    >
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>

                  <div
                    id={panelId}
                    className={
                      isOpen
                        ? "flex flex-col px-4 pb-4 pt-1 sm:pl-[56px] sm:pr-5"
                        : "hidden"
                    }
                  >
                    <p className="text-sm font-normal leading-relaxed text-[#B8BDC8]">
                      {item.a}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ==================== BAND 6: SINGLE-LINE MATTE FOOTER (10 SHORT LINKS) ==================== */}
      <footer className="w-full border-t border-[#2B303C] bg-[#181B22] text-[#ECEAE4]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-3 px-4 py-4 sm:px-8 lg:flex-row lg:items-center lg:gap-4 lg:px-12">
          <span className="flex shrink-0 items-center gap-2">
            <img
              src={iuLogo.src}
              alt=""
              width={26}
              height={26}
              className="h-[26px] w-[26px] shrink-0 object-contain"
            />
            <span className="font-display text-sm font-bold uppercase tracking-tight text-[#ECEAE4]">
              Isekai University
            </span>
          </span>

          <nav
            aria-label="Navigasi footer"
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs xl:gap-x-5"
          >
            {isLiveMode ? (
              <>
                <Link href="/" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Beranda
                </Link>
                <Link href="/daily" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Daily
                </Link>
                <Link href="/tournaments" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Turnamen
                </Link>
                <Link href="/characters" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Mappool
                </Link>
                <Link href={`/u/${currentUserSlug}`} className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Profil
                </Link>
                <Link href="/demo" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Demo Arena
                </Link>
              </>
            ) : (
              <>
                <Link href="/demo/lobby" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Lobby
                </Link>
                <Link href="/demo/assigning" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Pilih
                </Link>
                <Link href="/demo/playing" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Meja
                </Link>
                <Link href="/demo/results" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Hasil
                </Link>
                <Link href="/daily" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Daily
                </Link>
                <Link href="/tournaments" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Turnamen
                </Link>
                <Link href="/characters" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Mappool
                </Link>
                <Link href={`/u/${currentUserSlug}`} className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Profil
                </Link>
                <Link href="/" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                  Live
                </Link>
              </>
            )}
            {showAdminLink ? (
              <Link href="/admin" className="ui-text-link min-h-[30px] whitespace-nowrap font-normal">
                Admin
              </Link>
            ) : null}
          </nav>

          <button
            type="button"
            disabled={roomSubmitting}
            onClick={() => onCreateRoom()}
            className="min-h-[34px] shrink-0 rounded-lg bg-[#3D67B5] px-3.5 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#4974C4] disabled:opacity-60"
          >
            {roomSubmitting ? "Membuka..." : "+ Buat Room"}
          </button>
        </div>
      </footer>
    </div>
  );
}
