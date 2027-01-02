export const MAX_BIO_BBCODE_LENGTH = 4000;
export const MIN_BB_SIZE = 50;
export const MAX_BB_SIZE = 200;
export const MAX_BB_DEPTH = 12;
export const MAX_IMAGEMAP_AREAS = 50;

export interface BBImageMapArea {
  x: number;
  y: number;
  width: number;
  height: number;
  href: string | null;
  internal?: boolean;
  title?: string;
}

export type BBListStyle =
  | "unordered"
  | "decimal"
  | "lower-alpha"
  | "upper-alpha"
  | "lower-roman"
  | "upper-roman";

export type BBNode =
  | { type: "text"; value: string }
  | { type: "bold"; children: BBNode[] }
  | { type: "italic"; children: BBNode[] }
  | { type: "underline"; children: BBNode[] }
  | { type: "strike"; children: BBNode[] }
  | { type: "color"; color: string; children: BBNode[] }
  | { type: "size"; size: number; children: BBNode[] }
  | { type: "inlineCode"; value: string }
  | { type: "code"; value: string }
  | { type: "badge"; children: BBNode[] }
  | { type: "heading"; children: BBNode[] }
  | { type: "centre"; children: BBNode[] }
  | { type: "notice"; children: BBNode[] }
  | { type: "quote"; author?: string; children: BBNode[] }
  | { type: "box"; title?: string; children: BBNode[] }
  | { type: "spoiler"; children: BBNode[] }
  | { type: "spoilerbox"; children: BBNode[] }
  | { type: "list"; style: BBListStyle; items: BBNode[][] }
  | { type: "url"; href: string; children: BBNode[] }
  | { type: "email"; address: string; children: BBNode[] }
  | { type: "profile"; slug: string; children: BBNode[] }
  | { type: "img"; src: string }
  | { type: "imagemap"; imageUrl: string; areas: BBImageMapArea[] }
  | { type: "youtube"; videoId: string }
  | { type: "audio"; src: string };

const SAFE_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const SAFE_PROFILE_SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/;
const SAFE_YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SAFE_INTERNAL_PROFILE_PATH_RE = /^\/u\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/;

// Full W3C CSS standard named colors (excluding "transparent" to prevent invisible-text abuse)
const SAFE_NAMED_COLORS = new Set([
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgreen",
  "darkgrey",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "green",
  "greenyellow",
  "grey",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgreen",
  "lightgrey",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen",
]);

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function sanitizeBBColor(raw: string): string | null {
  const value = stripWrappingQuotes(raw);
  if (SAFE_HEX_RE.test(value)) return value;
  const lower = value.toLowerCase();
  if (SAFE_NAMED_COLORS.has(lower)) return lower;
  return null;
}

/**
 * Validates osu!-style percentage font size (e.g. 50, 85, 100, 150, 200).
 */
export function sanitizeBBSize(raw: string): number | null {
  const value = stripWrappingQuotes(raw).replace(/%$/, "").trim();
  if (!/^\d{2,3}$/.test(value)) return null;
  const parsed = Number.parseInt(value, 10);
  if (parsed < MIN_BB_SIZE || parsed > MAX_BB_SIZE) return null;
  return parsed;
}

/**
 * Accepts only valid https:// URLs for external user banner, avatar, and BBCode media.
 * Rejects javascript:, data:, http:, and malformed URLs.
 */
