import assert from "node:assert/strict";
import test from "node:test";
import {
  extractGrantedTitleColor,
  extractUserProfileBadges,
  getGrantedTitleStyle,
  grantProfileBadgeToConfig,
  revokeProfileBadgeFromConfig,
  sanitizeGrantedTitleColor,
  sanitizeProfileBadge,
  sanitizeProfileBadgeImageUrl,
  sanitizeProfileBadgeLinkUrl,
  sanitizeTournamentChampionBadge,
} from "./profile-badges.ts";

test("sanitizeGrantedTitleColor validates strict 6-digit hex and normalizes uppercase", () => {
  assert.equal(sanitizeGrantedTitleColor("#8eb0ec"), "#8EB0EC");
  assert.equal(sanitizeGrantedTitleColor(" #cfa861 "), "#CFA861");
  assert.equal(sanitizeGrantedTitleColor("#fff"), null);
  assert.equal(sanitizeGrantedTitleColor("red"), null);
  assert.equal(sanitizeGrantedTitleColor("javascript:alert(1)"), null);
});

test("sanitizeProfileBadgeImageUrl allows https URLs and built-in /badges/*.svg assets", () => {
  assert.equal(
    sanitizeProfileBadgeImageUrl("https://assets.ppy.sh/badges/badge.png"),
    "https://assets.ppy.sh/badges/badge.png"
  );
  assert.equal(
    sanitizeProfileBadgeImageUrl("/badges/grand-champion.svg"),
    "/badges/grand-champion.svg"
  );
  assert.equal(sanitizeProfileBadgeImageUrl("http://example.com/b.png"), null);
  assert.equal(sanitizeProfileBadgeImageUrl("/badges/../secret.svg"), null);
  assert.equal(sanitizeProfileBadgeImageUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeProfileBadgeImageUrl("data:image/svg+xml,<svg/>"), null);
});

test("sanitizeProfileBadgeLinkUrl allows safe internal routes and http/https URLs", () => {
  assert.equal(sanitizeProfileBadgeLinkUrl("/tournaments"), "/tournaments");
  assert.equal(sanitizeProfileBadgeLinkUrl("/u/sensei"), "/u/sensei");
  assert.equal(
    sanitizeProfileBadgeLinkUrl("https://osu.ppy.sh/wiki/Badges"),
    "https://osu.ppy.sh/wiki/Badges"
  );
  assert.equal(sanitizeProfileBadgeLinkUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeProfileBadgeLinkUrl("//evil.com/phish"), null);
});

test("grantProfileBadgeToConfig and revokeProfileBadgeFromConfig manage _profileBadges idempotently", () => {
  let cfg: Record<string, unknown> = {
    _collectionIds: ["c1"],
    _grantedTitleColor: "#41DFB3",
  };

  cfg =
    grantProfileBadgeToConfig(cfg, {
      imageUrl: "/badges/grand-champion.svg",
      description: "Juara 1 · Isekai Open",
      url: "/tournaments",
      tournamentId: "trn_001",
    }) ?? cfg;

  assert.equal(extractGrantedTitleColor(cfg), "#41DFB3");
  assert.equal(extractUserProfileBadges(cfg).length, 1);
  assert.deepEqual(cfg._collectionIds, ["c1"]);

  // Re-granting the same tournamentId replaces rather than duplicates
  cfg =
    grantProfileBadgeToConfig(cfg, {
      imageUrl: "/badges/isekai-masters.svg",
      description: "Juara 1 · Isekai Open (Updated)",
      url: "/tournaments",
      tournamentId: "trn_001",
    }) ?? cfg;

  const afterDup = extractUserProfileBadges(cfg);
  assert.equal(afterDup.length, 1);
  assert.equal(afterDup[0]?.imageUrl, "/badges/isekai-masters.svg");

  // Granting a manual badge preserves the tournament badge
  cfg =
    grantProfileBadgeToConfig(cfg, {
      id: "bdg_manual",
      imageUrl: "https://cdn.example.com/custom-badge.png",
      description: "Kontributor Akademi",
    }) ?? cfg;
  assert.equal(extractUserProfileBadges(cfg).length, 2);

  cfg = revokeProfileBadgeFromConfig(cfg, "bdg_manual");
  assert.equal(extractUserProfileBadges(cfg).length, 1);
});

test("sanitizeTournamentChampionBadge and getGrantedTitleStyle behave safely", () => {
  const clean = sanitizeTournamentChampionBadge(
    {
      imageUrl: "/badges/winter-crown.svg",
      description: "   ",
      url: "/tournaments",
    },
    "Juara 1 · Winter Cup"
  );
  assert.deepEqual(clean, {
    imageUrl: "/badges/winter-crown.svg",
    description: "Juara 1 · Winter Cup",
    url: "/tournaments",
  });

  assert.equal(sanitizeProfileBadge({ imageUrl: "/badges/winter-crown.svg", description: "" }), null);

  assert.deepEqual(getGrantedTitleStyle("#41dfb3"), {
    color: "#41DFB3",
    borderColor: "#41DFB380",
    backgroundColor: "#41DFB31F",
  });
  assert.equal(getGrantedTitleStyle("invalid"), undefined);
});
