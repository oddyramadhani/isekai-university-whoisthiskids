"use client";

import React, { useEffect, useState } from "react";
import { CrossSealIcon } from "./Icons";

export type TutorialStepIndex = 0 | 1 | 2 | 3 | 4;

interface CalloutItem {
  num: 1 | 2 | 3;
  title: string;
  desc: string;
}

interface TutorialStepMeta {
  id: string;
  label: string;
  heading: string;
  subtitle: string;
  callouts: CalloutItem[];
}

const STEPS: TutorialStepMeta[] = [
  {
    id: "home",
    label: "1. Beranda",
    heading: "Mulai Room & Profil",
    subtitle: "Buat room privat sendiri, gabung lewat kode teman, atau atur kartu profilmu.",
    callouts: [
      {
        num: 1,
        title: "Buat Room atau Masuk Kode",
        desc: "Klik Buat Room Privat untuk jadi Host, atau masukkan kode room teman lalu tekan Masuk.",
      },
      {
        num: 2,
        title: "Profil & Login Discord",
        desc: "Klik PFP mini profile atau ikon kanan atas untuk atur banner, bio, dan 3 Oshi. Login Discord wajib agar poin tercatat.",
      },
      {
        num: 3,
        title: "Leaderboard Musim Ini",
        desc: "Setiap menang ronde multiplayer (minimal 2 pemain) memakai akun Discord, kamu mendapat +100 pt ke Podium.",
      },
    ],
  },
  {
    id: "lobby",
    label: "2. Lobby",
    heading: "Party, Aturan, & Siap Main",
    subtitle: "Ajak 2 sampai 8 pemain ke party Banner Pennant dan tentukan mode permainan.",
    callouts: [
      {
        num: 1,
        title: "Undang Teman & Kelola Party",
        desc: "Klik kartu Undang Teman atau ikon salin di samping kode room untuk bagikan link. Host bisa mengeluarkan pemain AFK lewat ikon silang saat hover.",
      },
      {
        num: 2,
        title: "Tombol Perisai READY",
        desc: "Klik perisai READY di ujung bawah banner kartumu sendiri agar Host tahu kamu sudah siap mulai.",
      },
      {
        num: 3,
        title: "Aturan Ronde & Mulai",
        desc: "Host atur Ritme (Turn-Based gantian atau Free-Flow bebas), Nyawa (1/3/5/Bebas), dan Selesai (Juara 1 langsung tamat atau Full Ranking lanjut semua).",
      },
    ],
  },
  {
    id: "assign",
    label: "3. Pilih Kartu",
    heading: "Segel Karakter untuk Lawan",
    subtitle: "Setiap pemain diam-diam memilihkan karakter rahasia untuk pemain lain di meja.",
    callouts: [
      {
        num: 1,
        title: "Cari & Filter Kategori",
        desc: "Default menampilkan Top Karakter. Ketik nama atau series, atau klik Filter untuk pilih kategori Anime, Game, dan VTuber.",
      },
      {
        num: 2,
        title: "Pilih Kartu untuk Target Lawan",
        desc: "Klik karakter dari daftar Mappool untuk diberikan ke lawan targetmu (bukan untuk dirimu sendiri).",
      },
      {
        num: 3,
        title: "Preview, Segel, & Auto-Assign",
        desc: "Cek Fact Sheet lalu klik Segel Kartu Ini. Jika ada pemain AFK, Host bisa menekan Auto-Assign Acak di pojok kanan atas.",
      },
    ],
  },
  {
    id: "poker",
    label: "4. Meja Poker",
    heading: "Tanya, Vote 4 Jawaban, & Tebak",
    subtitle: "Kamu melihat semua kartu lawan, tapi kartumu tertutup ???. Gali petunjuk dan tebak dirimu.",
    callouts: [
      {
        num: 1,
        title: "Kartu Lawan & Fact Sheet",
        desc: "Lihat karakter semua lawan di meja. Klik Fact Sheet di kartu lawan untuk bantu menjawab pertanyaan mereka secara akurat.",
      },
      {
        num: 2,
        title: "Giliran Chat, 4 Vote, & Catatan",
        desc: "Di Turn-Based, chat hanya terbuka saat giliranmu dan otomatis lanjut setelah semua lawan vote (Ya, Mendekati, Tidak, Tidak Tahu), salah tebak, atau klik Akhiri Giliran (Host bisa Skip). Semua hasil vote tersimpan di Log, dan petunjuk bisa ditulis di Catatan.",
      },
      {
        num: 3,
        title: "Tebak Pintar (Alias & Typo)",
        desc: "Ketik nama atau alias karaktermu (contoh: Hoshino, Gojo, Kobo) di kotak sebelah kartu ??? lalu klik Tebak. Sistem toleran terhadap typo ringan selama nyawamu masih ada.",
      },
    ],
  },
  {
    id: "reveal",
    label: "5. Buka Segel",
    heading: "Kartu Terbuka, Poin, & Rematch",
    subtitle: "Setelah ronde selesai, semua identitas rahasia di meja dibuka bersamaan.",
    callouts: [
      {
        num: 1,
        title: "3D Flip Kartu Rahasiamu",
        desc: "Begitu tebakanmu tepat atau nyawa habis, segel ??? berbalik 3D menampilkan karakter asli serta siapa yang memilihkannya.",
      },
      {
        num: 2,
        title: "Hasil Meja & Hadiah +100 pt",
        desc: "Lihat urutan juara dan karakter seluruh pemain. Pemenang yang login Discord otomatis menerima +100 pt ke Leaderboard Musim Ini.",
      },
      {
        num: 3,
        title: "Main Ronde Baru",
        desc: "Host cukup klik Main Ronde Baru untuk langsung kembali ke Lobby dengan party yang sama tanpa membuat kode room ulang.",
      },
    ],
  },
];

interface HighlightBoxProps {
  num: 1 | 2 | 3;
  active: number | null;
  onFocus: (n: 1 | 2 | 3) => void;
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  pinX?: number;
  pinY?: number;
}

function HighlightBox({
  num,
  active,
  onFocus,
  x,
  y,
  w,
  h,
  rx = 10,
  pinX,
  pinY,
}: HighlightBoxProps) {
  const isFocused = active === num;
  const isDimmed = active !== null && !isFocused;
  const cx = pinX ?? x + w - 2;
  const cy = pinY ?? y + 2;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`Sorotan langkah ${num}`}
      onClick={() => onFocus(num)}
      onMouseEnter={() => onFocus(num)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onFocus(num);
        }
      }}
      style={{ cursor: "pointer", opacity: isDimmed ? 0.42 : 1, transition: "opacity 160ms ease" }}
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={rx}
        fill={isFocused ? "rgba(240, 196, 87, 0.16)" : "rgba(240, 196, 87, 0.06)"}
        stroke="#F0C457"
        strokeWidth={isFocused ? 2.5 : 1.75}
        strokeDasharray={isFocused ? undefined : "5 3"}
      />
      <circle
        cx={cx}
        cy={cy}
        r={11}
        fill={isFocused ? "#F0C457" : "#0D111C"}
        stroke="#F0C457"
        strokeWidth="2"
      />
      <text
        x={cx}
        y={cy + 4}
        textAnchor="middle"
        fontSize="11"
        fontWeight="900"
        fill={isFocused ? "#0D111C" : "#F0C457"}
      >
        {num}
      </text>
    </g>
  );
}