export function sanitizeBannerUrl(raw: string): string | null {
  const value = stripWrappingQuotes(raw);
  if (!value || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Accepts valid https:// or http:// URLs for BBCode hyperlinks ([url] and [imagemap] hotspots).
 */
export function sanitizeBBLinkUrl(raw: string): string | null {
  const value = stripWrappingQuotes(raw);
  if (!value || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeBBEmail(raw: string): string | null {
  const value = stripWrappingQuotes(raw);
  if (!value || value.length > 254) return null;
  return SAFE_EMAIL_RE.test(value) ? value : null;
}

export function sanitizeBBProfileSlug(raw: string): string | null {
  const value = stripWrappingQuotes(raw).replace(/^@/, "").trim();
  if (!SAFE_PROFILE_SLUG_RE.test(value)) return null;
  return value.toLowerCase();
}

/**
 * Accepts either a bare 11-character YouTube video ID (osu! standard) or a standard https YouTube URL.
 */
export function sanitizeYouTubeId(raw: string): string | null {
  const value = stripWrappingQuotes(raw);
  if (!value) return null;
  if (SAFE_YOUTUBE_ID_RE.test(value)) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    let candidate = "";
    if (host === "youtu.be") {
      candidate = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com"
    ) {
      if (parsed.pathname === "/watch") {
        candidate = parsed.searchParams.get("v") ?? "";
      } else {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (
          parts.length >= 2 &&
          (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live")
        ) {
          candidate = parts[1];
        }
      }
    }
    return SAFE_YOUTUBE_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

const IMAGEMAP_LINE_RE =
  /^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)(?:\s+(\S+)(?:\s+([\s\S]+))?)?$/;

/**
 * Parses osu!-style [imagemap] body:
 * Line 1: https:// image URL
 * Line 2+: X Y WIDTH HEIGHT [URL_OR_HASH] [OPTIONAL TITLE]
 */
export function parseImageMapContent(
  raw: string
): { imageUrl: string; areas: BBImageMapArea[] } | null {
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;
  const imageUrl = sanitizeBannerUrl(lines[0]);
  if (!imageUrl) return null;

  const areas: BBImageMapArea[] = [];
  for (let i = 1; i < lines.length && areas.length < MAX_IMAGEMAP_AREAS; i++) {
    const match = IMAGEMAP_LINE_RE.exec(lines[i]);
    if (!match) continue;
    const x = Number.parseFloat(match[1]);
    const y = Number.parseFloat(match[2]);
    const rawW = Number.parseFloat(match[3]);
    const rawH = Number.parseFloat(match[4]);
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(rawW) ||
      !Number.isFinite(rawH)
    ) {
      continue;
    }
    if (x < 0 || x >= 100 || y < 0 || y >= 100 || rawW <= 0 || rawH <= 0) {
      continue;
    }
    const width = Math.min(rawW, 100 - x);
    const height = Math.min(rawH, 100 - y);

    const rawLink = match[5]?.trim();
    const rawTitle = match[6]?.trim();
    let href: string | null = null;
    let internal = false;

    if (rawLink && rawLink !== "#") {
      if (SAFE_INTERNAL_PROFILE_PATH_RE.test(rawLink)) {
        href = rawLink.toLowerCase();
        internal = true;
      } else {
        const safeUrl = sanitizeBBLinkUrl(rawLink);
        if (safeUrl) {
          href = safeUrl;
        }
      }
    }

    areas.push({
      x,
      y,
      width,
      height,
      href,
      ...(internal ? { internal: true } : {}),
      ...(rawTitle ? { title: rawTitle.slice(0, 160) } : {}),
    });
  }

  return { imageUrl, areas };
}

function resolveListStyle(arg?: string): BBListStyle {
  if (arg === undefined) return "unordered";
  const cleaned = stripWrappingQuotes(arg);
  if (cleaned === "a") return "lower-alpha";
  if (cleaned === "A") return "upper-alpha";
  if (cleaned === "i") return "lower-roman";
  if (cleaned === "I") return "upper-roman";
  return "decimal";
}

function extractPlainText(nodes: BBNode[]): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += node.value;
    } else if (node.type === "inlineCode" || node.type === "code") {
      out += node.value;
    } else if ("children" in node && Array.isArray(node.children)) {
      out += extractPlainText(node.children);
    }
  }
  return out;
}

const RAW_TAGS = new Set(["code", "c", "img", "imagemap", "youtube", "audio"]);

const NO_ARG_TAGS = new Set([
  "b",
  "i",
  "u",
  "s",
  "strike",
  "del",
  "badge",
  "heading",
  "centre",
  "center",
  "notice",
  "spoiler",
  "spoilerbox",
]);

const REQUIRED_ARG_TAGS = new Set(["color", "colour", "size"]);

const OPTIONAL_ARG_TAGS = new Set([
  "quote",
  "box",
  "list",
  "url",
  "email",
  "profile",
]);

const BLOCK_NODE_TYPES = new Set<BBNode["type"]>([
  "code",
  "heading",
  "centre",
  "notice",
  "quote",
  "box",
  "spoilerbox",
  "list",
  "imagemap",
  "youtube",
  "audio",
]);

interface OpenFrame {
  tag: string;
  rawOpen: string;
  arg?: string;
  children: BBNode[];
  listItems: BBNode[][];
  currentListItem: BBNode[] | null;
}

function pushNodeToFrame(frame: OpenFrame, node: BBNode) {
  const target =
    frame.tag === "list" && frame.currentListItem !== null
      ? frame.currentListItem
      : frame.children;

  if (
    node.type === "text" &&
    target.length > 0 &&
    target[target.length - 1].type === "text"
  ) {
    (target[target.length - 1] as { type: "text"; value: string }).value +=
      node.value;
    return;
  }
  target.push(node);
}

function pushNodesToFrame(frame: OpenFrame, nodes: BBNode[]) {
  for (const node of nodes) {
    pushNodeToFrame(frame, node);
  }
}

function trimEdgeNewlines(nodes: BBNode[]): BBNode[] {
  if (nodes.length === 0) return nodes;
  const copy = nodes.slice();

  const first = copy[0];
  if (first.type === "text") {
    const trimmed = first.value.replace(/^\n/, "");
    if (trimmed.length === 0) copy.shift();
    else copy[0] = { type: "text", value: trimmed };
  }

  if (copy.length > 0) {
    const last = copy[copy.length - 1];
    if (last.type === "text") {
      const trimmed = last.value.replace(/\n$/, "");
      if (trimmed.length === 0) copy.pop();
      else copy[copy.length - 1] = { type: "text", value: trimmed };
    }
  }

  return copy;
}

function cleanBlockSpacing(nodes: BBNode[]): BBNode[] {
  const out: BBNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (
      node.type === "text" &&
      out.length > 0 &&
      BLOCK_NODE_TYPES.has(out[out.length - 1].type)
    ) {
      const stripped = node.value.replace(/^\n/, "");
      if (stripped.length > 0) {
        out.push({ type: "text", value: stripped });
      }
      continue;
    }
    out.push(node);
  }
  return out;
}

