"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HOUSE_SIGILS,
  PREVIEW_LEADERBOARD,
  type PreviewCharacter,
} from "@/data/preview-data";
import {
  DEFAULT_PROFILE_CONFIG,
  ProfileStudioModal,
  UserProfileFullPage,
  type UserProfileConfig,
} from "./ProfileStudio";
import { ThemeBackdrop } from "./ThemeBackdrop";
import type { UserProgressionSummary } from "@/lib/progression";
import type { ProfileImageBadge } from "@/lib/profile-badges";
import {
  getDefaultPersistedState,
  loadPersistedState,
  savePersistedState,
  slugifyUsername,
  type PersistedAppState,
} from "@/lib/preview-store";

interface LiveProfilePayload {
  id: string;
  usernameSlug: string;
  nickname: string;
  sigilId: string;
  grantedTitle: string;
  grantedTitleColor?: string;
  profileBadges?: ProfileImageBadge[];
  profileConfig: Record<string, unknown>;
  wins: number;
  points: number;
  oshiCharacters: PreviewCharacter[];
  collectionCharacters?: PreviewCharacter[];
  progression?: UserProgressionSummary | null;
  recentMatches?: Array<{
    id: string;
    roomCode: string;
    characterName: string;
    characterOrigin: string;
    characterImageUrl?: string;
    rank: number | null;
    points: number;
    outcome: "won" | "forfeit" | "eliminated";
    playedAt: string;
  }>;
}

function hydrateProfileConfig(
  raw: Record<string, unknown> | null | undefined,
  grantedTitle: string,
  grantedTitleColor = ""
): UserProfileConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    ...DEFAULT_PROFILE_CONFIG,
    layout:
      src.layout === "banner-hero" ||
      src.layout === "oshi-spotlight" ||
      src.layout === "compact-card"
        ? src.layout
        : DEFAULT_PROFILE_CONFIG.layout,
    bannerId:
      typeof src.bannerId === "string" && src.bannerId
        ? src.bannerId
        : DEFAULT_PROFILE_CONFIG.bannerId,
    bannerImageUrl:
      typeof src.bannerImageUrl === "string" ? src.bannerImageUrl : "",
    avatarImageUrl:
      typeof src.avatarImageUrl === "string" ? src.avatarImageUrl : "",
    accentColor:
      typeof src.accentColor === "string" && src.accentColor
        ? src.accentColor
        : DEFAULT_PROFILE_CONFIG.accentColor,
    bioBBCode:
      typeof src.bioBBCode === "string"
        ? src.bioBBCode
        : DEFAULT_PROFILE_CONFIG.bioBBCode,
    oshiIds: Array.isArray(src.oshiIds)
      ? src.oshiIds.filter((x): x is string => typeof x === "string").slice(0, 3)
      : DEFAULT_PROFILE_CONFIG.oshiIds,
    tags: Array.isArray(src.tags)
      ? src.tags.filter((x): x is string => typeof x === "string").slice(0, 5)
      : DEFAULT_PROFILE_CONFIG.tags,
    blocks: Array.isArray(src.blocks)
      ? (src.blocks as UserProfileConfig["blocks"])
      : DEFAULT_PROFILE_CONFIG.blocks,
    customTitle: grantedTitle,
    customTitleColor: grantedTitleColor,
  };
}

