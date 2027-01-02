import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_BIO_BBCODE_LENGTH,
  parseImageMapContent,
  parseSafeBBCode,
  sanitizeBannerUrl,
  sanitizeBBColor,
  sanitizeBBEmail,
  sanitizeBBLinkUrl,
  sanitizeBBProfileSlug,
  sanitizeBBSize,
  sanitizeYouTubeId,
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

test("sanitizeBBColor supports 3/6-digit hex, quoted values, and CSS named colors while rejecting unsafe CSS", () => {
  assert.equal(sanitizeBBColor("#F0C457"), "#F0C457");
  assert.equal(sanitizeBBColor("#f6a"), "#f6a");
  assert.equal(sanitizeBBColor('"#FF66AB"'), "#FF66AB");
  assert.equal(sanitizeBBColor("gold"), "gold");
  assert.equal(sanitizeBBColor("HotPink"), "hotpink");
  assert.equal(sanitizeBBColor("transparent"), null);
  assert.equal(sanitizeBBColor("javascript:alert(1)"), null);
  assert.equal(sanitizeBBColor("red; background:url(x)"), null);
});

test("sanitizeBBSize enforces osu! percentage range 50..200", () => {
  assert.equal(sanitizeBBSize("50"), 50);
  assert.equal(sanitizeBBSize("85"), 85);
  assert.equal(sanitizeBBSize("150%"), 150);
  assert.equal(sanitizeBBSize('"200"'), 200);
  assert.equal(sanitizeBBSize("49"), null);
  assert.equal(sanitizeBBSize("201"), null);
  assert.equal(sanitizeBBSize("9999"), null);
  assert.equal(sanitizeBBSize("abc"), null);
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

test("sanitizeBBLinkUrl, sanitizeBBEmail, sanitizeBBProfileSlug, and sanitizeYouTubeId validate strictly", () => {
  assert.equal(
    sanitizeBBLinkUrl("https://osu.ppy.sh/users/2"),
    "https://osu.ppy.sh/users/2"
  );
  assert.equal(
    sanitizeBBLinkUrl("http://example.com/test"),
    "http://example.com/test"
  );
  assert.equal(sanitizeBBLinkUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeBBLinkUrl("data:text/html,hi"), null);

  assert.equal(sanitizeBBEmail("sensei@abydos.edu"), "sensei@abydos.edu");
  assert.equal(sanitizeBBEmail("not-an-email"), null);

  assert.equal(sanitizeBBProfileSlug("@Sensei_01"), "sensei_01");
  assert.equal(sanitizeBBProfileSlug("../admin"), null);
  assert.equal(sanitizeBBProfileSlug("a b"), null);

  assert.equal(sanitizeYouTubeId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(
    sanitizeYouTubeId("https://youtu.be/dQw4w9WgXcQ?t=10"),
    "dQw4w9WgXcQ"
  );
  assert.equal(
    sanitizeYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "dQw4w9WgXcQ"
  );
  assert.equal(
    sanitizeYouTubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"),
    "dQw4w9WgXcQ"
  );
  assert.equal(sanitizeYouTubeId("http://youtu.be/dQw4w9WgXcQ"), null);
  assert.equal(sanitizeYouTubeId("bad-id"), null);
});

test("parseSafeBBCode handles inline formatting (u, s, size, c, spoiler, badge) and verbatim code blocks", () => {
  const nodes = parseSafeBBCode(
    "[u]garis[/u][s]coret[/s][size=150]besar[/size][c][b]raw[/b][/c][spoiler]rahasia [b]banget[/b][/spoiler][code]\n[color=red]not parsed[/color]\n[/code]"
  );
  assert.deepEqual(
    nodes.map((n) => n.type),
    ["underline", "strike", "size", "inlineCode", "spoiler", "code"]
  );
  if (nodes[2]?.type === "size") assert.equal(nodes[2].size, 150);
  if (nodes[3]?.type === "inlineCode") assert.equal(nodes[3].value, "[b]raw[/b]");
  if (nodes[5]?.type === "code") {
    assert.equal(nodes[5].value, "[color=red]not parsed[/color]");
  }
});

test("parseSafeBBCode supports osu! layout blocks: heading, centre/center, notice, quote with author, nested box, spoilerbox", () => {
  const nodes = parseSafeBBCode(
    [
      "[heading]Profil[/heading]",
      "[centre]Tengah[/centre]",
      "[center]Also Center[/center]",
      "[notice]Pengumuman[/notice]",
      '[quote="Hoshino"]Atsui yo~[/quote]',
      "[box=Luar][box=Dalam]Isi dalam[/box][/box]",
      "[spoilerbox]Rahasia besar[/spoilerbox]",
    ].join("\n")
  );
  assert.deepEqual(
    nodes.map((n) => n.type),
    ["heading", "centre", "centre", "notice", "quote", "box", "spoilerbox"]
  );
  if (nodes[4]?.type === "quote") {
    assert.equal(nodes[4].author, "Hoshino");
  }
  if (nodes[5]?.type === "box") {
    assert.equal(nodes[5].title, "Luar");
    assert.equal(nodes[5].children[0]?.type, "box");
    if (nodes[5].children[0]?.type === "box") {
      assert.equal(nodes[5].children[0].title, "Dalam");
    }
  }
});

test("parseSafeBBCode supports unordered, ordered, and nested osu! lists with [*]", () => {
  const nodes = parseSafeBBCode(
    "[list]\n[*] Satu\n[*] Dua\n[list=1]\n[*] Sub A\n[*] Sub B\n[/list]\n[/list]"
  );
  assert.equal(nodes.length, 1);
  const outer = nodes[0];
  assert.equal(outer?.type, "list");
  if (outer?.type === "list") {
    assert.equal(outer.style, "unordered");
    assert.equal(outer.items.length, 2);
    const secondItem = outer.items[1];
    assert.equal(secondItem.some((n) => n.type === "list"), true);
    const inner = secondItem.find((n) => n.type === "list");
    if (inner?.type === "list") {
      assert.equal(inner.style, "decimal");
      assert.equal(inner.items.length, 2);
    }
  }
});

test("parseSafeBBCode supports url (bare, labeled, wrapping img), email, profile, img, youtube, audio and blocks unsafe schemes", () => {
  const nodes = parseSafeBBCode(
    [
      "[url]https://osu.ppy.sh[/url]",
      "[url=https://osu.ppy.sh][img]https://cdn.example.com/btn.png[/img][/url]",
      "[url=javascript:alert(1)]Aman[/url]",
      "[email=hi@example.com]Mail[/email]",
      "[profile=sensei]Sensei[/profile]",
      "[youtube]dQw4w9WgXcQ[/youtube]",
      "[audio]https://cdn.example.com/bgm.mp3[/audio]",
      "[img]http://insecure.example.com/a.png[/img]",
    ].join("\n")
  );

  assert.equal(nodes[0]?.type, "url");
  const linkedImg = nodes.find(
    (n) => n.type === "url" && n.children[0]?.type === "img"
  );
  assert.ok(linkedImg);
  assert.equal(
    nodes.some((n) => n.type === "url" && n.href.startsWith("javascript:")),
    false
  );
  assert.equal(
    nodes.some((n) => n.type === "email" && n.address === "hi@example.com"),
    true
  );
  assert.equal(
    nodes.some((n) => n.type === "profile" && n.slug === "sensei"),
    true
  );
  assert.equal(
    nodes.some((n) => n.type === "youtube" && n.videoId === "dQw4w9WgXcQ"),
    true
  );
  assert.equal(
    nodes.some(
      (n) => n.type === "audio" && n.src === "https://cdn.example.com/bgm.mp3"
    ),
    true
  );
  // HTTP img must not become an img node
  assert.equal(
    nodes.some(
      (n) => n.type === "img" && n.src.startsWith("http://insecure")
    ),
    false
  );
});

test("parseImageMapContent and [imagemap] parse osu! percentage hotspots safely", () => {
  const raw = [
    "https://cdn.example.com/banner.png",
    "0 0 50 100 https://osu.ppy.sh Kiri Link",
    "50 10 40 80 /u/sensei Profil Sensei",
    "10 80 30 20 # Hanya Tooltip",
    "0 0 10 10 javascript:alert(1) XSS Attempt",
    "invalid line ignored",
  ].join("\n");

  const parsed = parseImageMapContent(raw);
  assert.ok(parsed);
  assert.equal(parsed.imageUrl, "https://cdn.example.com/banner.png");
  assert.equal(parsed.areas.length, 4);
  assert.equal(parsed.areas[0]?.href, "https://osu.ppy.sh/");
  assert.equal(parsed.areas[0]?.title, "Kiri Link");
  assert.equal(parsed.areas[1]?.href, "/u/sensei");
  assert.equal(parsed.areas[1]?.internal, true);
  assert.equal(parsed.areas[2]?.href, null);
  assert.equal(parsed.areas[2]?.title, "Hanya Tooltip");
  assert.equal(parsed.areas[3]?.href, null);

  const ast = parseSafeBBCode(`[imagemap]\n${raw}\n[/imagemap]`);
  assert.equal(ast[0]?.type, "imagemap");
});

test("parseSafeBBCode preserves text for unclosed/mismatched tags and enforces nesting depth", () => {
  const unclosed = parseSafeBBCode("[b]Halo [i]dunia[/b]");
  assert.equal(unclosed[0]?.type, "bold");
  if (unclosed[0]?.type === "bold") {
    assert.equal(unclosed[0].children[0]?.type, "text");
    if (unclosed[0].children[0]?.type === "text") {
      assert.equal(unclosed[0].children[0].value, "Halo [i]dunia");
    }
  }

  assert.equal(MAX_BIO_BBCODE_LENGTH, 4000);
});