function finalizeFrame(frame: OpenFrame): BBNode[] {
  const children = cleanBlockSpacing(frame.children);

  switch (frame.tag) {
    case "b":
      return [{ type: "bold", children }];
    case "i":
      return [{ type: "italic", children }];
    case "u":
      return [{ type: "underline", children }];
    case "s":
    case "strike":
    case "del":
      return [{ type: "strike", children }];
    case "badge":
      return [{ type: "badge", children }];
    case "color":
    case "colour": {
      const safeColor =
        frame.arg !== undefined ? sanitizeBBColor(frame.arg) : null;
      return safeColor ? [{ type: "color", color: safeColor, children }] : children;
    }
    case "size": {
      const safeSize =
        frame.arg !== undefined ? sanitizeBBSize(frame.arg) : null;
      return safeSize !== null
        ? [{ type: "size", size: safeSize, children }]
        : children;
    }
    case "heading":
      return [{ type: "heading", children: trimEdgeNewlines(children) }];
    case "centre":
    case "center":
      return [{ type: "centre", children: trimEdgeNewlines(children) }];
    case "notice":
      return [{ type: "notice", children: trimEdgeNewlines(children) }];
    case "quote": {
      const author =
        frame.arg !== undefined
          ? stripWrappingQuotes(frame.arg).slice(0, 80)
          : "";
      return [
        {
          type: "quote",
          ...(author ? { author } : {}),
          children: trimEdgeNewlines(children),
        },
      ];
    }
    case "box": {
      const title =
        frame.arg !== undefined
          ? stripWrappingQuotes(frame.arg).slice(0, 120)
          : "";
      return [
        {
          type: "box",
          ...(title ? { title } : {}),
          children: trimEdgeNewlines(children),
        },
      ];
    }
    case "spoiler":
      return [{ type: "spoiler", children }];
    case "spoilerbox":
      return [{ type: "spoilerbox", children: trimEdgeNewlines(children) }];
    case "list": {
      const items: BBNode[][] = [...frame.listItems];
      if (frame.currentListItem !== null) {
        items.push(frame.currentListItem);
      }
      const cleanedItems = items
        .map((item) => trimEdgeNewlines(cleanBlockSpacing(item)))
        .filter((item) => item.length > 0);

      if (cleanedItems.length === 0) {
        const fallback = trimEdgeNewlines(children);
        if (fallback.length > 0) {
          cleanedItems.push(fallback);
        }
      }
      if (cleanedItems.length === 0) return [];
      return [
        {
          type: "list",
          style: resolveListStyle(frame.arg),
          items: cleanedItems,
        },
      ];
    }
    case "url": {
      if (frame.arg !== undefined) {
        const safeUrl = sanitizeBBLinkUrl(frame.arg);
        if (!safeUrl) return children;
        const labelNodes =
          children.length > 0 ? children : [{ type: "text" as const, value: safeUrl }];
        return [{ type: "url", href: safeUrl, children: labelNodes }];
      }
      const rawUrl = extractPlainText(children).trim();
      const safeUrl = sanitizeBBLinkUrl(rawUrl);
      if (!safeUrl) return children;
      return [
        {
          type: "url",
          href: safeUrl,
          children: [{ type: "text", value: rawUrl }],
        },
      ];
    }
    case "email": {
      if (frame.arg !== undefined) {
        const safeEmail = sanitizeBBEmail(frame.arg);
        if (!safeEmail) return children;
        const labelNodes =
          children.length > 0
            ? children
            : [{ type: "text" as const, value: safeEmail }];
        return [{ type: "email", address: safeEmail, children: labelNodes }];
      }
      const rawEmail = extractPlainText(children).trim();
      const safeEmail = sanitizeBBEmail(rawEmail);
      if (!safeEmail) return children;
      return [
        {
          type: "email",
          address: safeEmail,
          children: [{ type: "text", value: safeEmail }],
        },
      ];
    }
    case "profile": {
      if (frame.arg !== undefined) {
        const slug = sanitizeBBProfileSlug(frame.arg);
        if (!slug) return children;
        const labelNodes =
          children.length > 0 ? children : [{ type: "text" as const, value: slug }];
        return [{ type: "profile", slug, children: labelNodes }];
      }
      const rawSlug = extractPlainText(children).trim();
      const slug = sanitizeBBProfileSlug(rawSlug);
      if (!slug) return children;
      return [
        {
          type: "profile",
          slug,
          children: [{ type: "text", value: rawSlug }],
        },
      ];
    }
    default:
      return [{ type: "text", value: frame.rawOpen }, ...children];
  }
}

