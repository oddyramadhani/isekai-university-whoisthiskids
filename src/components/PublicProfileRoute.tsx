"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HOUSE_SIGILS,
  PREVIEW_LEADERBOARD,
} from "@/data/preview-data";
import {
  DEFAULT_PROFILE_CONFIG,
  ProfileStudioModal,
  UserProfileFullPage,
  type UserProfileConfig,
} from "./ProfileStudio";
import {
  getDefaultPersistedState,
  loadPersistedState,
  savePersistedState,
  slugifyUsername,
  type PersistedAppState,
} from "@/lib/preview-store";

export default function PublicProfileRoute({ username }: { username: string }) {
  const router = useRouter();
  const [appState, setAppState] = useState<PersistedAppState>(
    getDefaultPersistedState
  );
  const [studioOpen, setStudioOpen] = useState(false);

  useEffect(() => {
    setAppState(loadPersistedState());
  }, []);

  const targetSlug = slugifyUsername(decodeURIComponent(username));
  const ownSlug = slugifyUsername(appState.nickname);
  const isOwnProfile = targetSlug === ownSlug;

  // Resolve sample leaderboard profiles when visiting e.g. /u/raka-id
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
      }
    : {
        ...DEFAULT_PROFILE_CONFIG,
        customTitle: appState.grantedTitlesBySlug[targetSlug] ?? "",
        bioBBCode: sampleMatch
          ? `Pemain aktif [badge]Fakultas ${sampleMatch.faculty}[/badge] dengan [b]${sampleMatch.wins} kemenangan[/b] (${sampleMatch.points} pt, data preview).`
          : "Profil mahasiswa Isekai University (preview publik).",
      };

  function updateState(next: PersistedAppState) {
    setAppState(next);
    savePersistedState(next);
  }

  return (
    <div className="min-h-screen bg-[#0D111C] px-4 py-8 text-[#F6F3EC] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <UserProfileFullPage
          nickname={resolvedName}
          sigilId={resolvedSigil}
          discordConnected={isOwnProfile ? appState.discordConnected : true}
          config={resolvedConfig}
          onOpenStudio={() => {
            if (isOwnProfile) setStudioOpen(true);
            else router.push("/");
          }}
          onToggleDiscord={() => {
            if (!isOwnProfile) return;
            updateState({
              ...appState,
              discordConnected: !appState.discordConnected,
            });
          }}
          onBackHome={() => router.push("/")}
        />

        {!isOwnProfile ? (
          <div className="mt-6 text-center text-xs text-[#C4CADB]">
            Kamu sedang melihat profil publik <code>/u/{targetSlug}</code>.{" "}
            <Link href="/admin" className="font-bold text-[#F0C457] underline">
              Buka Super Admin untuk atur gelarnya
            </Link>
            .
          </div>
        ) : null}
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
          config={resolvedConfig}
          onChangeConfig={(nextCfg) =>
            updateState({ ...appState, profileConfig: nextCfg })
          }
        />
      ) : null}
    </div>
  );
}
