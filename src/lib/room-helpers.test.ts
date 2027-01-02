import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCircularAssignments,
  computeVoteTurnAdvance,
  evaluateRankedReward,
  extractRecentMatches,
  findTabooViolation,
  mergeAtomicVote,
  normalizeAllowedCategories,
  normalizeAllowedCharacterIds,
  pickTabooWords,
  prependRecentMatch,
  sanitizeProfileConfigPayload,
  type RankedRewardInput,
} from "./room-helpers.ts";

function validRankedInput(
  overrides: Partial<RankedRewardInput> = {}
): RankedRewardInput {
  const now = 1_700_000_000_000;
  return {
    winnerUserId: "usr_a",
    winnerRank: 1,
    totalPlayers: 2,
    verifiedOpponentUserIds: ["usr_b"],
    assignerUserId: "usr_b",
    winnerIpHash: "ip_hash_a",
    verifiedOpponentIpHashes: ["ip_hash_b"],
    playingStartedAtMs: now - 90_000,
    nowMs: now,
    recentRoomAwardTimestamps: [],
    lastUserAwardAtMs: null,
    ...overrides,
  };
}

test("buildCircularAssignments assigns every player a distinct target (no self-assign)", () => {
  const players = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"];
  const map = buildCircularAssignments(players);
  assert.equal(Object.keys(map).length, 8);
  const targets = new Set(Object.values(map));
  assert.equal(targets.size, 8);
  for (const p of players) {
    assert.notEqual(map[p], p);
  }
});

test("sanitizeProfileConfigPayload strips customTitle and unsafe URLs", () => {
  const safe = sanitizeProfileConfigPayload({
    customTitle: "Hacked Admin",
    layout: "oshi-spotlight",
    accentColor: "#41DFB3",
    bannerImageUrl: "javascript:alert(1)",
    avatarImageUrl: "https://cdn.example.com/pfp.png",
    bioBBCode: "[b]Hello[/b]",
    oshiIds: ["ba-hoshino", "gi-furina", "vt-kobo", "extra-ignored"],
    tags: ["Blue Archive", "HoloID"],
  });

  assert.equal("customTitle" in safe, false);
  assert.equal(safe.bannerImageUrl, "");
  assert.equal(safe.avatarImageUrl, "https://cdn.example.com/pfp.png");
  assert.equal((safe.oshiIds as string[]).length, 3);
});

test("evaluateRankedReward awards +100 pt and win for valid ranked #1 victory", () => {
  const res = evaluateRankedReward(validRankedInput());
  assert.equal(res.points, 100);
  assert.equal(res.addWin, true);
  assert.equal(res.reason, null);
});

test("evaluateRankedReward blocks GB loopholes: guest opponent, same IP, fast finish, rank cap, rematch cap, cooldown", () => {
  const now = 1_700_000_000_000;

  assert.equal(
    evaluateRankedReward(validRankedInput({ verifiedOpponentUserIds: [] })).points,
    0
  );
  assert.equal(
    evaluateRankedReward(validRankedInput({ assignerUserId: null })).points,
    0
  );
  assert.equal(
    evaluateRankedReward(
      validRankedInput({
        winnerIpHash: "same_ip",
        verifiedOpponentIpHashes: ["same_ip"],
      })
    ).points,
    0
  );
  assert.equal(
    evaluateRankedReward(
      validRankedInput({ playingStartedAtMs: now - 15_000, nowMs: now })
    ).points,
    0
  );
  assert.equal(
    evaluateRankedReward(validRankedInput({ winnerRank: 2, totalPlayers: 2 })).points,
    0
  );
  assert.equal(
    evaluateRankedReward(validRankedInput({ winnerRank: 2, totalPlayers: 4 })).points,
    35
  );
  assert.equal(
    evaluateRankedReward(
      validRankedInput({
        recentRoomAwardTimestamps: [now - 60_000, now - 120_000],
        nowMs: now,
      })
    ).points,
    0
  );
  assert.equal(
    evaluateRankedReward(
      validRankedInput({ lastUserAwardAtMs: now - 60_000, nowMs: now })
    ).points,
    0
  );
});

