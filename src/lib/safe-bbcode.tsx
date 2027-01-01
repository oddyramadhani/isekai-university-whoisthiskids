import React from "react";
import { parseSafeBBCode, type BBNode } from "./safe-bbcode-parser";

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
      case "color":
        return (
          <span
            key={key}
            style={{ color: matteTone ? "#8EB0EC" : node.color }}
            className="font-bold"
          >
            {renderNodes(node.children, key, matteTone)}
          </span>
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
      case "quote":
        return (
          <blockquote
            key={key}
            className={
              matteTone
                ? "my-2 rounded-lg border border-[#2B303C] bg-[#111318] px-3 py-2 text-xs italic text-[#B8BDC8]"
                : "my-2 rounded-xl bg-black/25 px-3 py-2 text-xs italic text-[#E3E7F2] ring-1 ring-white/10"
            }
          >
            &ldquo;{renderNodes(node.children, key, matteTone)}&rdquo;
          </blockquote>
        );
      case "box":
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
          <details
            key={key}
            className={
              matteTone
                ? "my-1.5 inline-block rounded-lg border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-xs text-[#ECEAE4]"
                : "my-1.5 inline-block rounded-xl bg-black/35 px-2.5 py-1 text-xs text-[#F6F3EC] ring-1 ring-white/15"
            }
          >
            <summary
              className={`font-bold ${
                matteTone ? "text-[#8EB0EC]" : "text-[#F0C457]"
              }`}
            >
              Buka Spoiler
            </summary>
            <span className="mt-1 block text-[#E3E7F2]">
              {renderNodes(node.children, key, matteTone)}
            </span>
          </details>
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
