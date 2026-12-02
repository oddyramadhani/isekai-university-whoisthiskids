import assert from "node:assert/strict";
import test from "node:test";
import {
  parseSafeBBCode,
  sanitizeBannerUrl,
  sanitizeBBColor,
} from "./safe-bbcode-parser.ts";

test("parseSafeBBCode parses valid tags and keeps raw HTML as plain text", () => {
  const nodes = parseSafeBBCode(
    "Halo [b]Sensei[/b] [color=#F0C457]Abydos[/color] <script>alert(1)</script>"
  );
  assert.equal(nodes[0]?.type, "text");
  assert.equal(nodes[1]?.type, "bold");
  assert.equal(nodes[3]?.type, "color");
  const tail = nodes[nodes.length - 1];
  assert.equal(tail?.type, "text");
  if (tail?.type === "text") {
    assert.match(tail.value, /<script>alert\(1\)<\/script>/);
  }
});

test("sanitizeBBColor rejects invalid or unsafe CSS values", () => {
  assert.equal(sanitizeBBColor("#F0C457"), "#F0C457");
  assert.equal(sanitizeBBColor("gold"), "gold");
  assert.equal(sanitizeBBColor("javascript:alert(1)"), null);
  assert.equal(sanitizeBBColor("red; background:url(x)"), null);
});

test("sanitizeBannerUrl allows only https URLs", () => {
  assert.equal(
    sanitizeBannerUrl("https://cdn.example.com/banner.webp"),
    "https://cdn.example.com/banner.webp"
  );
  assert.equal(sanitizeBannerUrl("http://example.com/banner.jpg"), null);
  assert.equal(sanitizeBannerUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeBannerUrl("data:image/svg+xml,<svg/>"), null);
  assert.equal(sanitizeBannerUrl("   "), null);
});