function DesktopIllustration({
  step,
  active,
  onFocus,
}: {
  step: TutorialStepIndex;
  active: number | null;
  onFocus: (n: 1 | 2 | 3) => void;
}) {
  if (step === 0) {
    // 1. BERANDA DESKTOP
    return (
      <svg viewBox="0 0 560 340" className="h-auto w-full" aria-label="Ilustrasi layar Beranda Desktop">
        <rect width="560" height="340" rx="16" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
        {/* Header */}
        <rect x="16" y="12" width="18" height="18" rx="5" fill="#F0C457" />
        <rect x="40" y="15" width="76" height="6" rx="3" fill="#F6F3EC" />
        <rect x="40" y="24" width="54" height="4" rx="2" fill="#9CA8C2" />
        <circle cx="468" cy="21" r="10" fill="#13192B" stroke="rgba(255,255,255,0.14)" />
        <rect x="484" y="11" width="60" height="20" rx="10" fill="#13192B" stroke="rgba(255,255,255,0.14)" />
        <circle cx="494" cy="21" r="7" fill="#22304D" />
        <rect x="505" y="18" width="30" height="5" rx="2.5" fill="#F6F3EC" />

        {/* Hero Left */}
        <rect x="20" y="52" width="170" height="14" rx="4" fill="#F6F3EC" />
        <rect x="20" y="72" width="110" height="8" rx="4" fill="#41DFB3" />
        <rect x="20" y="88" width="230" height="5" rx="2.5" fill="#64748B" />
        <rect x="20" y="97" width="190" height="5" rx="2.5" fill="#64748B" />

        {/* Play Command Bar */}
        <rect x="20" y="116" width="286" height="36" rx="10" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
        <rect x="26" y="122" width="102" height="24" rx="7" fill="#F0C457" />
        <text x="77" y="137" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0D111C">Buat Room Privat</text>
        <rect x="134" y="122" width="166" height="24" rx="7" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
        <text x="144" y="137" fontSize="8.5" fill="#9CA8C2">Kode: ISU-9K2A</text>
        <rect x="256" y="125" width="40" height="18" rx="5" fill="rgba(255,255,255,0.14)" />
        <text x="276" y="137" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F6F3EC">Masuk</text>

        {/* Fanned Hero Cards */}
        <g transform="translate(362 56) rotate(-4)">
          <rect width="74" height="102" rx="10" fill="#142547" stroke="#F0C457" strokeWidth="1.5" />
          <text x="37" y="56" textAnchor="middle" fontSize="18" fontWeight="900" fill="#F0C457">???</text>
        </g>
        <g transform="translate(442 62) rotate(4)">
          <rect width="74" height="102" rx="10" fill="#1E3A6E" stroke="#F0C457" strokeWidth="1.5" />
          <circle cx="37" cy="44" r="16" fill="rgba(255,255,255,0.16)" />
          <rect x="10" y="76" width="54" height="6" rx="3" fill="#F6F3EC" />
          <rect x="10" y="86" width="38" height="4" rx="2" fill="#F0C457" />
        </g>

        {/* Lower Left: osu! Player Card */}
        <rect x="20" y="176" width="174" height="148" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
        <rect x="20" y="176" width="174" height="36" rx="14" fill="#1D3866" />
        <rect x="32" y="198" width="32" height="32" rx="8" fill="#22304D" stroke="#13192B" strokeWidth="3" />
        <text x="48" y="219" textAnchor="middle" fontSize="13" fontWeight="900" fill="#41DFB3">星</text>
        <rect x="70" y="212" width="60" height="7" rx="3.5" fill="#F6F3EC" />
        <rect x="70" y="223" width="38" height="10" rx="5" fill="#41DFB3" />
        <rect x="32" y="242" width="150" height="5" rx="2.5" fill="#64748B" />
        <rect x="32" y="256" width="44" height="28" rx="6" fill="#0B0F1B" />
        <rect x="82" y="256" width="44" height="28" rx="6" fill="#0B0F1B" />
        <rect x="132" y="256" width="44" height="28" rx="6" fill="#0B0F1B" />
        <rect x="46" y="298" width="36" height="12" rx="6" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />
        <rect x="88" y="298" width="36" height="12" rx="6" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />
        <rect x="130" y="298" width="36" height="12" rx="6" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />

        {/* Lower Right: Leaderboard Podium */}
        <rect x="208" y="176" width="332" height="148" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
        <text x="224" y="196" fontSize="10" fontWeight="800" fill="#F6F3EC">Leaderboard Musim Ini</text>
        {/* Podium 2-1-3 */}
        <rect x="224" y="214" width="94" height="52" rx="9" fill="#0B0F1B" stroke="rgba(255,255,255,0.08)" />
        <text x="271" y="228" textAnchor="middle" fontSize="8" fontWeight="800" fill="#CBD5E1">#2</text>
        <text x="271" y="256" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#F0C457">1.400 pt</text>
        <rect x="326" y="206" width="96" height="60" rx="9" fill="rgba(240,196,87,0.14)" stroke="#F0C457" strokeOpacity="0.6" />
        <text x="374" y="222" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#F0C457">#1</text>
        <text x="374" y="256" textAnchor="middle" fontSize="9" fontWeight="900" fill="#F0C457">1.800 pt</text>
        <rect x="430" y="218" width="94" height="48" rx="9" fill="#0B0F1B" stroke="rgba(255,255,255,0.08)" />
        <text x="477" y="232" textAnchor="middle" fontSize="8" fontWeight="800" fill="#D4A373">#3</text>
        <text x="477" y="256" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#F0C457">1.100 pt</text>
        {/* Rows #4-#5 */}
        <line x1="224" y1="282" x2="524" y2="282" stroke="rgba(255,255,255,0.08)" />
        <rect x="224" y="289" width="120" height="5" rx="2.5" fill="#9CA8C2" />
        <rect x="476" y="289" width="46" height="5" rx="2.5" fill="#F6F3EC" />
        <line x1="224" y1="302" x2="524" y2="302" stroke="rgba(255,255,255,0.08)" />
        <rect x="224" y="309" width="104" height="5" rx="2.5" fill="#9CA8C2" />
        <rect x="476" y="309" width="46" height="5" rx="2.5" fill="#F6F3EC" />

        {/* Interactive Highlights */}
        <HighlightBox num={1} active={active} onFocus={onFocus} x={15} y={111} w={296} h={46} rx={12} pinX={308} pinY={114} />
        <HighlightBox num={2} active={active} onFocus={onFocus} x={26} y={193} w={44} h={44} rx={10} pinX={68} pinY={196} />
        <HighlightBox num={3} active={active} onFocus={onFocus} x={204} y={172} w={340} h={156} rx={16} pinX={536} pinY={180} />
      </svg>
    );
  }

  if (step === 1) {
    // 2. LOBBY PENNANT DESKTOP
    return (
      <svg viewBox="0 0 560 340" className="h-auto w-full" aria-label="Ilustrasi layar Lobby Desktop">
        <rect width="560" height="340" rx="16" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
        {/* Top Room Strip */}
        <circle cx="30" cy="28" r="12" fill="#13192B" stroke="rgba(255,255,255,0.12)" />
        <text x="52" y="27" fontSize="11" fontWeight="900" fill="#F6F3EC">Room ISU-9K2A</text>
        <text x="52" y="39" fontSize="8" fill="#9CA8C2">4 / 8 pemain di party</text>
        <circle cx="152" cy="24" r="9" fill="#13192B" stroke="#41DFB3" strokeOpacity="0.5" />
        <rect x="386" y="18" width="44" height="18" rx="9" fill="#F0C457" />
        <text x="408" y="30" textAnchor="middle" fontSize="8" fontWeight="800" fill="#0D111C">Lobby</text>
        <text x="458" y="30" textAnchor="middle" fontSize="8" fill="#9CA8C2">Pilih Kartu</text>
        <text x="514" y="30" textAnchor="middle" fontSize="8" fill="#9CA8C2">Meja Poker</text>

        {/* 4 Pennant Player Cards + 1 Invite Pennant */}
        {[
          { x: 20, col: "#1D3866", border: "#F0C457", name: "- Oddy -", ready: true, host: true },
          { x: 126, col: "#3B1E66", border: "#41DFB3", name: "KuroNeko", ready: true, host: false },
          { x: 232, col: "#144252", border: "#41DFB3", name: "SoraKaze", ready: true, host: false },
          { x: 338, col: "#4F1A34", border: "rgba(255,255,255,0.2)", name: "MinaChan", ready: false, host: false },
        ].map((p) => (
          <g key={p.name} transform={`translate(${p.x} 58)`}>
            <polygon
              points="0,0 94,0 94,174 47,196 0,174"
              fill={p.col}
              stroke={p.border}
              strokeWidth="1.8"
            />
            {p.host ? (
              <rect x="10" y="10" width="32" height="12" rx="6" fill="#F0C457" />
            ) : null}
            <rect x="29" y="54" width="36" height="36" rx="10" fill="#13192B" stroke="rgba(255,255,255,0.3)" />
            <text x="47" y="108" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#F6F3EC">{p.name}</text>
            <polygon
              points="10,144 84,144 84,168 47,186 10,168"
              fill={p.ready ? "#41DFB3" : "#151D30"}
              stroke={p.ready ? "#41DFB3" : "rgba(255,255,255,0.2)"}
            />
            <text
              x="47"
              y="162"
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="900"
              fill={p.ready ? "#091512" : "#9CA8C2"}
            >
              {p.ready ? "READY" : "NOT READY"}
            </text>
          </g>
        ))}

        {/* Invite Pennant Slot */}
        <g transform="translate(444 58)">
          <polygon
            points="0,0 96,0 96,174 48,196 0,174"
            fill="#0F1525"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <circle cx="48" cy="82" r="15" fill="rgba(255,255,255,0.08)" />
          <text x="48" y="87" textAnchor="middle" fontSize="16" fontWeight="700" fill="#F0C457">+</text>
          <text x="48" y="114" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#F6F3EC">Undang Teman</text>
        </g>

        {/* Bottom Command Dock */}
        <rect x="20" y="274" width="520" height="48" rx="12" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
        <rect x="34" y="286" width="96" height="24" rx="7" fill="#0B0F1B" />
        <rect x="37" y="289" width="48" height="18" rx="5" fill="#F0C457" />
        <rect x="142" y="286" width="96" height="24" rx="7" fill="#0B0F1B" />
        <rect x="166" y="289" width="22" height="18" rx="5" fill="#F0C457" />
        <rect x="250" y="286" width="110" height="24" rx="7" fill="#0B0F1B" />
        <rect x="304" y="289" width="53" height="18" rx="5" fill="#41DFB3" />
        <rect x="406" y="284" width="122" height="28" rx="8" fill="#F0C457" />
        <text x="467" y="301" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0D111C">Mulai Pilih Kartu</text>

        <HighlightBox num={1} active={active} onFocus={onFocus} x={439} y={53} w={106} h={206} rx={10} pinX={538} pinY={60} />
        <HighlightBox num={2} active={active} onFocus={onFocus} x={24} y={197} w={86} h={52} rx={10} pinX={106} pinY={201} />
        <HighlightBox num={3} active={active} onFocus={onFocus} x={15} y={269} w={530} h={58} rx={14} pinX={538} pinY={275} />
      </svg>
    );
  }

  if (step === 2) {
    // 3. PILIH KARTU DESKTOP
    return (
      <svg viewBox="0 0 560 340" className="h-auto w-full" aria-label="Ilustrasi layar Pilih Kartu Desktop">
        <rect width="560" height="340" rx="16" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
        {/* Top Strip */}
        <rect x="0" y="0" width="560" height="46" rx="16" fill="#0F1525" />
        <line x1="0" y1="46" x2="560" y2="46" stroke="rgba(255,255,255,0.08)" />
        <text x="20" y="24" fontSize="11" fontWeight="900" fill="#F6F3EC">Pilihkan Kartu untuk KuroNeko</text>
        <text x="20" y="37" fontSize="8" fill="#9CA8C2">2 / 4 pemain sudah menyegel kartu</text>
        <rect x="442" y="12" width="100" height="22" rx="11" fill="rgba(255,255,255,0.08)" stroke="#F0C457" strokeOpacity="0.4" />
        <text x="492" y="26" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F0C457">Auto-Assign Acak</text>

        {/* Divider 8/4 */}
        <line x1="376" y1="46" x2="376" y2="340" stroke="rgba(255,255,255,0.08)" />

        {/* Left: Search + Filter */}
        <rect x="20" y="62" width="270" height="32" rx="9" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
        <text x="34" y="81" fontSize="9" fill="#9CA8C2">Cari nama karakter atau series...</text>
        <rect x="298" y="62" width="62" height="32" rx="9" fill="#0D1220" stroke="rgba(240,196,87,0.5)" />
        <text x="329" y="81" textAnchor="middle" fontSize="9" fontWeight="800" fill="#F0C457">Filter</text>

        <text x="20" y="110" fontSize="8" fontWeight="700" fill="#9CA8C2">Menampilkan Top Karakter</text>

        {/* 2x3 Mappool Banner Tiles */}
        {[
          { x: 20, y: 120, n: "Furina", c: "GAME", col: "#F0C457", on: true },
          { x: 196, y: 120, n: "Gojo Satoru", c: "ANIME", col: "#68B5F0", on: false },
          { x: 20, y: 186, n: "Hoshino", c: "GAME", col: "#F0C457", on: false },
          { x: 196, y: 186, n: "Frieren", c: "ANIME", col: "#68B5F0", on: false },
          { x: 20, y: 252, n: "Suisei", c: "VTUBER", col: "#41DFB3", on: false },
          { x: 196, y: 252, n: "Hitori Gotoh", c: "ANIME", col: "#68B5F0", on: false },
        ].map((t) => (
          <g key={t.n} transform={`translate(${t.x} ${t.y})`}>
            <rect
              width="164"
              height="56"
              rx="10"
              fill="#0B0F1B"
              stroke={t.on ? "#F0C457" : "rgba(255,255,255,0.1)"}
              strokeWidth={t.on ? 1.8 : 1}
            />
            <rect x="114" y="8" width="42" height="14" rx="4" fill="rgba(0,0,0,0.6)" />
            <text x="135" y="18" textAnchor="middle" fontSize="7.5" fontWeight="900" fill={t.col}>{t.c}</text>
            <text x="12" y="34" fontSize="10" fontWeight="800" fill="#F6F3EC">{t.n}</text>
            <text x="12" y="47" fontSize="8" fontWeight="700" fill="#F0C457">RT 98</text>
          </g>
        ))}

        {/* Right: TCG Preview + Segel Button */}
        <rect x="412" y="64" width="112" height="156" rx="12" fill="#1E3A6E" stroke="#F0C457" strokeWidth="2.5" />
        <text x="468" y="86" textAnchor="middle" fontSize="10" fontWeight="900" fill="#F6F3EC">Furina</text>
        <circle cx="468" cy="134" r="24" fill="rgba(255,255,255,0.16)" />
        <rect x="394" y="232" width="148" height="40" rx="9" fill="#0B0F1B" stroke="rgba(255,255,255,0.08)" />
        <rect x="404" y="244" width="122" height="5" rx="2.5" fill="#9CA8C2" />
        <rect x="404" y="255" width="96" height="5" rx="2.5" fill="#64748B" />
        <rect x="394" y="284" width="148" height="34" rx="9" fill="#F0C457" />
        <text x="468" y="305" textAnchor="middle" fontSize="10" fontWeight="900" fill="#0D111C">Segel Kartu Ini</text>

        <HighlightBox num={1} active={active} onFocus={onFocus} x={15} y={56} w={350} h={44} rx={11} pinX={360} pinY={60} />
        <HighlightBox num={2} active={active} onFocus={onFocus} x={15} y={115} w={350} h={200} rx={12} pinX={360} pinY={122} />
        <HighlightBox num={3} active={active} onFocus={onFocus} x={386} y={56} w={162} h={270} rx={14} pinX={542} pinY={62} />
      </svg>
    );
  }

  if (step === 3) {
    // 4. MEJA POKER DESKTOP (8/4 Split Arena)
    return (
      <svg viewBox="0 0 560 340" className="h-auto w-full" aria-label="Ilustrasi layar Meja Poker Desktop">
        <rect width="560" height="340" rx="16" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
        {/* Left 8 Cols: Poker Felt */}
        <rect x="16" y="16" width="348" height="308" rx="34" fill="#11262C" stroke="rgba(240,196,87,0.45)" strokeWidth="1.8" />

        {/* Opponents Arc */}
        {[46, 152, 258].map((ox, idx) => (
          <g key={ox} transform={`translate(${ox} 32)`}>
            <rect width="74" height="94" rx="9" fill="#1D2A4A" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="37" y="48" textAnchor="middle" fontSize="9" fontWeight="800" fill="#F6F3EC">
              {idx === 0 ? "Furina" : idx === 1 ? "Gojo" : "Suisei"}
            </text>
            <rect x="10" y="72" width="54" height="14" rx="7" fill="#0B0F1B" />
            <text x="37" y="82" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#F0C457">Fact Sheet</text>
          </g>
        ))}

        {/* Center Question + 4 Votes */}
        <rect x="46" y="142" width="288" height="66" rx="12" fill="#0B0F1B" stroke="rgba(240,196,87,0.4)" />
        <text x="190" y="162" textAnchor="middle" fontSize="9" fontWeight="800" fill="#F6F3EC">
          &ldquo;Apakah karakterku dari game anime style?&rdquo;
        </text>
        {["Ya · 2", "Mendekati · 1", "Tidak · 0", "Tdk Tahu · 0"].map((v, i) => (
          <g key={v} transform={`translate(${54 + i * 68} 174)`}>
            <rect width="64" height="22" rx="6" fill={i === 0 ? "#41DFB3" : i === 1 ? "rgba(240,196,87,0.22)" : "rgba(255,255,255,0.1)"} />
            <text x="32" y="14" textAnchor="middle" fontSize="7" fontWeight="800" fill={i === 0 ? "#091512" : i === 1 ? "#F0C457" : "#F6F3EC"}>{v}</text>
          </g>
        ))}

        {/* Bottom Seat: Sealed ??? Card + Docked Guess */}
        <rect x="58" y="224" width="66" height="86" rx="9" fill="#142547" stroke="#F0C457" strokeWidth="1.8" />
        <text x="91" y="272" textAnchor="middle" fontSize="16" fontWeight="900" fill="#F0C457">???</text>

        <rect x="138" y="236" width="186" height="62" rx="11" fill="#0B0F1B" stroke="rgba(240,196,87,0.45)" />
        <text x="150" y="253" fontSize="8.5" fontWeight="800" fill="#F6F3EC">Tebak Karaktermu</text>
        <text x="312" y="253" textAnchor="end" fontSize="8" fontWeight="800" fill="#F0C457">3 Nyawa</text>
        <rect x="148" y="262" width="114" height="24" rx="7" fill="#13192B" stroke="rgba(255,255,255,0.12)" />
        <text x="156" y="277" fontSize="7.5" fill="#9CA8C2">Hoshino...</text>
        <rect x="268" y="262" width="46" height="24" rx="7" fill="#F0C457" />
        <text x="291" y="277" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#0D111C">Tebak</text>

        {/* Right 4 Cols: Deduction Rail */}
        <line x1="380" y1="0" x2="380" y2="340" stroke="rgba(255,255,255,0.08)" />
        <rect x="394" y="16" width="150" height="26" rx="8" fill="#0B0F1B" />
        <rect x="398" y="20" width="74" height="18" rx="6" fill="#F0C457" />
        <text x="435" y="32" textAnchor="middle" fontSize="8" fontWeight="900" fill="#0D111C">Tanya-Jawab</text>
        <text x="506" y="32" textAnchor="middle" fontSize="8" fontWeight="700" fill="#9CA8C2">Catatan</text>

        <rect x="394" y="54" width="150" height="50" rx="8" fill="#0B0F1B" />
        <rect x="404" y="64" width="60" height="5" rx="2.5" fill="#F0C457" />
        <rect x="404" y="75" width="122" height="5" rx="2.5" fill="#F6F3EC" />
        <rect x="404" y="86" width="34" height="11" rx="5.5" fill="rgba(65,223,179,0.2)" />
        <text x="421" y="94" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#41DFB3">Ya · 2</text>
        <rect x="442" y="86" width="50" height="11" rx="5.5" fill="rgba(240,196,87,0.2)" />
        <text x="467" y="94" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#F0C457">Mendekati · 1</text>

        <rect x="394" y="114" width="150" height="40" rx="8" fill="#0B0F1B" />
        <rect x="404" y="124" width="54" height="5" rx="2.5" fill="#41DFB3" />
        <rect x="404" y="135" width="118" height="5" rx="2.5" fill="#F6F3EC" />

        <text x="394" y="280" fontSize="7.5" fontWeight="700" fill="#41DFB3">Giliranmu bertanya</text>
        <rect x="394" y="288" width="106" height="28" rx="8" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
        <rect x="506" y="288" width="38" height="28" rx="8" fill="rgba(255,255,255,0.14)" />
        <text x="525" y="305" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F6F3EC">Kirim</text>

        <HighlightBox num={1} active={active} onFocus={onFocus} x={38} y={24} w={304} h={108} rx={12} pinX={338} pinY={30} />
        <HighlightBox num={2} active={active} onFocus={onFocus} x={386} y={10} w={164} h={314} rx={12} pinX={544} pinY={18} />
        <HighlightBox num={3} active={active} onFocus={onFocus} x={50} y={218} w={282} h={98} rx={14} pinX={328} pinY={224} />
      </svg>
    );
  }

  // 5. BUKA SEGEL (REVEAL & REMATCH) DESKTOP
  return (
    <svg viewBox="0 0 560 340" className="h-auto w-full" aria-label="Ilustrasi layar Buka Segel Desktop">
      <rect width="560" height="340" rx="16" fill="#0B0F1B" stroke="rgba(255,255,255,0.1)" />
      <text x="280" y="30" textAnchor="middle" fontSize="13" fontWeight="900" fill="#F6F3EC">
        Ronde Selesai! Semua Segel Dibuka
      </text>
      <text x="280" y="45" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#F0C457">
        +100 pt disimpan ke Leaderboard Musim Ini
      </text>

      {/* Left: 3D Flipped Revealed Card */}
      <g transform="translate(52 68)">
        <rect width="144" height="202" rx="14" fill="#1E3A6E" stroke="#F0C457" strokeWidth="2.8" />
        <text x="72" y="28" textAnchor="middle" fontSize="10" fontWeight="900" fill="#F6F3EC">Takanashi Hoshino</text>
        <circle cx="72" cy="96" r="32" fill="rgba(255,255,255,0.16)" />
        <text x="72" y="108" textAnchor="middle" fontSize="34" fontWeight="900" fill="#FFFFFF">星</text>
        <rect x="18" y="154" width="108" height="20" rx="10" fill="rgba(65,223,179,0.22)" />
        <text x="72" y="167" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#41DFB3">Juara #1 · Terbuka!</text>
        <text x="72" y="190" textAnchor="middle" fontSize="7.5" fill="#C4CADB">Dipilih oleh KuroNeko</text>
      </g>
      <rect x="76" y="282" width="96" height="24" rx="12" fill="rgba(255,255,255,0.1)" />
      <text x="124" y="297" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F6F3EC">Balik ke ???</text>

      {/* Right: All Players Results + Rematch Button */}
      <rect x="234" y="68" width="296" height="242" rx="16" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
      <text x="252" y="92" fontSize="10.5" fontWeight="900" fill="#F6F3EC">Hasil Seluruh Pemain</text>
      {[
        { x: 252, y: 104, p: "- Oddy - · #1", c: "Takanashi Hoshino", pt: "+100 pt" },
        { x: 390, y: 104, p: "KuroNeko · #2", c: "Furina", pt: "+100 pt" },
        { x: 252, y: 170, p: "SoraKaze · #3", c: "Gojo Satoru", pt: "+100 pt" },
        { x: 390, y: 170, p: "MinaChan", c: "Hoshimachi Suisei", pt: "Tamu" },
      ].map((r) => (
        <g key={r.p} transform={`translate(${r.x} ${r.y})`}>
          <rect width="124" height="56" rx="10" fill="#0B0F1B" stroke="rgba(255,255,255,0.08)" />
          <text x="10" y="18" fontSize="7.5" fontWeight="800" fill="#F0C457">{r.p}</text>
          <text x="10" y="34" fontSize="8.5" fontWeight="800" fill="#F6F3EC">{r.c}</text>
          <text x="10" y="47" fontSize="7" fontWeight="700" fill="#41DFB3">{r.pt}</text>
        </g>
      ))}

      {/* Rematch + Home Buttons */}
      <rect x="252" y="256" width="132" height="36" rx="18" fill="#F0C457" />
      <text x="318" y="278" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0D111C">Main Ronde Baru</text>
      <rect x="394" y="256" width="120" height="36" rx="18" fill="rgba(255,255,255,0.1)" />
      <text x="454" y="278" textAnchor="middle" fontSize="9" fontWeight="700" fill="#F6F3EC">Kembali ke Beranda</text>

      <HighlightBox num={1} active={active} onFocus={onFocus} x={44} y={60} w={160} h={252} rx={16} pinX={198} pinY={68} />
      <HighlightBox num={2} active={active} onFocus={onFocus} x={244} y={96} w={278} h={138} rx={12} pinX={516} pinY={104} />
      <HighlightBox num={3} active={active} onFocus={onFocus} x={244} y={248} w={278} h={52} rx={14} pinX={516} pinY={254} />
    </svg>
  );
}

