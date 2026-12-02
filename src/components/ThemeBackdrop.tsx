"use client";

import React from "react";

interface ThemeBackdropProps {
  themeId: string;
}

/**
 * 10 simple, calm Japanese & isekai-inspired ambient SVG backdrops.
 * Positioned behind content with pointer-events-none so foreground contrast stays high.
 */
export function ThemeBackdrop({ themeId }: ThemeBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Aizome Night: Torii gate, crescent moon & subtle seigaiha waves */}
      {themeId === "aizome" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Crescent moon top-right */}
          <circle
            cx="1210"
            cy="155"
            r="92"
            fill="none"
            stroke="#E5B85B"
            strokeOpacity="0.16"
            strokeWidth="1.5"
          />
          <path
            d="M1228 96 A58 58 0 1 0 1252 198 A46 46 0 1 1 1228 96 Z"
            fill="#E5B85B"
            fillOpacity="0.24"
          />
          {/* Subtle wave arcs bottom-left */}
          <g stroke="#667AA8" strokeOpacity="0.22" fill="none" strokeWidth="1.5">
            <path d="M-40 820 Q80 740 200 820 T440 820 T680 820" />
            <path d="M-40 855 Q80 775 200 855 T440 855 T680 855" />
            <path d="M-40 890 Q80 810 200 890 T440 890 T680 890" />
          </g>
          {/* Layered night ridge */}
          <path
            d="M0 780 Q320 710 680 765 T1440 730 L1440 900 L0 900 Z"
            fill="#16213A"
            fillOpacity="0.72"
          />
          {/* Torii silhouette lower-right */}
          <g fill="#223152" fillOpacity="0.88" stroke="#E5B85B" strokeOpacity="0.2" strokeWidth="1.2">
            <path d="M1070 570 Q1200 546 1330 570 L1322 590 Q1200 568 1078 590 Z" />
            <rect x="1095" y="612" width="210" height="16" rx="2" />
            <rect x="1125" y="582" width="22" height="220" />
            <rect x="1253" y="582" width="22" height="220" />
            <rect x="1192" y="575" width="16" height="44" />
          </g>
        </svg>
      ) : null}

      {/* 2. Kyoto Matcha: Bamboo stalks & stone lantern */}
      {themeId === "matcha" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Soft mist moon */}
          <circle cx="230" cy="175" r="70" fill="#D4E8D9" fillOpacity="0.1" />
          {/* Left bamboo grove */}
          <g stroke="#4E7A61" strokeOpacity="0.34" strokeWidth="10" strokeLinecap="round">
            <path d="M72 900 L64 420 L58 0" />
            <path d="M132 900 L140 460 L152 0" strokeWidth="7" strokeOpacity="0.26" />
            <path d="M196 900 L188 510 L180 120" strokeWidth="5" strokeOpacity="0.2" />
          </g>
          {/* Bamboo nodes & leaves left */}
          <g fill="#5C8F72" fillOpacity="0.28">
            <ellipse cx="102" cy="240" rx="34" ry="7" transform="rotate(-24 102 240)" />
            <ellipse cx="114" cy="264" rx="28" ry="6" transform="rotate(14 114 264)" />
            <ellipse cx="176" cy="410" rx="32" ry="7" transform="rotate(-18 176 410)" />
            <ellipse cx="96" cy="520" rx="36" ry="7" transform="rotate(20 96 520)" />
          </g>
          {/* Right bamboo grove */}
          <g stroke="#4E7A61" strokeOpacity="0.32" strokeWidth="9" strokeLinecap="round">
            <path d="M1368 900 L1376 430 L1384 0" />
            <path d="M1308 900 L1296 470 L1284 40" strokeWidth="6" strokeOpacity="0.24" />
          </g>
          <g fill="#5C8F72" fillOpacity="0.26">
            <ellipse cx="1334" cy="210" rx="36" ry="7" transform="rotate(22 1334 210)" />
            <ellipse cx="1264" cy="340" rx="30" ry="6" transform="rotate(-16 1264 340)" />
          </g>
          {/* Stone lantern silhouette bottom-right */}
          <g fill="#1F362C" fillOpacity="0.88" stroke="#E5B85B" strokeOpacity="0.22" strokeWidth="1.2">
            <path d="M1158 688 L1212 652 L1266 688 Z" />
            <rect x="1182" y="688" width="60" height="44" rx="3" />
            <rect x="1200" y="700" width="24" height="22" fill="#E5B85B" fillOpacity="0.22" />
            <rect x="1174" y="732" width="76" height="14" rx="2" />
            <rect x="1198" y="746" width="28" height="92" />
            <path d="M1166 838 L1258 838 L1270 865 L1154 865 Z" />
          </g>
        </svg>
      ) : null}

      {/* 3. Torii Dusk: Receding Fushimi Inari torii corridor & dusk cloud bands */}
      {themeId === "torii" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Dusk cloud bands */}
          <g fill="#E5B85B" fillOpacity="0.09">
            <rect x="70" y="130" width="260" height="16" rx="8" />
            <rect x="140" y="158" width="180" height="12" rx="6" />
            <rect x="1080" y="175" width="250" height="14" rx="7" />
          </g>
          {/* Distant hill */}
          <path
            d="M0 770 Q440 690 920 755 T1440 725 L1440 900 L0 900 Z"
            fill="#2B1820"
            fillOpacity="0.78"
          />
          {/* Perspective Torii Gates right side */}
          {[
            { x: 1020, y: 540, s: 1.0, op: 0.42 },
            { x: 1120, y: 585, s: 0.76, op: 0.32 },
            { x: 1196, y: 620, s: 0.56, op: 0.24 },
          ].map((g) => (
            <g
              key={g.x}
              transform={`translate(${g.x}, ${g.y}) scale(${g.s})`}
              fill="#B34A5C"
              fillOpacity={g.op}
            >
              <path d="M0 18 Q115 -6 230 18 L222 36 Q115 16 8 36 Z" />
              <rect x="22" y="54" width="186" height="14" rx="2" />
              <rect x="46" y="28" width="20" height="240" />
              <rect x="164" y="28" width="20" height="240" />
            </g>
          ))}
          {/* Subtle single torii outline left margin */}
          <g stroke="#D96A7B" strokeOpacity="0.18" fill="none" strokeWidth="2">
            <path d="M40 640 Q120 624 200 640" />
            <path d="M56 664 L184 664" />
            <path d="M74 640 L74 840" />
            <path d="M166 640 L166 840" />
          </g>
        </svg>
      ) : null}

      {/* 4. Kuro Charcoal: Mount Fuji silhouette & sumi-e cloud ribbons */}
      {themeId === "charcoal" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Soft moon */}
          <circle cx="1170" cy="180" r="64" fill="#F4EFE6" fillOpacity="0.12" />
          {/* Sumi-e cloud strokes */}
          <g stroke="#9AA3B5" strokeOpacity="0.2" fill="none" strokeWidth="2" strokeLinecap="round">
            <path d="M60 210 H240 C260 210 260 232 238 232 H140" />
            <path d="M1110 280 H1340 C1365 280 1365 304 1335 304 H1210" />
          </g>
          {/* Mount Fuji silhouette */}
          <path
            d="M140 900 Q540 760 675 520 L765 520 Q900 760 1300 900 Z"
            fill="#1D2028"
            fillOpacity="0.88"
          />
          {/* Snow cap */}
          <path
            d="M675 520 L765 520 L806 592 L768 575 L740 604 L718 578 L692 602 L666 576 L634 592 Z"
            fill="#F4EFE6"
            fillOpacity="0.16"
          />
          {/* Horizon ink line */}
          <line x1="0" y1="840" x2="1440" y2="840" stroke="#E5B85B" strokeOpacity="0.15" strokeWidth="1.5" />
        </svg>
      ) : null}

      {/* 5. Fuji Slate: Five-tier pagoda & lake reflections */}
      {themeId === "fuji" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          <circle cx="240" cy="170" r="56" fill="#E5B85B" fillOpacity="0.14" />
          {/* Distant mountains */}
          <path
            d="M0 735 L260 660 L540 730 L880 680 L1440 745 L1440 900 L0 900 Z"
            fill="#182334"
            fillOpacity="0.72"
          />
          {/* Five-tier pagoda right side */}
          <g fill="#263650" fillOpacity="0.86" stroke="#89A4CE" strokeOpacity="0.22" strokeWidth="1">
            <rect x="1222" y="340" width="6" height="58" />
            <path d="M1176 410 Q1225 390 1274 410 L1264 424 H1186 Z" />
            <rect x="1196" y="424" width="58" height="32" />
            <path d="M1164 468 Q1225 446 1286 468 L1274 484 H1176 Z" />
            <rect x="1190" y="484" width="70" height="36" />
            <path d="M1152 532 Q1225 508 1298 532 L1284 550 H1166 Z" />
            <rect x="1182" y="550" width="86" height="40" />
            <path d="M1138 602 Q1225 576 1312 602 L1296 622 H1154 Z" />
            <rect x="1174" y="622" width="102" height="44" />
            <path d="M1122 678 Q1225 650 1328 678 L1310 700 H1140 Z" />
            <rect x="1164" y="700" width="122" height="100" />
          </g>
          {/* Calm lake ripples */}
          <g stroke="#89A4CE" strokeOpacity="0.22" strokeWidth="1.5" strokeLinecap="round">
            <line x1="120" y1="815" x2="360" y2="815" />
            <line x1="180" y1="842" x2="430" y2="842" />
            <line x1="880" y1="830" x2="1120" y2="830" />
            <line x1="940" y1="858" x2="1240" y2="858" />
          </g>
        </svg>
      ) : null}

      {/* 6. Sakura Ash: Arching sakura branches & scattered petals */}
      {themeId === "sakura" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Top-left branch */}
          <g stroke="#8B638C" strokeOpacity="0.35" fill="none" strokeWidth="5" strokeLinecap="round">
            <path d="M-20 110 Q140 130 280 210 T490 250" />
            <path d="M165 152 Q210 100 280 86" strokeWidth="3" />
            <path d="M265 202 Q300 258 368 292" strokeWidth="3" />
          </g>
          {/* Bottom-right branch */}
          <g stroke="#8B638C" strokeOpacity="0.34" fill="none" strokeWidth="5" strokeLinecap="round">
            <path d="M1460 760 Q1290 730 1150 660 T960 635" />
            <path d="M1260 715 Q1210 760 1130 780" strokeWidth="3" />
          </g>
          {/* Blossom clusters & drifting petals */}
          <g fill="#E8A2BE" fillOpacity="0.28">
            <circle cx="150" cy="145" r="14" />
            <circle cx="205" cy="118" r="10" />
            <circle cx="282" cy="88" r="12" />
            <circle cx="348" cy="222" r="11" />
            <circle cx="468" cy="248" r="9" />
            <circle cx="1290" cy="705" r="15" />
            <circle cx="1175" cy="665" r="12" />
            <circle cx="1045" cy="645" r="10" />
            {/* Drifting petals */}
            <ellipse cx="640" cy="160" rx="8" ry="4" transform="rotate(-32 640 160)" />
            <ellipse cx="1160" cy="230" rx="9" ry="4" transform="rotate(24 1160 230)" />
            <ellipse cx="1280" cy="360" rx="7" ry="3.5" transform="rotate(-18 1280 360)" />
            <ellipse cx="210" cy="640" rx="8" ry="4" transform="rotate(35 210 640)" />
            <ellipse cx="320" cy="740" rx="7" ry="3.5" transform="rotate(-22 320 740)" />
          </g>
        </svg>
      ) : null}

      {/* 7. Bamboo Forest: Arched shrine bridge & twin koi ripples */}
      {themeId === "bamboo" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Water ripples */}
          <g stroke="#5D9969" strokeOpacity="0.22" fill="none" strokeWidth="1.5">
            <ellipse cx="260" cy="730" rx="140" ry="32" />
            <ellipse cx="260" cy="730" rx="85" ry="18" />
            <ellipse cx="1190" cy="250" rx="115" ry="26" />
            <ellipse cx="1190" cy="250" rx="64" ry="14" />
          </g>
          {/* Minimalist twin koi curves */}
          <g fill="none" stroke="#E5B85B" strokeOpacity="0.22" strokeWidth="2.5" strokeLinecap="round">
            <path d="M210 715 Q260 692 308 725" />
            <path d="M300 745 Q250 764 205 736" />
          </g>
          {/* Arched taikobashi bridge bottom-right */}
          <g stroke="#4E7D57" strokeOpacity="0.4" fill="none" strokeWidth="4">
            <path d="M840 860 Q1140 650 1440 860" />
            <path d="M840 822 Q1140 612 1440 822" strokeWidth="2.5" />
            <line x1="960" y1="752" x2="960" y2="790" strokeWidth="2.5" />
            <line x1="1050" y1="715" x2="1050" y2="754" strokeWidth="2.5" />
            <line x1="1140" y1="702" x2="1140" y2="740" strokeWidth="2.5" />
            <line x1="1230" y1="715" x2="1230" y2="754" strokeWidth="2.5" />
            <line x1="1320" y1="752" x2="1320" y2="790" strokeWidth="2.5" />
          </g>
        </svg>
      ) : null}

      {/* 8. Kitsune Espresso: Hanging chochin lanterns & geometric Kitsune mask emblem */}
      {themeId === "kitsune" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Hanging chochin lanterns left & right */}
          {[
            { x: 110, y: 120, r: 34 },
            { x: 190, y: 175, r: 26 },
            { x: 1330, y: 135, r: 34 },
          ].map((l) => (
            <g key={l.x}>
              <line
                x1={l.x}
                y1="0"
                x2={l.x}
                y2={l.y - l.r}
                stroke="#E5B85B"
                strokeOpacity="0.28"
                strokeWidth="2"
              />
              <ellipse
                cx={l.x}
                cy={l.y}
                rx={l.r * 0.78}
                ry={l.r}
                fill="#D97B4A"
                fillOpacity="0.18"
                stroke="#E5B85B"
                strokeOpacity="0.34"
                strokeWidth="1.5"
              />
              <line
                x1={l.x - l.r * 0.7}
                y1={l.y}
                x2={l.x + l.r * 0.7}
                y2={l.y}
                stroke="#E5B85B"
                strokeOpacity="0.24"
                strokeWidth="1"
              />
            </g>
          ))}
          {/* Geometric Kitsune mask line-art lower-right */}
          <g
            transform="translate(1075, 535)"
            fill="none"
            stroke="#E5B85B"
            strokeOpacity="0.22"
            strokeWidth="2.2"
            strokeLinejoin="round"
          >
            <path d="M40 120 L70 15 L122 86 L178 86 L230 15 L260 120 L150 265 Z" />
            <path d="M90 145 L130 160 L98 168 Z" fill="#E5B85B" fillOpacity="0.16" />
            <path d="M210 145 L170 160 L202 168 Z" fill="#E5B85B" fillOpacity="0.16" />
            <path d="M150 96 L150 132" />
            <path d="M126 205 Q150 222 174 205" />
          </g>
        </svg>
      ) : null}

      {/* 9. Shibuya Rain: Minimalist Tokyo skyline + Tokyo Tower & fine rain lines */}
      {themeId === "shibuya" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Fine diagonal rain lines */}
          <g stroke="#78B4D9" strokeOpacity="0.18" strokeWidth="1.2" strokeLinecap="round">
            {[
              [140, 80, 105, 190],
              [310, 150, 275, 260],
              [520, 60, 485, 170],
              [840, 110, 805, 220],
              [1060, 70, 1025, 180],
              [1290, 140, 1255, 250],
              [210, 420, 175, 530],
              [1210, 390, 1175, 500],
              [90, 610, 55, 720],
              [1360, 540, 1325, 650],
            ].map(([x1, y1, x2, y2], idx) => (
              <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} />
            ))}
          </g>
          {/* Minimalist skyline */}
          <g fill="#162838" fillOpacity="0.82">
            <rect x="0" y="720" width="90" height="180" />
            <rect x="98" y="675" width="76" height="225" />
            <rect x="182" y="745" width="110" height="155" />
            <rect x="1080" y="730" width="84" height="170" />
            <rect x="1310" y="690" width="130" height="210" />
          </g>
          {/* Tokyo Tower spire silhouette right */}
          <g stroke="#5FA4CC" strokeOpacity="0.34" fill="none" strokeWidth="2.5" strokeLinejoin="round">
            <path d="M1230 390 L1230 465" />
            <path d="M1230 465 L1200 680 L1160 880" />
            <path d="M1230 465 L1260 680 L1300 880" />
            <line x1="1205" y1="635" x2="1255" y2="635" strokeWidth="5" />
            <line x1="1186" y1="745" x2="1274" y2="745" strokeWidth="6" />
            <path d="M1178 880 Q1230 820 1282 880" />
          </g>
        </svg>
      ) : null}

      {/* 10. Washi Obsidian: Isekai Academy astrolabe ring & constellations */}
      {themeId === "washi" ? (
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {/* Astrolabe compass ring upper-right */}
          <g
            transform="translate(1190, 210)"
            fill="none"
            stroke="#E5B85B"
            strokeOpacity="0.2"
            strokeWidth="1.5"
          >
            <circle cx="0" cy="0" r="165" />
            <circle cx="0" cy="0" r="136" strokeDasharray="6 8" />
            <circle cx="0" cy="0" r="88" />
            <polygon points="0,-136 118,68 -118,68" strokeOpacity="0.16" />
            <polygon points="0,136 118,-68 -118,-68" strokeOpacity="0.16" />
            <line x1="-195" y1="0" x2="195" y2="0" strokeOpacity="0.14" />
            <line x1="0" y1="-195" x2="0" y2="195" strokeOpacity="0.14" />
          </g>
          {/* Constellation lines bottom-left */}
          <g stroke="#A69EDB" strokeOpacity="0.24" strokeWidth="1.3">
            <line x1="90" y1="640" x2="175" y2="695" />
            <line x1="175" y1="695" x2="275" y2="660" />
            <line x1="275" y1="660" x2="340" y2="745" />
            <line x1="175" y1="695" x2="155" y2="795" />
          </g>
          <g fill="#E5B85B" fillOpacity="0.34">
            <circle cx="90" cy="640" r="3.5" />
            <circle cx="175" cy="695" r="4" />
            <circle cx="275" cy="660" r="3" />
            <circle cx="340" cy="745" r="3.5" />
            <circle cx="155" cy="795" r="3" />
          </g>
          {/* Subtle floating playing card outlines in margins */}
          <g fill="none" stroke="#A69EDB" strokeOpacity="0.18" strokeWidth="1.5">
            <rect x="70" y="210" width="76" height="106" rx="8" transform="rotate(-12 108 263)" />
            <rect x="1285" y="640" width="84" height="118" rx="8" transform="rotate(11 1327 699)" />
          </g>
        </svg>
      ) : null}
    </div>
  );
}
