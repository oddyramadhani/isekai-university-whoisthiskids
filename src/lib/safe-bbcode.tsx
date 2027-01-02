"use client";

import React, { useState } from "react";
import {
  parseSafeBBCode,
  type BBImageMapArea,
  type BBListStyle,
  type BBNode,
} from "./safe-bbcode-parser";

function InlineSpoiler({
  matteTone,
  children,
}: {
  matteTone: boolean;
  children: React.ReactNode;
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-pressed={revealed}
      title={revealed ? "Klik untuk sembunyikan spoiler" : "Klik untuk buka spoiler"}
      onClick={() => setRevealed((prev) => !prev)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setRevealed((prev) => !prev);
        }
      }}
      className={`group/spoiler mx-0.5 inline rounded px-1.5 py-0.5 transition-colors duration-150 ${
        revealed
          ? matteTone
            ? "bg-[#111318] text-[#ECEAE4] ring-1 ring-[#2B303C]"
            : "bg-black/40 text-[#F6F3EC] ring-1 ring-white/15"
          : matteTone
            ? "bg-[#0B0D12] ring-1 ring-[#2B303C]/70"
            : "bg-[#090B10] ring-1 ring-white/10"
      }`}
    >
      <span
        className={
          revealed
            ? "opacity-100 transition-opacity duration-150"
            : "select-none opacity-0 transition-opacity duration-150 group-hover/spoiler:select-auto group-hover/spoiler:opacity-100 group-focus-visible/spoiler:select-auto group-focus-visible/spoiler:opacity-100"
        }
      >
        {children}
      </span>
    </span>
  );
}

function BBImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="my-1 inline-flex items-center rounded border border-[#2B303C] bg-[#111318] px-2 py-0.5 text-[11px] text-[#949BA8]">
        [Gambar tidak dapat dimuat]
      </span>
    );
  }
  return (
    <img
      src={src}
      alt="BBCode image"
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="my-1.5 inline-block max-h-80 max-w-full rounded-lg border border-[#2B303C]/80 object-contain align-middle"
    />
  );
}

function BBImageMap({
  imageUrl,
  areas,
}: {
  imageUrl: string;
  areas: BBImageMapArea[];
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="my-2 rounded-lg border border-[#2B303C] bg-[#111318] px-3 py-2 text-[11px] text-[#949BA8]">
        [Imagemap tidak dapat dimuat]
      </div>
    );
  }

  return (
    <div className="relative my-2 inline-block max-w-full overflow-hidden rounded-lg border border-[#2B303C]">
      <img
        src={imageUrl}
        alt="BBCode imagemap"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="block max-h-96 max-w-full object-contain"
      />
      {areas.map((area, idx) => {
        const style: React.CSSProperties = {
          left: `${area.x}%`,
          top: `${area.y}%`,
          width: `${area.width}%`,
          height: `${area.height}%`,
        };
        if (area.href) {
          return (
            <a
              key={idx}
              href={area.href}
              target={area.internal ? undefined : "_blank"}
              rel={area.internal ? undefined : "noopener noreferrer nofollow"}
              title={area.title ?? area.href}
              aria-label={area.title ?? area.href}
              style={style}
              className="absolute block transition-colors hover:bg-white/12 focus-visible:bg-white/15"
            />
          );
        }
        return (
          <span
            key={idx}
            title={area.title}
            aria-label={area.title}
            style={style}
            className="absolute block"
          />
        );
      })}
    </div>
  );
}

function listClassForStyle(style: BBListStyle): string {
  switch (style) {
    case "decimal":
      return "list-decimal";
    case "lower-alpha":
      return "list-[lower-alpha]";
    case "upper-alpha":
      return "list-[upper-alpha]";
    case "lower-roman":
      return "list-[lower-roman]";
    case "upper-roman":
      return "list-[upper-roman]";
    default:
      return "list-disc";
  }
}

