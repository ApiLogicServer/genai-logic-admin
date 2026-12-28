/* Help text from admin.yaml, as Markdown. Loaded only when a page's help is first saved to a file. */
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { tidy } from "./markdown";

export const htmlToMarkdown = (html: string): string => {
  const editor = new Editor({ extensions: [StarterKit.configure({ underline: false }), Markdown], content: html, contentType: "html" });
  const markdown = tidy(editor.getMarkdown());
  editor.destroy();
  return markdown;
};
