import React from "react";
import DailyChallengeClient from "@/components/DailyChallengeClient";

export const metadata = {
  title: "Daily Challenge · Isekai University",
  description:
    "Tebak karakter rahasia harian bergaya Wordle, kumpulkan Streak harian, dan buka hadiah Banner Profil eksklusif.",
};

export default function DailyChallengePage() {
  return <DailyChallengeClient />;
}