function renderNodes(
  nodes: BBNode[],
  keyPrefix: string,
  matteTone = true
): React.ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case "text":
        return <React.Fragment key={key}>{node.value}</React.Fragment>;

      case "bold":
        return (
          <strong key={key} className="font-extrabold text-[#FFFFFF]">
            {renderNodes(node.children, key, matteTone)}
          </strong>
        );

      case "italic":
        return (
          <em key={key} className="italic text-[#E3E7F2]">
            {renderNodes(node.children, key, matteTone)}
          </em>
        );

      case "underline":
        return (
          <u key={key} className="underline decoration-current underline-offset-2">
            {renderNodes(node.children, key, matteTone)}
          </u>
        );

      case "strike":
        return (
          <s key={key} className="line-through opacity-80">
            {renderNodes(node.children, key, matteTone)}
          </s>
        );

      case "color":
        return (
          <span key={key} style={{ color: node.color }}>
            {renderNodes(node.children, key, matteTone)}
          </span>
        );

      case "size":
        return (
          <span
            key={key}
            style={{ fontSize: `${node.size}%`, lineHeight: 1.35 }}
          >
            {renderNodes(node.children, key, matteTone)}
          </span>
        );

      case "inlineCode":
        return (
          <code
            key={key}
            style={{
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            }}
            className="mx-0.5 rounded border border-[#2B303C] bg-[#0D1019] px-1.5 py-0.5 text-[0.92em] text-[#8EB0EC]"
          >
            {node.value}
          </code>
        );

      case "code":
        return (
          <pre
            key={key}
            style={{
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            }}
            className="my-2 max-h-64 overflow-auto whitespace-pre rounded-lg border border-[#2B303C] bg-[#0D1019] p-3 text-[11px] leading-relaxed text-[#D7DCEB]"
          >
            <code>{node.value}</code>
          </pre>
        );

      case "badge":
        return (
          <span
            key={key}
            className={
              matteTone
                ? "mx-0.5 inline-flex items-center border-b border-[#5682D4]/50 pb-[1px] font-semibold text-[#ECEAE4]"
                : "mx-0.5 inline-flex items-center rounded-full bg-white/12 px-2 py-0.5 text-[11px] font-bold text-[#F7D57B] ring-1 ring-white/18"
            }
          >
            {renderNodes(node.children, key, matteTone)}
          </span>
        );

      case "heading":
        return (
          <h3
            key={key}
            className={`my-2 border-b pb-1 font-display text-sm font-bold tracking-tight ${
              matteTone
                ? "border-[#2B303C] text-[#8EB0EC]"
                : "border-white/15 text-[#F0C457]"
            }`}
          >
            {renderNodes(node.children, key, matteTone)}
          </h3>
        );

      case "centre":
        return (
          <div
            key={key}
            className="my-1.5 text-center [&>audio]:mx-auto [&>div]:mx-auto [&>iframe]:mx-auto"
          >
            {renderNodes(node.children, key, matteTone)}
          </div>
        );

      case "notice":
        return (
          <div
            key={key}
            className={
              matteTone
                ? "my-2 rounded-lg border border-[#3D67B5]/60 bg-[#151A26] px-3.5 py-2.5 text-center text-xs text-[#ECEAE4]"
                : "my-2 rounded-xl border border-[#F0C457]/40 bg-[#1E1A12]/80 px-3.5 py-2.5 text-center text-xs text-[#F6F3EC]"
            }
          >
            {renderNodes(node.children, key, matteTone)}
          </div>
        );

      case "quote":
        return (
          <blockquote
            key={key}
            className={
              matteTone
                ? "my-2 rounded-lg border-l-2 border-[#5682D4] bg-[#111318] px-3 py-2 text-xs text-[#B8BDC8]"
                : "my-2 rounded-xl border-l-2 border-[#F0C457] bg-black/25 px-3 py-2 text-xs text-[#E3E7F2]"
            }
          >
            {node.author ? (
              <div className="mb-1 text-[11px] font-bold not-italic text-[#ECEAE4]">
                {node.author} menulis:
              </div>
            ) : null}
            <div className="italic">
              {renderNodes(node.children, key, matteTone)}
            </div>
          </blockquote>
        );

      case "box":
        if (node.title) {
          return (
            <details
              key={key}
              className={
                matteTone
                  ? "group/bbbox my-2 overflow-hidden rounded-lg border border-[#2B303C] bg-[#111318] text-xs text-[#ECEAE4]"
                  : "group/bbbox my-2 overflow-hidden rounded-xl border border-white/15 bg-black/30 text-xs text-[#F6F3EC]"
              }
            >
              <summary className="flex list-none items-center gap-2 bg-[#1F232C] px-3 py-2 font-bold text-[#ECEAE4] select-none [&::-webkit-details-marker]:hidden">
                <span
                  aria-hidden="true"
                  className="inline-block text-[10px] text-[#8EB0EC] transition-transform duration-150 group-open/bbbox:rotate-90"
                >
                  ▶
                </span>
                <span className="min-w-0 truncate">{node.title}</span>
              </summary>
              <div className="border-t border-[#2B303C] px-3 py-2.5 text-[#B8BDC8]">
                {renderNodes(node.children, key, matteTone)}
              </div>
            </details>
          );
        }
        return (
          <div
            key={key}
            className={
              matteTone
                ? "my-2 rounded-lg border border-[#2B303C] bg-[#1F232C] px-3 py-2 text-xs font-normal text-[#ECEAE4]"
                : "my-2 rounded-xl bg-white/8 px-3 py-2 text-xs font-normal text-[#F6F3EC] ring-1 ring-white/15"
            }
          >
            {renderNodes(node.children, key, matteTone)}
          </div>
        );

      case "spoiler":
        return (
          <InlineSpoiler key={key} matteTone={matteTone}>
            {renderNodes(node.children, key, matteTone)}
          </InlineSpoiler>
        );

      case "spoilerbox":
        return (
          <details
            key={key}
            className={
              matteTone
                ? "group/spbox my-2 overflow-hidden rounded-lg border border-[#2B303C] bg-[#111318] text-xs text-[#ECEAE4]"
                : "group/spbox my-2 overflow-hidden rounded-xl border border-white/15 bg-black/35 text-xs text-[#F6F3EC]"
            }
          >
            <summary className="flex list-none items-center gap-2 bg-[#1F232C] px-3 py-2 font-bold uppercase tracking-wider text-[#CFA861] select-none [&::-webkit-details-marker]:hidden">
              <span
                aria-hidden="true"
                className="inline-block text-[10px] transition-transform duration-150 group-open/spbox:rotate-90"
              >
                ▶
              </span>
              <span>SPOILER</span>
            </summary>
            <div className="border-t border-[#2B303C] px-3 py-2.5 text-[#E3E7F2]">
              {renderNodes(node.children, key, matteTone)}
            </div>
          </details>
        );

      case "list": {
        const listClass = `my-1.5 space-y-1 pl-5 ${listClassForStyle(node.style)}`;
        if (node.style === "unordered") {
          return (
            <ul key={key} className={listClass}>
              {node.items.map((item, itemIdx) => (
                <li key={`${key}-li-${itemIdx}`}>
                  {renderNodes(item, `${key}-li-${itemIdx}`, matteTone)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <ol key={key} className={listClass}>
            {node.items.map((item, itemIdx) => (
              <li key={`${key}-li-${itemIdx}`}>
                {renderNodes(item, `${key}-li-${itemIdx}`, matteTone)}
              </li>
            ))}
          </ol>
        );
      }

      case "url":
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`font-semibold underline decoration-current/50 underline-offset-2 transition-colors ${
              matteTone
                ? "text-[#8EB0EC] hover:text-[#ECEAE4]"
                : "text-[#F0C457] hover:text-white"
            }`}
          >
            {renderNodes(node.children, key, matteTone)}
          </a>
        );

      case "email":
        return (
          <a
            key={key}
            href={`mailto:${node.address}`}
            className={`font-semibold underline decoration-current/50 underline-offset-2 transition-colors ${
              matteTone
                ? "text-[#8EB0EC] hover:text-[#ECEAE4]"
                : "text-[#F0C457] hover:text-white"
            }`}
          >
            {renderNodes(node.children, key, matteTone)}
          </a>
        );

      case "profile":
        return (
          <a
            key={key}
            href={`/u/${encodeURIComponent(node.slug)}`}
            className={`mx-0.5 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold transition-colors ${
              matteTone
                ? "border border-[#3D67B5]/50 bg-[#1F232C] text-[#8EB0EC] hover:border-[#8EB0EC] hover:text-[#ECEAE4]"
                : "bg-white/12 text-[#F7D57B] hover:bg-white/20"
            }`}
          >
            <span aria-hidden="true" className="opacity-70">
              @
            </span>
            {renderNodes(node.children, key, matteTone)}
          </a>
        );

      case "img":
        return <BBImage key={key} src={node.src} />;

      case "imagemap":
        return (
          <BBImageMap
            key={key}
            imageUrl={node.imageUrl}
            areas={node.areas}
          />
        );

      case "youtube":
        return (
          <div
            key={key}
            className="my-2 aspect-video w-full max-w-md overflow-hidden rounded-lg border border-[#2B303C] bg-[#0D1019]"
          >
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${node.videoId}`}
              title={`YouTube video ${node.videoId}`}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        );

      case "audio":
        return (
          <audio
            key={key}
            controls
            preload="none"
            src={node.src}
            className="my-2 block h-9 w-full max-w-md rounded-lg"
          />
        );
    }
  });
}

export function SafeBBCodeView({
  text,
  matteTone = true,
}: {
  text: string;
  matteTone?: boolean;
}) {
  const ast = parseSafeBBCode(text);
  return (
    <div
      className={`whitespace-pre-line break-words text-xs leading-relaxed ${
        matteTone ? "text-[#B8BDC8]" : "text-[#D7DCEB]"
      }`}
    >
      {renderNodes(ast, "bb", matteTone)}
    </div>
  );
}