test("normalizeAllowedCategories deduplicates valid packs and collapses full selection to unrestricted", () => {
  assert.deepEqual(
    normalizeAllowedCategories(["anime-japan", "anime-japan", "invalid"]),
    ["anime-japan"]
  );
  assert.deepEqual(
    normalizeAllowedCategories(["anime-japan", "game-anime", "vtuber"]),
    []
  );
});

test("extractRecentMatches and prependRecentMatch keep max 10 safe HTTPS entries", () => {
  const initial = extractRecentMatches({
    _recentMatches: [
      {
        id: "m1",
        roomCode: "ISU-1234",
        characterName: "Frieren",
        characterOrigin: "Frieren",
        characterImageUrl: "javascript:alert(1)",
        rank: 1,
        points: 100,
        outcome: "won",
        playedAt: "2026-12-03T10:00:00.000Z",
      },
    ],
  });
  assert.equal(initial.length, 1);
  assert.equal(initial[0].characterImageUrl, undefined);

  let list = initial;
  for (let i = 2; i <= 12; i++) {
    list = prependRecentMatch(list, {
      id: `m${i}`,
      roomCode: "ISU-9999",
      characterName: `Char ${i}`,
      characterOrigin: "Series",
      rank: 1,
      points: 100,
      outcome: "won",
      playedAt: "2026-12-03T10:05:00.000Z",
    });
  }
  assert.equal(list.length, 10);
  assert.equal(list[0].id, "m12");
});

test("normalizeAllowedCharacterIds deduplicates and caps custom pack size", () => {
  const ids = normalizeAllowedCharacterIds([
    "ba-hoshino",
    " ba-hoshino ",
    "gi-furina",
    "",
    123,
  ]);
  assert.deepEqual(ids, ["ba-hoshino", "gi-furina"]);
});

test("pickTabooWords and findTabooViolation catch case-insensitive and affixed matches", () => {
  const words = pickTabooWords(3);
  assert.equal(words.length, 3);
  assert.equal(new Set(words).size, 3);

  assert.equal(
    findTabooViolation("Apakah dia berambut putih?", ["rambut", "senjata"]),
    "rambut"
  );
  assert.equal(
    findTabooViolation("Apakah dia pakai SENJATA api?", ["rambut", "senjata"]),
    "senjata"
  );
  assert.equal(
    findTabooViolation("Apakah karakterku dari Blue Archive?", ["rambut", "senjata"]),
    null
  );
});

test("atomic vote_message jsonb_set merge preserves concurrent votes and advances turn only when all others voted", async () => {
  // Simulate a Postgres row updated atomically per statement (mirrors jsonb_set on room_messages.votes)
  let rowVotes: Record<string, string> = {};
  const atomicUpdateVote = async (voterId: string, vote: string) => {
    await Promise.resolve();
    rowVotes = mergeAtomicVote(rowVotes, voterId, vote);
    return { ...rowVotes };
  };

  // Player B and Player C vote simultaneously on Player A's question in a 3-player room
  const [votesAfterB, votesAfterC] = await Promise.all([
    atomicUpdateVote("pB", "Ya"),
    atomicUpdateVote("pC", "Mendekati"),
  ]);

  assert.deepEqual(rowVotes, { pB: "Ya", pC: "Mendekati" });
  assert.equal(
    computeVoteTurnAdvance({
      rhythmMode: "turn-based",
      gameMode: "classic",
      totalPlayers: 3,
      messageSenderId: "pA",
      activeTurnPlayerId: "pA",
      votes: votesAfterB,
    }),
    false
  );
  assert.equal(
    computeVoteTurnAdvance({
      rhythmMode: "turn-based",
      gameMode: "classic",
      totalPlayers: 3,
      messageSenderId: "pA",
      activeTurnPlayerId: "pA",
      votes: votesAfterC,
    }),
    true
  );

  // Changing an existing vote overwrites only that voter's key
  rowVotes = await atomicUpdateVote("pB", "Tidak");
  assert.deepEqual(rowVotes, { pB: "Tidak", pC: "Mendekati" });

  // Reverse mode advances after 1 responder vote regardless of totalPlayers
  assert.equal(
    computeVoteTurnAdvance({
      rhythmMode: "turn-based",
      gameMode: "reverse",
      totalPlayers: 5,
      messageSenderId: "pA",
      activeTurnPlayerId: "pA",
      votes: { responder: "Ya" },
    }),
    true
  );
});