function finalizeRawTag(tag: string, inner: string, rawFull: string): BBNode {
  switch (tag) {
    case "c":
      return { type: "inlineCode", value: inner };
    case "code":
      return {
        type: "code",
        value: inner.replace(/^\n/, "").replace(/\n$/, ""),
      };
    case "img": {
      const safeSrc = sanitizeBannerUrl(inner);
      return safeSrc
        ? { type: "img", src: safeSrc }
        : { type: "text", value: rawFull };
    }
    case "imagemap": {
      const parsed = parseImageMapContent(inner);
      return parsed
        ? {
            type: "imagemap",
            imageUrl: parsed.imageUrl,
            areas: parsed.areas,
          }
        : { type: "text", value: rawFull };
    }
    case "youtube": {
      const videoId = sanitizeYouTubeId(inner);
      return videoId
        ? { type: "youtube", videoId }
        : { type: "text", value: rawFull };
    }
    case "audio": {
      const safeSrc = sanitizeBannerUrl(inner);
      return safeSrc
        ? { type: "audio", src: safeSrc }
        : { type: "text", value: rawFull };
    }
    default:
      return { type: "text", value: rawFull };
  }
}

function flattenUnclosedFrame(frame: OpenFrame): BBNode[] {
  const out: BBNode[] = [{ type: "text", value: frame.rawOpen }];
  out.push(...frame.children);
  for (const item of frame.listItems) {
    out.push({ type: "text", value: "[*]" }, ...item);
  }
  if (frame.currentListItem !== null) {
    out.push({ type: "text", value: "[*]" }, ...frame.currentListItem);
  }
  return out;
}

const CLOSE_TAG_RE = /^\[\/([a-zA-Z]+|\*)\]/;
const OPEN_TAG_RE = /^\[([a-zA-Z]+)(?:=([^\]]*))?\]/;

/**
 * Parses an osu!-compatible safe subset of BBCode into a structured AST without
 * ever emitting raw HTML. Handles nested identical tags, verbatim code/media blocks,
 * interactive imagemaps, lists, and gracefully preserves unmatched tags as plain text.
 */