export default function PublicProfileRoute({ username }: { username: string }) {
  const router = useRouter();
  const [appState, setAppState] = useState<PersistedAppState>(
    getDefaultPersistedState
  );
  const [studioOpen, setStudioOpen] = useState(false);

  const [mode, setMode] = useState<"loading" | "live" | "preview">("loading");
  const [liveProfile, setLiveProfile] = useState<LiveProfilePayload | null>(
    null
  );
  const [liveIsOwner, setLiveIsOwner] = useState(false);
  const [liveNotFound, setLiveNotFound] = useState(false);
  const [draftNickname, setDraftNickname] = useState("");
  const [draftSigil, setDraftSigil] = useState("torii");
  const [draftConfig, setDraftConfig] = useState<UserProfileConfig>(
    DEFAULT_PROFILE_CONFIG
  );
  const [saveNotice, setSaveNotice] = useState("");

  const targetSlug = slugifyUsername(decodeURIComponent(username));

  const fetchLiveProfile = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/users/${encodeURIComponent(decodeURIComponent(username))}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        mode?: "live" | "preview";
        isOwner?: boolean;
        profile?: LiveProfilePayload | null;
      };

      if (data.mode === "live") {
        setMode("live");
        if (res.status === 404 || !data.profile) {
          setLiveNotFound(true);
          setLiveProfile(null);
          return;
        }
        setLiveNotFound(false);
        setLiveProfile(data.profile);
        setLiveIsOwner(Boolean(data.isOwner));
        setDraftNickname(data.profile.nickname);
        setDraftSigil(data.profile.sigilId || "torii");
        setDraftConfig(
          hydrateProfileConfig(
            data.profile.profileConfig,
            data.profile.grantedTitle,
            data.profile.grantedTitleColor ?? ""
          )
        );
        return;
      }

      setMode("preview");
    } catch {
      setMode("preview");
    }
  }, [username]);

  useEffect(() => {
    setAppState(loadPersistedState());
    fetchLiveProfile();
  }, [fetchLiveProfile]);

  async function handleCloseLiveStudio() {
    setStudioOpen(false);
    if (mode !== "live" || !liveIsOwner || !liveProfile) return;
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: draftNickname.trim() || liveProfile.nickname,
          sigilId: draftSigil,
          profileConfig: draftConfig,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setSaveNotice("Perubahan profil tersimpan.");
        await fetchLiveProfile();
      } else {
        setSaveNotice(data.error ?? "Gagal menyimpan profil ke server.");
      }
    } catch {
      setSaveNotice("Gagal menyimpan profil ke server.");
    }
  }

  async function handleLiveLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  if (mode === "loading") {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#0D1019] px-4 text-xs font-semibold text-[#949BA8]">
        <ThemeBackdrop themeId="matte" />
        <span className="relative z-10">Memuat profil /u/{targetSlug}...</span>
      </div>
    );
  }

  if (mode === "live" && liveNotFound) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#0D1019] px-4 text-center text-[#ECEAE4]">
        <ThemeBackdrop themeId="matte" />
        <div className="relative z-10 max-w-md rounded-xl border border-[#2B303C] bg-[#181B22] p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#E68A95]">
            Profil Tidak Ditemukan
          </h1>
          <p className="mt-2 text-sm text-[#B8BDC8]">
            Pemain dengan alamat <code>/u/{targetSlug}</code> belum terdaftar
            di Isekai University.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  if (mode === "live" && liveProfile) {
    return (
      <div className="relative min-h-screen bg-[#0D1019] px-4 py-8 text-[#ECEAE4] sm:px-6">
        <ThemeBackdrop themeId="matte" />
        <div className="relative z-10 mx-auto max-w-6xl space-y-4">
          {saveNotice ? (
            <p
              role="status"
              className="rounded-lg border border-[#3D67B5] bg-[#1F232C] px-4 py-2.5 text-xs font-semibold text-[#8EB0EC]"
            >
              {saveNotice}
            </p>
          ) : null}

          <UserProfileFullPage
            nickname={liveIsOwner ? draftNickname : liveProfile.nickname}
            sigilId={liveIsOwner ? draftSigil : liveProfile.sigilId}
            discordConnected={true}
            discordLabel={`@${liveProfile.usernameSlug}`}
            usernameSlug={liveProfile.usernameSlug}
            wins={liveProfile.wins}
            points={liveProfile.points}
            canEdit={liveIsOwner}
            oshiCharactersOverride={liveProfile.oshiCharacters}
            collectionCharacters={liveProfile.collectionCharacters}
            profileBadges={liveProfile.profileBadges}
            progression={liveProfile.progression}
            recentMatches={liveProfile.recentMatches}
            config={draftConfig}
            onOpenStudio={
              liveIsOwner
                ? () => {
                    setSaveNotice("");
                    setStudioOpen(true);
                  }
                : undefined
            }
            onToggleDiscord={liveIsOwner ? handleLiveLogout : undefined}
            onBackHome={() => router.push("/")}
          />
        </div>

        {liveIsOwner ? (
          <ProfileStudioModal
            open={studioOpen}
            onClose={handleCloseLiveStudio}
            nickname={draftNickname}
            onChangeNickname={setDraftNickname}
            sigilId={draftSigil}
            onChangeSigil={setDraftSigil}
            discordConnected={true}
            initialOshiCharacters={liveProfile.oshiCharacters}
            profileBadges={liveProfile.profileBadges}
            bestDailyStreak={liveProfile.progression?.dailyStreak.bestStreak ?? 0}
            config={draftConfig}
            onChangeConfig={setDraftConfig}
          />
        ) : null}
      </div>
    );
  }

  // Fallback local preview mode when DATABASE_URL is absent
  const ownSlug = slugifyUsername(appState.nickname);
  const isOwnProfile = targetSlug === ownSlug;
  const sampleMatch = PREVIEW_LEADERBOARD.find((row) => {
    const clean = row.name.replace(/\s*\(Contoh\)$/i, "");
    return slugifyUsername(clean) === targetSlug;
  });

  const resolvedName = isOwnProfile
    ? appState.nickname
    : sampleMatch
      ? sampleMatch.name.replace(/\s*\(Contoh\)$/i, "")
      : decodeURIComponent(username);

  const resolvedSigil = isOwnProfile
    ? appState.sigilId
    : sampleMatch
      ? HOUSE_SIGILS.find((s) => s.shortLabel === sampleMatch.faculty)?.id ??
        "torii"
      : "torii";

  const resolvedConfig: UserProfileConfig = isOwnProfile
    ? {
        ...appState.profileConfig,
        customTitle:
          appState.grantedTitlesBySlug[ownSlug] ??
          appState.profileConfig.customTitle,
        customTitleColor:
          appState.grantedTitleColorsBySlug[ownSlug] ??
          appState.profileConfig.customTitleColor ??
          "",
      }
    : {
        ...DEFAULT_PROFILE_CONFIG,
        customTitle: appState.grantedTitlesBySlug[targetSlug] ?? "",
        customTitleColor: appState.grantedTitleColorsBySlug[targetSlug] ?? "",
        bioBBCode: sampleMatch
          ? `Pemain aktif [badge]Fakultas ${sampleMatch.faculty}[/badge] dengan [b]${sampleMatch.wins} kemenangan[/b] (${sampleMatch.points} pt, data preview).`
          : "Profil mahasiswa Isekai University (preview publik).",
      };

  function updateState(next: PersistedAppState) {
    setAppState(next);
    savePersistedState(next);
  }

  return (
    <div className="relative min-h-screen bg-[#0D1019] px-4 py-8 text-[#ECEAE4] sm:px-6">
      <ThemeBackdrop themeId="matte" />
      <div className="relative z-10 mx-auto max-w-6xl">
        <UserProfileFullPage
          nickname={resolvedName}
          sigilId={resolvedSigil}
          discordConnected={isOwnProfile ? appState.discordConnected : true}
          usernameSlug={targetSlug}
          wins={
            isOwnProfile
              ? appState.userWins
              : sampleMatch?.wins ?? 0
          }
          points={
            isOwnProfile
              ? appState.userPoints
              : sampleMatch?.points ?? 0
          }
          canEdit={isOwnProfile}
          profileBadges={appState.profileBadgesBySlug[targetSlug] ?? []}
          config={resolvedConfig}
          onOpenStudio={isOwnProfile ? () => setStudioOpen(true) : undefined}
          onToggleDiscord={
            isOwnProfile
              ? () =>
                  updateState({
                    ...appState,
                    discordConnected: !appState.discordConnected,
                  })
              : undefined
          }
          onBackHome={() => router.push("/")}
        />
      </div>

      {isOwnProfile ? (
        <ProfileStudioModal
          open={studioOpen}
          onClose={() => setStudioOpen(false)}
          nickname={appState.nickname}
          onChangeNickname={(val) =>
            updateState({ ...appState, nickname: val })
          }
          sigilId={appState.sigilId}
          onChangeSigil={(val) => updateState({ ...appState, sigilId: val })}
          discordConnected={appState.discordConnected}
          profileBadges={appState.profileBadgesBySlug[targetSlug] ?? []}
          config={resolvedConfig}
          onChangeConfig={(nextCfg) =>
            updateState({ ...appState, profileConfig: nextCfg })
          }
        />
      ) : null}
    </div>
  );
}
