export type BBNode =
  | { type: "text"; value: string }
  | { type: "bold"; children: BBNode[] }
  | { type: "italic"; children: BBNode[] }
  | { type: "color"; color: string; children: BBNode[] }
  | { type: "badge"; children: BBNode[] }
  | { type: "quote"; children: BBNode[] }
  | { type: "box"; children: BBNode[] }
  | { type: "spoiler"; children: BBNode[] };

const SAFE_HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_NAMED_COLORS = new Set([
  "gold",
  "white",
  "cyan",
  "pink",
  "coral",
  "violet",
  "lime",
  "orange",
]);

export function sanitizeBBColor(raw: string): string | null {
  const value = raw.trim();
  if (SAFE_HEX_RE.test(value)) return value;
  if (SAFE_NAMED_COLORS.has(value.toLowerCase())) return value.toLowerCase();
  return null;
}

/**
 * Accepts only valid https:// URLs for external user banner images.
 * Rejects javascript:, data:, http:, and malformed URLs.
 */
export function sanitizeBannerUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const TAG_REGEX =
  /\[(b|i|badge|quote|box|spoiler)\]([\s\S]*?)\[\/\1\]|\[color=([^\]]+)\]([\s\S]*?)\[\/color\]/i;

/**
 * Parses a safe subset of BBCode into an AST without ever producing raw HTML.
 * Unknown tags or raw HTML like <script> remain harmless plain text nodes.
 */
export function parseSafeBBCode(input: string, depth = 0): BBNode[] {
  if (!input) return [];
  if (depth > 4) return [{ type: "text", value: input }];

  const nodes: BBNode[] = [];
  let remaining = input;

  while (remaining.length > 0) {
    const match = TAG_REGEX.exec(remaining);
    if (!match) {
      nodes.push({ type: "text", value: remaining });
      break;
    }

    if (match.index > 0) {
      nodes.push({ type: "text", value: remaining.slice(0, match.index) });
    }

    const simpleTag = match[1]?.toLowerCase();
    const simpleInner = match[2] ?? "";
    const colorArg = match[3];
    const colorInner = match[4] ?? "";

    if (simpleTag) {
      const children = parseSafeBBCode(simpleInner, depth + 1);
      if (simpleTag === "b") nodes.push({ type: "bold", children });
      else if (simpleTag === "i") nodes.push({ type: "italic", children });
      else if (simpleTag === "badge") nodes.push({ type: "badge", children });
      else if (simpleTag === "quote") nodes.push({ type: "quote", children });
      else if (simpleTag === "box") nodes.push({ type: "box", children });
      else if (simpleTag === "spoiler")
        nodes.push({ type: "spoiler", children });
    } else if (colorArg !== undefined) {
      const safeColor = sanitizeBBColor(colorArg);
      const children = parseSafeBBCode(colorInner, depth + 1);
      if (safeColor) {
        nodes.push({ type: "color", color: safeColor, children });
      } else {
        nodes.push(...children);
      }
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return nodes;
}
