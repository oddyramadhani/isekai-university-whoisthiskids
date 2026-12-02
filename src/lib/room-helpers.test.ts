import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCircularAssignments,
  sanitizeProfileConfigPayload,
} from "./room-helpers.ts";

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