function MobileIllustration({
  step,
  active,
  onFocus,
}: {
  step: TutorialStepIndex;
  active: number | null;
  onFocus: (n: 1 | 2 | 3) => void;
}) {
  // Portrait phone shell (260x420)
  return (
    <svg viewBox="0 0 260 420" className="mx-auto h-auto w-full max-w-[250px]" aria-label="Ilustrasi layar HP Mobile">
      <rect x="4" y="4" width="252" height="412" rx="28" fill="#0B0F1B" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
      {/* Speaker Notch */}
      <rect x="98" y="14" width="64" height="5" rx="2.5" fill="rgba(255,255,255,0.16)" />

      {step === 0 ? (
        <>
          {/* Mobile Beranda */}
          <rect x="20" y="30" width="16" height="16" rx="5" fill="#F0C457" />
          <rect x="42" y="34" width="68" height="6" rx="3" fill="#F6F3EC" />
          <circle cx="228" cy="38" r="11" fill="#22304D" stroke="#41DFB3" strokeWidth="1.5" />
          <text x="228" y="42" textAnchor="middle" fontSize="9" fontWeight="900" fill="#41DFB3">星</text>

          <rect x="20" y="60" width="150" height="12" rx="4" fill="#F6F3EC" />
          <rect x="20" y="78" width="96" height="7" rx="3.5" fill="#41DFB3" />

          {/* Stacked Command Bar */}
          <rect x="20" y="96" width="220" height="66" rx="12" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
          <rect x="28" y="104" width="204" height="24" rx="7" fill="#F0C457" />
          <text x="130" y="119" textAnchor="middle" fontSize="9" fontWeight="900" fill="#0D111C">Buat Room Privat</text>
          <rect x="28" y="134" width="150" height="20" rx="6" fill="#0B0F1B" />
          <rect x="184" y="134" width="48" height="20" rx="6" fill="rgba(255,255,255,0.15)" />
          <text x="208" y="147" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F6F3EC">Masuk</text>

          {/* Mini Profile Card */}
          <rect x="20" y="176" width="220" height="86" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
          <rect x="20" y="176" width="220" height="28" rx="14" fill="#1D3866" />
          <rect x="30" y="192" width="32" height="32" rx="8" fill="#22304D" stroke="#13192B" strokeWidth="3" />
          <text x="46" y="213" textAnchor="middle" fontSize="13" fontWeight="900" fill="#41DFB3">星</text>
          <rect x="70" y="206" width="70" height="7" rx="3.5" fill="#F6F3EC" />
          <rect x="70" y="218" width="42" height="9" rx="4.5" fill="#41DFB3" />
          <rect x="52" y="242" width="44" height="11" rx="5.5" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />
          <rect x="104" y="242" width="44" height="11" rx="5.5" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />
          <rect x="156" y="242" width="44" height="11" rx="5.5" fill="none" stroke="#41DFB3" strokeOpacity="0.5" />

          {/* Mobile Leaderboard */}
          <rect x="20" y="274" width="220" height="122" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
          <text x="32" y="294" fontSize="9.5" fontWeight="800" fill="#F6F3EC">Leaderboard Musim Ini</text>
          <rect x="30" y="308" width="60" height="46" rx="8" fill="#0B0F1B" />
          <text x="60" y="324" textAnchor="middle" fontSize="8" fontWeight="800" fill="#CBD5E1">#2</text>
          <rect x="98" y="302" width="64" height="52" rx="8" fill="rgba(240,196,87,0.14)" stroke="#F0C457" />
          <text x="130" y="318" textAnchor="middle" fontSize="8.5" fontWeight="900" fill="#F0C457">#1</text>
          <rect x="170" y="310" width="60" height="44" rx="8" fill="#0B0F1B" />
          <text x="200" y="326" textAnchor="middle" fontSize="8" fontWeight="800" fill="#D4A373">#3</text>
          <rect x="32" y="366" width="196" height="6" rx="3" fill="rgba(255,255,255,0.1)" />
          <rect x="32" y="378" width="196" height="6" rx="3" fill="rgba(255,255,255,0.08)" />

          <HighlightBox num={1} active={active} onFocus={onFocus} x={15} y={92} w={230} h={74} rx={14} pinX={240} pinY={98} />
          <HighlightBox num={2} active={active} onFocus={onFocus} x={25} y={187} w={42} h={42} rx={10} pinX={65} pinY={190} />
          <HighlightBox num={3} active={active} onFocus={onFocus} x={15} y={270} w={230} h={130} rx={16} pinX={240} pinY={278} />
        </>
      ) : step === 1 ? (
        <>
          {/* Mobile Lobby 2-Col Pennants */}
          <text x="22" y="42" fontSize="10.5" fontWeight="900" fill="#F6F3EC">Room ISU-9K2A</text>
          <text x="22" y="54" fontSize="8" fill="#9CA8C2">3 / 8 pemain di party</text>
          <circle cx="228" cy="40" r="11" fill="#13192B" stroke="#41DFB3" strokeOpacity="0.6" />

          {/* 2x2 Pennant Grid */}
          {[
            { x: 20, y: 68, col: "#1D3866", b: "#F0C457", n: "- Oddy -", r: true },
            { x: 136, y: 68, col: "#3B1E66", b: "#41DFB3", n: "KuroNeko", r: true },
            { x: 20, y: 196, col: "#144252", b: "rgba(255,255,255,0.2)", n: "SoraKaze", r: false },
          ].map((p) => (
            <g key={p.n} transform={`translate(${p.x} ${p.y})`}>
              <polygon points="0,0 104,0 104,102 52,118 0,102" fill={p.col} stroke={p.b} strokeWidth="1.6" />
              <rect x="38" y="20" width="28" height="28" rx="8" fill="#13192B" />
              <text x="52" y="64" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#F6F3EC">{p.n}</text>
              <polygon points="10,82 94,82 94,98 52,110 10,98" fill={p.r ? "#41DFB3" : "#151D30"} />
              <text x="52" y="95" textAnchor="middle" fontSize="7" fontWeight="900" fill={p.r ? "#091512" : "#9CA8C2"}>
                {p.r ? "READY" : "NOT READY"}
              </text>
            </g>
          ))}

          {/* Invite Slot */}
          <g transform="translate(136 196)">
            <polygon points="0,0 104,0 104,102 52,118 0,102" fill="#0F1525" stroke="rgba(255,255,255,0.25)" strokeDasharray="4 3" />
            <text x="52" y="54" textAnchor="middle" fontSize="16" fontWeight="800" fill="#F0C457">+</text>
            <text x="52" y="74" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F6F3EC">Undang Teman</text>
          </g>

          {/* Bottom Dock Stacked */}
          <rect x="20" y="328" width="220" height="72" rx="12" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
          <rect x="28" y="336" width="98" height="18" rx="5" fill="#0B0F1B" />
          <rect x="134" y="336" width="98" height="18" rx="5" fill="#0B0F1B" />
          <rect x="28" y="362" width="204" height="28" rx="8" fill="#F0C457" />
          <text x="130" y="379" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0D111C">Mulai Pilih Kartu</text>

          <HighlightBox num={1} active={active} onFocus={onFocus} x={132} y={192} w={112} h={126} rx={10} pinX={238} pinY={198} />
          <HighlightBox num={2} active={active} onFocus={onFocus} x={24} y={146} w={96} h={38} rx={8} pinX={116} pinY={150} />
          <HighlightBox num={3} active={active} onFocus={onFocus} x={15} y={324} w={230} h={80} rx={14} pinX={240} pinY={330} />
        </>
      ) : step === 2 ? (
        <>
          {/* Mobile Pilih Kartu */}
          <text x="20" y="42" fontSize="10" fontWeight="900" fill="#F6F3EC">Pilih untuk KuroNeko</text>
          {/* Search + Filter */}
          <rect x="20" y="54" width="166" height="28" rx="8" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
          <text x="30" y="71" fontSize="8" fill="#9CA8C2">Cari karakter...</text>
          <rect x="192" y="54" width="48" height="28" rx="8" fill="#13192B" stroke="#F0C457" strokeOpacity="0.55" />
          <text x="216" y="71" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F0C457">Filter</text>

          {/* 3 Banner Tiles */}
          {[
            { y: 94, n: "Furina", c: "GAME", on: true },
            { y: 146, n: "Gojo Satoru", c: "ANIME", on: false },
            { y: 198, n: "Suisei", c: "VTUBER", on: false },
          ].map((t) => (
            <g key={t.n} transform={`translate(20 ${t.y})`}>
              <rect width="220" height="44" rx="10" fill="#13192B" stroke={t.on ? "#F0C457" : "rgba(255,255,255,0.1)"} strokeWidth={t.on ? 1.8 : 1} />
              <text x="12" y="20" fontSize="9.5" fontWeight="800" fill="#F6F3EC">{t.n}</text>
              <text x="12" y="34" fontSize="7.5" fontWeight="700" fill="#F0C457">RT 98</text>
              <text x="208" y="18" textAnchor="end" fontSize="7.5" fontWeight="900" fill="#68B5F0">{t.c}</text>
            </g>
          ))}

          {/* Preview Card + Seal CTA */}
          <rect x="20" y="256" width="220" height="144" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
          <rect x="34" y="268" width="66" height="84" rx="9" fill="#1E3A6E" stroke="#F0C457" strokeWidth="1.8" />
          <text x="67" y="314" textAnchor="middle" fontSize="9" fontWeight="900" fill="#F6F3EC">Furina</text>
          <rect x="110" y="274" width="118" height="6" rx="3" fill="#F6F3EC" />
          <rect x="110" y="286" width="110" height="5" rx="2.5" fill="#9CA8C2" />
          <rect x="110" y="296" width="96" height="5" rx="2.5" fill="#9CA8C2" />
          <rect x="30" y="362" width="200" height="28" rx="8" fill="#F0C457" />
          <text x="130" y="379" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0D111C">Segel Kartu Ini</text>

          <HighlightBox num={1} active={active} onFocus={onFocus} x={15} y={49} w={230} h={38} rx={10} pinX={240} pinY={54} />
          <HighlightBox num={2} active={active} onFocus={onFocus} x={15} y={90} w={230} h={158} rx={12} pinX={240} pinY={96} />
          <HighlightBox num={3} active={active} onFocus={onFocus} x={15} y={252} w={230} h={152} rx={14} pinX={240} pinY={260} />
        </>
      ) : step === 3 ? (
        <>
          {/* Mobile Meja Poker + Bottom 3-Tab Bar */}
          <rect x="18" y="30" width="224" height="320" rx="26" fill="#11262C" stroke="rgba(240,196,87,0.45)" strokeWidth="1.5" />

          {/* 2 Opponent Cards */}
          <rect x="32" y="44" width="92" height="92" rx="10" fill="#1D2A4A" stroke="#CBD5E1" />
          <text x="78" y="88" textAnchor="middle" fontSize="9" fontWeight="800" fill="#F6F3EC">Furina</text>
          <rect x="44" y="114" width="68" height="14" rx="7" fill="#0B0F1B" />
          <text x="78" y="124" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#F0C457">Fact Sheet</text>

          <rect x="136" y="44" width="92" height="92" rx="10" fill="#1D2A4A" stroke="#CBD5E1" />
          <text x="182" y="88" textAnchor="middle" fontSize="9" fontWeight="800" fill="#F6F3EC">Gojo</text>
          <rect x="148" y="114" width="68" height="14" rx="7" fill="#0B0F1B" />
          <text x="182" y="124" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#F0C457">Fact Sheet</text>

          {/* Center Vote Box */}
          <rect x="28" y="148" width="204" height="58" rx="10" fill="#0B0F1B" stroke="rgba(240,196,87,0.4)" />
          <text x="130" y="166" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F6F3EC">&ldquo;Dari game anime?&rdquo;</text>
          <rect x="32" y="176" width="44" height="20" rx="6" fill="#41DFB3" />
          <text x="54" y="189" textAnchor="middle" fontSize="7" fontWeight="900" fill="#091512">Ya</text>
          <rect x="80" y="176" width="52" height="20" rx="6" fill="rgba(240,196,87,0.22)" />
          <text x="106" y="189" textAnchor="middle" fontSize="7" fontWeight="800" fill="#F0C457">Mendekati</text>
          <rect x="136" y="176" width="42" height="20" rx="6" fill="rgba(244,124,135,0.2)" />
          <text x="157" y="189" textAnchor="middle" fontSize="7" fontWeight="800" fill="#F47C87">Tidak</text>
          <rect x="182" y="176" width="46" height="20" rx="6" fill="rgba(255,255,255,0.12)" />
          <text x="205" y="189" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#C4CADB">Tdk Tahu</text>

          {/* Sealed Card + Guess Box */}
          <rect x="30" y="218" width="58" height="78" rx="8" fill="#142547" stroke="#F0C457" strokeWidth="1.6" />
          <text x="59" y="262" textAnchor="middle" fontSize="14" fontWeight="900" fill="#F0C457">???</text>
          <rect x="96" y="224" width="134" height="66" rx="10" fill="#0B0F1B" stroke="rgba(240,196,87,0.45)" />
          <text x="106" y="241" fontSize="8" fontWeight="800" fill="#F6F3EC">Tebak Karakter</text>
          <rect x="104" y="250" width="76" height="24" rx="6" fill="#13192B" />
          <rect x="184" y="250" width="38" height="24" rx="6" fill="#F0C457" />
          <text x="203" y="265" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#0D111C">Tebak</text>

          {/* Mobile Sticky 3-Tab Bottom Bar */}
          <rect x="12" y="362" width="236" height="42" rx="14" fill="#13192B" stroke="rgba(255,255,255,0.14)" />
          <text x="52" y="387" textAnchor="middle" fontSize="8" fontWeight="900" fill="#F0C457">Meja</text>
          <text x="130" y="387" textAnchor="middle" fontSize="8" fontWeight="800" fill="#F6F3EC">Tanya-Jawab</text>
          <text x="208" y="387" textAnchor="middle" fontSize="8" fontWeight="800" fill="#C4CADB">Catatan</text>

          <HighlightBox num={1} active={active} onFocus={onFocus} x={26} y={38} w={208} h={104} rx={12} pinX={230} pinY={44} />
          <HighlightBox num={2} active={active} onFocus={onFocus} x={10} y={358} w={240} h={50} rx={16} pinX={242} pinY={364} />
          <HighlightBox num={3} active={active} onFocus={onFocus} x={25} y={212} w={210} h={90} rx={12} pinX={230} pinY={218} />
        </>
      ) : (
        <>
          {/* Mobile Buka Segel & Rematch */}
          <text x="130" y="42" textAnchor="middle" fontSize="10" fontWeight="900" fill="#F6F3EC">Semua Segel Dibuka!</text>
          <text x="130" y="55" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#F0C457">+100 pt ke Leaderboard</text>

          {/* 3D Flipped Card */}
          <rect x="76" y="68" width="108" height="142" rx="12" fill="#1E3A6E" stroke="#F0C457" strokeWidth="2.2" />
          <text x="130" y="90" textAnchor="middle" fontSize="9" fontWeight="900" fill="#F6F3EC">Hoshino</text>
          <circle cx="130" cy="134" r="22" fill="rgba(255,255,255,0.16)" />
          <text x="130" y="143" textAnchor="middle" fontSize="24" fontWeight="900" fill="#FFFFFF">星</text>
          <rect x="90" y="178" width="80" height="18" rx="9" fill="rgba(65,223,179,0.24)" />
          <text x="130" y="190" textAnchor="middle" fontSize="7.5" fontWeight="900" fill="#41DFB3">Juara #1</text>

          {/* Results List */}
          <rect x="20" y="224" width="220" height="104" rx="12" fill="#13192B" stroke="rgba(255,255,255,0.08)" />
          <text x="32" y="242" fontSize="8.5" fontWeight="800" fill="#F6F3EC">Hasil Pemain</text>
          <rect x="30" y="250" width="200" height="28" rx="7" fill="#0B0F1B" />
          <text x="38" y="267" fontSize="8" fontWeight="800" fill="#F0C457">#1 - Oddy - · Hoshino</text>
          <text x="222" y="267" textAnchor="end" fontSize="7.5" fontWeight="800" fill="#41DFB3">+100 pt</text>
          <rect x="30" y="286" width="200" height="28" rx="7" fill="#0B0F1B" />
          <text x="38" y="303" fontSize="8" fontWeight="800" fill="#C4CADB">#2 KuroNeko · Furina</text>
          <text x="222" y="303" textAnchor="end" fontSize="7.5" fontWeight="800" fill="#41DFB3">+100 pt</text>

          {/* Rematch CTA */}
          <rect x="20" y="342" width="220" height="52" rx="12" fill="#13192B" stroke="rgba(255,255,255,0.1)" />
          <rect x="30" y="352" width="200" height="32" rx="16" fill="#F0C457" />
          <text x="130" y="372" textAnchor="middle" fontSize="9.5" fontWeight="900" fill="#0D111C">Main Ronde Baru</text>

          <HighlightBox num={1} active={active} onFocus={onFocus} x={68} y={62} w={124} h={154} rx={14} pinX={186} pinY={68} />
          <HighlightBox num={2} active={active} onFocus={onFocus} x={15} y={220} w={230} h={112} rx={14} pinX={240} pinY={226} />
          <HighlightBox num={3} active={active} onFocus={onFocus} x={15} y={338} w={230} h={60} rx={14} pinX={240} pinY={344} />
        </>
      )}
    </svg>
  );
}

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
  initialStep?: TutorialStepIndex;
}

