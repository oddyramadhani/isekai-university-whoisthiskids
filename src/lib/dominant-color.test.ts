import test from "node:test";
import assert from "node:assert/strict";
import {
  computePolygonCoords,
  ensureReadableDarkAccentHex,
  hexToRgba,
  resolveProfileFallbackColor,
} from "./dominant-color.ts";
import { awardLobbyWinners } from "./room-helpers.ts";

test("computePolygonCoords matches requested N-S -> Triangle -> N/W/E/S -> Octagon geometry without hub overlap", () => {
  // 2 players: North and South
  const p2 = computePolygonCoords(2);
  assert.equal(p2.length, 2);
  assert.equal(p2[0].dx, 0);
  assert.ok(p2[0].dy < -250);
  assert.equal(p2[1].dx, 0);
  assert.ok(p2[1].dy > 250);

  // 3 players: Upright Triangle (North, South-East, South-West)
  const p3 = computePolygonCoords(3);
  assert.equal(p3.length, 3);
  assert.equal(p3[0].dx, 0);
  assert.ok(p3[0].dy < -250);
  assert.ok(p3[1].dx > 250 && p3[1].dy > 150);
  assert.equal(p3[2].dx, -p3[1].dx);
  assert.equal(p3[2].dy, p3[1].dy);

  // 4 players: North, East, South, West
  const p4 = computePolygonCoords(4);
  assert.deepEqual(p4[0], { dx: 0, dy: -276 });
  assert.deepEqual(p4[1], { dx: 398, dy: 0 });
  assert.deepEqual(p4[2], { dx: 0, dy: 276 });
  assert.deepEqual(p4[3], { dx: -398, dy: 0 });

  // 5..8 players: check zero overlap between 144x208px cards and 456x228px central hub
  const hw = 228;
  const hh = 114;
  const cw = 72;
  const ch = 104;
  for (const count of [5, 6, 7, 8]) {
    const pts = computePolygonCoords(count);
    assert.equal(pts.length, count);
    for (const pt of pts) {
      const clearX = Math.abs(pt.dx) >= hw + cw;
      const clearY = Math.abs(pt.dy) >= hh + ch;
      assert.ok(
        clearX || clearY,
        `Count ${count} vertex (${pt.dx}, ${pt.dy}) overlaps central hub`
      );
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const sepX = Math.abs(pts[i].dx - pts[j].dx) >= cw * 2;
        const sepY = Math.abs(pts[i].dy - pts[j].dy) >= ch * 2;
        assert.ok(
          sepX || sepY,
          `Count ${count} cards ${i} and ${j} overlap`
        );
      }
    }
  }
});

test("color helpers keep dark-theme readability and resolve profile fallbacks", () => {
  const lifted = ensureReadableDarkAccentHex(10, 20, 60);
  assert.match(lifted, /^#[0-9A-F]{6}$/);
  assert.notEqual(lifted, "#0A143C");

  assert.equal(hexToRgba("#CFA861", 0.5), "rgba(207,168,97,0.5)");
  assert.equal(
    resolveProfileFallbackColor({
      accentColor: "#41DFB3",
      bannerId: "amber-archive",
    }),
    "#CFA861"
  );
  assert.equal(
    resolveProfileFallbackColor({
      accentColor: "#41DFB3",
      sigilId: "wara",
    }),
    "#D96B78"
  );
});

test("awardLobbyWinners increments per-lobby wins uniquely per round", () => {
  const afterRound1 = awardLobbyWinners(undefined, ["p1", "p1"]);
  assert.deepEqual(afterRound1, { p1: 1 });
  const afterRound2 = awardLobbyWinners(afterRound1, ["p2", "p1"]);
  assert.deepEqual(afterRound2, { p1: 2, p2: 1 });
});
