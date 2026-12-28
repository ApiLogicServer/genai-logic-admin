/* Markdown for help and suggestions: show it safely, and tell whether the editor would lose part of it. */
import DOMPurify from "dompurify";
import { marked } from "marked";

/** Markdown -> HTML that is safe to show: users write this text, so scripts and event handlers are removed */
export const toHtml = (markdown: string): string => {
  const holder = document.createElement("div");
  holder.innerHTML = DOMPurify.sanitize(marked.parse(markdown, { async: false }), { USE_PROFILES: { html: true }, FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"], FORBID_ATTR: ["style", "class", "id", "name"] });
  for (const link of holder.querySelectorAll("a[href]")) {
    if (link.getAttribute("href")!.startsWith("#")) continue; // a page of this app
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  }
  return holder.innerHTML;
};

/** the editor escapes more than Markdown needs. sys\_config and a &amp; b mean the same without it, and are easier to read in git */
export const tidy = (markdown: string): string => markdown
  .replace(/(?<=\w)\\_(?=\w)/g, "_").replace(/&amp;(?=\s)/g, "&").replace(/&lt;(?=[\s\d])/g, "<").replace(/&gt;(?!\w)/g, (found, at: number, all: string) =>
    /(^|\n)\s*$/.test(all.slice(0, at)) ? found : ">")
  .replace(/^[ \t]+$/gm, "").replace(/^ (?=\S)/gm, "").replace(/\n{3,}/g, "\n\n").trim(); // blank lines left by old HTML

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&nbsp;": " " };
const letters = (text: string) => text.replace(/&(amp|lt|gt|quot|nbsp);/g, (each) => ENTITIES[each]).replace(/[^\p{L}\p{N}]/gu, "");

/** did the editor keep all the words, addresses and numbers? It drops what it does not know, such as a table */
export const keepsAll = (before: string, after: string): boolean => letters(before) === letters(after);