export function HowToPlayModal({
  open,
  onClose,
  initialStep = 0,
}: HowToPlayModalProps) {
  const [step, setStep] = useState<TutorialStepIndex>(initialStep);
  const [deviceView, setDeviceView] = useState<"desktop" | "mobile">("desktop");
  const [focusedPin, setFocusedPin] = useState<1 | 2 | 3 | null>(1);

  useEffect(() => {
    if (!open) return;
    setStep(initialStep);
    setFocusedPin(1);
    setDeviceView(window.innerWidth < 768 ? "mobile" : "desktop");
  }, [open, initialStep]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const current = STEPS[step];

  function goStep(next: TutorialStepIndex) {
    setStep(next);
    setFocusedPin(1);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="hud-panel esports-chamfer flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#283248] px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#68A3FF]">
              TACTICAL BRIEFING // FIELD MANUAL
            </p>
            <h2
              id="tutorial-modal-title"
              className="font-display text-lg uppercase tracking-wide text-[#F2F5FA] sm:text-xl"
            >
              Panduan Bermain{" "}
              <span className="text-[#FFC83B]">Isekai University</span>
            </h2>
            <p className="text-xs text-[#9BA7C2]">
              Klik angka sorotan di diagram atau panel kanan untuk mempelajari mekanik tiap fase.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop / HP Toggle */}
            <div
              role="group"
              aria-label="Pilih tampilan panduan"
              className="inline-flex rounded-sm border border-[#283248] bg-[#0B0C10] p-1"
            >
              <button
                type="button"
                aria-pressed={deviceView === "desktop"}
                onClick={() => setDeviceView("desktop")}
                className={`min-h-[36px] rounded-sm px-3 font-mono text-xs font-extrabold uppercase transition-colors ${
                  deviceView === "desktop"
                    ? "bg-[#2979FF] text-white"
                    : "text-[#9BA7C2] hover:text-[#F2F5FA]"
                }`}
              >
                Desktop
              </button>
              <button
                type="button"
                aria-pressed={deviceView === "mobile"}
                onClick={() => setDeviceView("mobile")}
                className={`min-h-[36px] rounded-sm px-3 font-mono text-xs font-extrabold uppercase transition-colors ${
                  deviceView === "mobile"
                    ? "bg-[#2979FF] text-white"
                    : "text-[#9BA7C2] hover:text-[#F2F5FA]"
                }`}
              >
                HP
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panduan"
              className="esports-chamfer-sm flex h-10 w-10 items-center justify-center border border-[#283248] bg-[#0B0C10] text-[#F2F5FA] transition-colors hover:border-[#FF3355] hover:bg-[#FF3355] hover:text-white"
            >
              <CrossSealIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Stepper Tabs */}
        <div
          role="tablist"
          aria-label="Tahap permainan"
          className="flex flex-wrap gap-1.5 border-b border-[#283248] bg-[#0B0C10]/80 px-5 py-2.5 sm:px-6"
        >
          {STEPS.map((item, idx) => {
            const activeTab = idx === step;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeTab}
                onClick={() => goStep(idx as TutorialStepIndex)}
                className={`min-h-[38px] rounded-sm px-3.5 font-mono text-xs font-extrabold uppercase transition-colors ${
                  activeTab
                    ? "bg-[#2979FF] text-white"
                    : "border border-[#242D40] bg-[#13161F] text-[#9BA7C2] hover:border-[#2979FF]/50 hover:text-[#F2F5FA]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body: Annotated Illustration Left + Numbered Callouts Right */}
        <div className="grid flex-1 items-center gap-6 overflow-y-auto p-5 sm:p-6 lg:grid-cols-12">
          <div className="flex flex-col items-center justify-center rounded-sm border border-[#283248] bg-[#0B0C10]/90 p-3 sm:p-4 lg:col-span-7">
            {deviceView === "desktop" ? (
              <DesktopIllustration
                step={step}
                active={focusedPin}
                onFocus={(n) => setFocusedPin(n)}
              />
            ) : (
              <MobileIllustration
                step={step}
                active={focusedPin}
                onFocus={(n) => setFocusedPin(n)}
              />
            )}
          </div>

          <div className="space-y-4 lg:col-span-5">
            <div>
              <h3 className="font-display text-xl uppercase tracking-wide text-[#F2F5FA]">
                {current.heading}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#9BA7C2]">
                {current.subtitle}
              </p>
            </div>

            <ol className="space-y-2.5">
              {current.callouts.map((c) => {
                const isSelected = focusedPin === c.num;
                return (
                  <li key={c.num}>
                    <button
                      type="button"
                      onClick={() => setFocusedPin(c.num)}
                      onMouseEnter={() => setFocusedPin(c.num)}
                      className={`flex w-full items-start gap-3 rounded-sm border p-3.5 text-left transition-all ${
                        isSelected
                          ? "border-[#FFC83B] bg-[#FFC83B]/12"
                          : "border-[#242D40] bg-[#0B0C10] hover:border-[#2979FF]/50"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm font-mono text-xs font-black ${
                          isSelected
                            ? "bg-[#FFC83B] text-[#0B0C10]"
                            : "border border-[#283248] bg-[#13161F] text-[#FFC83B]"
                        }`}
                      >
                        0{c.num}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-sm uppercase tracking-wide text-[#F2F5FA]">
                          {c.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#9BA7C2]">
                          {c.desc}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* Footer Prev / Next Controls */}
        <div className="flex items-center justify-between gap-3 border-t border-[#283248] bg-[#0B0C10]/85 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => goStep((step - 1) as TutorialStepIndex)}
            className="esports-chamfer-sm min-h-[44px] border border-[#283248] bg-[#13161F] px-5 font-mono text-xs font-bold uppercase text-[#F2F5FA] transition-colors hover:border-[#2979FF] disabled:opacity-35"
          >
            Sebelumnya
          </button>

          <span className="font-mono text-xs font-bold tabular-nums text-[#9BA7C2]">
            0{step + 1} // 0{STEPS.length}
          </span>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => goStep((step + 1) as TutorialStepIndex)}
              className="esports-chamfer-sm min-h-[44px] bg-[#2979FF] px-6 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#448AFF]"
            >
              Lanjut
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="esports-chamfer-sm min-h-[44px] bg-[#18E299] px-6 font-mono text-xs font-black uppercase tracking-wider text-[#071510] transition-colors hover:bg-[#34F0AC]"
            >
              Siap Bertanding
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