export function parseSafeBBCode(input: string): BBNode[] {
  if (!input) return [];

  const text = input.replace(/\r\n?/g, "\n");
  const lowerText = text.toLowerCase();
  const root: OpenFrame = {
    tag: "__root__",
    rawOpen: "",
    children: [],
    listItems: [],
    currentListItem: null,
  };
  const stack: OpenFrame[] = [root];

  let pos = 0;
  while (pos < text.length) {
    const nextBracket = text.indexOf("[", pos);
    if (nextBracket === -1) {
      pushNodeToFrame(stack[stack.length - 1], {
        type: "text",
        value: text.slice(pos),
      });
      break;
    }

    if (nextBracket > pos) {
      pushNodeToFrame(stack[stack.length - 1], {
        type: "text",
        value: text.slice(pos, nextBracket),
      });
      pos = nextBracket;
    }

    const slice = text.slice(pos);

    // 1. List item marker [*]
    if (slice.startsWith("[*]")) {
      const top = stack[stack.length - 1];
      if (top.tag === "list") {
        if (top.currentListItem !== null) {
          top.listItems.push(top.currentListItem);
        }
        top.currentListItem = [];
      } else {
        pushNodeToFrame(top, { type: "text", value: "[*]" });
      }
      pos += 3;
      continue;
    }

    // 2. Closing tag [/tag] or [/*]
    const closeMatch = CLOSE_TAG_RE.exec(slice);
    if (closeMatch) {
      const rawClose = closeMatch[0];
      const closeName = closeMatch[1].toLowerCase();

      if (closeName === "*") {
        const top = stack[stack.length - 1];
        if (top.tag === "list" && top.currentListItem !== null) {
          top.listItems.push(top.currentListItem);
          top.currentListItem = null;
        } else {
          pushNodeToFrame(top, { type: "text", value: rawClose });
        }
        pos += rawClose.length;
        continue;
      }

      let matchIndex = -1;
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === closeName) {
          matchIndex = i;
          break;
        }
      }

      if (matchIndex === -1) {
        pushNodeToFrame(stack[stack.length - 1], {
          type: "text",
          value: rawClose,
        });
        pos += rawClose.length;
        continue;
      }

      // Unwind any unclosed inner frames as literal text so no content is lost
      while (stack.length - 1 > matchIndex) {
        const unclosed = stack.pop()!;
        pushNodesToFrame(stack[stack.length - 1], flattenUnclosedFrame(unclosed));
      }

      const matched = stack.pop()!;
      pushNodesToFrame(stack[stack.length - 1], finalizeFrame(matched));
      pos += rawClose.length;
      continue;
    }

    // 3. Opening tag [tag] or [tag=arg]
    const openMatch = OPEN_TAG_RE.exec(slice);
    if (openMatch) {
      const rawOpen = openMatch[0];
      const tagName = openMatch[1].toLowerCase();
      const rawArg = openMatch[2];
      const hasArg = rawArg !== undefined;

      // Raw / verbatim tags consume literally up to their own closing tag
      if (RAW_TAGS.has(tagName) && !hasArg) {
        const closeToken = `[/${tagName}]`;
        const closePos = lowerText.indexOf(closeToken, pos + rawOpen.length);
        if (closePos !== -1) {
          const inner = text.slice(pos + rawOpen.length, closePos);
          const rawFull = text.slice(pos, closePos + closeToken.length);
          pushNodeToFrame(
            stack[stack.length - 1],
            finalizeRawTag(tagName, inner, rawFull)
          );
          pos = closePos + closeToken.length;
          continue;
        }
        pushNodeToFrame(stack[stack.length - 1], {
          type: "text",
          value: rawOpen,
        });
        pos += rawOpen.length;
        continue;
      }

      const validOpen =
        (NO_ARG_TAGS.has(tagName) && !hasArg) ||
        (REQUIRED_ARG_TAGS.has(tagName) && hasArg) ||
        OPTIONAL_ARG_TAGS.has(tagName);

      if (validOpen && stack.length - 1 < MAX_BB_DEPTH) {
        stack.push({
          tag: tagName,
          rawOpen,
          arg: rawArg,
          children: [],
          listItems: [],
          currentListItem: null,
        });
        pos += rawOpen.length;
        continue;
      }

      pushNodeToFrame(stack[stack.length - 1], {
        type: "text",
        value: rawOpen,
      });
      pos += rawOpen.length;
      continue;
    }

    // Bare "[" that does not begin a tag
    pushNodeToFrame(stack[stack.length - 1], { type: "text", value: "[" });
    pos += 1;
  }

  // Unwind any unclosed tags left at EOF as literal text
  while (stack.length > 1) {
    const unclosed = stack.pop()!;
    pushNodesToFrame(stack[stack.length - 1], flattenUnclosedFrame(unclosed));
  }

  return cleanBlockSpacing(root.children);
}
