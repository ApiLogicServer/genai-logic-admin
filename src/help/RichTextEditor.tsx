/* A small rich text editor: bold, italic, bullets, links. It reads and writes Markdown. Loaded only when someone edits. */
import { useState } from "react";
import { Alert, Box, Button, IconButton, Stack, TextField, Tooltip } from "@mui/material";
import BoldIcon from "@mui/icons-material/FormatBold";
import BulletsIcon from "@mui/icons-material/FormatListBulleted";
import ItalicIcon from "@mui/icons-material/FormatItalic";
import LinkIcon from "@mui/icons-material/InsertLink";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { keepsAll, tidy } from "./markdown";
import { TEXT_STYLE } from "./RichText";

export interface EditorProps {
  markdown?: string;
  html?: string; // instead of markdown: help from admin.yaml, to be saved as Markdown from now on
  label: string;
  saveLabel?: string;
  onSave?: (markdown: string) => Promise<unknown>;
  /** several ways to save, each with its own button; the last is the main one. Instead of onSave */
  choices?: { label: string; onSave: (markdown: string) => Promise<unknown> }[];
  onCancel?: () => void;
  onDirty?: (dirty: boolean) => void;
  required?: boolean;
}

const RichTextEditor = ({ markdown = "", html, label, saveLabel = "Save", onSave, choices = onSave ? [{ label: saveLabel, onSave }] : [], onCancel, onDirty, required }: EditorProps) => {
  const [address, setAddress] = useState<string>(); // the link box, when it is open
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const editor = useEditor({
    extensions: [StarterKit.configure({ underline: false, link: { openOnClick: false, defaultProtocol: "https" } }), Markdown],
    content: html ?? markdown,
    contentType: html === undefined ? "markdown" : "html",
    editorProps: { attributes: { "aria-label": label, role: "textbox", "aria-multiline": "true" } },
    onCreate: ({ editor: made }) => {
      const text = html === undefined ? markdown : new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
      setLost(!keepsAll(text, html === undefined ? made.getMarkdown() : made.getText()));
    },
    onUpdate: () => onDirty?.(true),
  });
  const on = useEditorState({ editor, selector: ({ editor: now }) => ({
    bold: now?.isActive("bold"), italic: now?.isActive("italic"), bullets: now?.isActive("bulletList"), link: now?.isActive("link"), empty: now?.isEmpty }) });
  if (!editor) return null;

  if (lost && html === undefined) return <Alert severity="info" action={onCancel && <Button size="small" onClick={onCancel}>Close</Button>}>
    This text has formatting that the editor cannot keep, such as a table. Edit its file instead, so that nothing is lost.</Alert>;

  const save = async (onSave: (markdown: string) => Promise<unknown>) => {
    setBusy(true); setError(undefined);
    try { await onSave(tidy(editor.isEmpty ? "" : editor.getMarkdown())); editor.commands.clearContent(); onDirty?.(false); }
    catch (problem) { setError((problem as Error).message); } // what was typed stays
    setBusy(false);
  };
  const setLink = () => {
    const to = address?.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!to) chain.unsetLink().run();
    else {
      const href = /^(https?:|mailto:|#|\/)/i.test(to) ? to : `https://${to}`;
      if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: to, marks: [{ type: "link", attrs: { href } }] }).run();
      else chain.setLink({ href }).run();
    }
    setAddress(undefined);
  };
  const tool = (name: string, icon: React.ReactNode, active: boolean | undefined, run: () => void) => (
    <Tooltip title={name}><IconButton size="small" aria-label={name} aria-pressed={!!active} color={active ? "primary" : "default"}
      onMouseDown={(event) => event.preventDefault()} onClick={run}>{icon}</IconButton></Tooltip>);

  return <Box>
    {lost && <Alert severity="warning" sx={{ mb: 1 }}>Some of this text's formatting cannot be kept. Check it before you save.</Alert>}
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, "&:focus-within": { borderColor: "primary.main" } }}>
      <Stack direction="row" sx={{ borderBottom: 1, borderColor: "divider", px: 0.5 }}>
        {tool("Bold", <BoldIcon fontSize="small" />, on?.bold, () => editor.chain().focus().toggleBold().run())}
        {tool("Italic", <ItalicIcon fontSize="small" />, on?.italic, () => editor.chain().focus().toggleItalic().run())}
        {tool("Bullets", <BulletsIcon fontSize="small" />, on?.bullets, () => editor.chain().focus().toggleBulletList().run())}
        {tool("Link", <LinkIcon fontSize="small" />, on?.link, () => setAddress(address === undefined ? editor.getAttributes("link").href ?? "" : undefined))}
      </Stack>
      {address !== undefined && <Stack direction="row" spacing={1} sx={{ p: 1, borderBottom: 1, borderColor: "divider" }}>
        <TextField variant="outlined" size="small" fullWidth autoFocus placeholder="https://" value={address} onChange={(event) => setAddress(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setLink(); } if (event.key === "Escape") setAddress(undefined); }}
          slotProps={{ htmlInput: { "aria-label": "Link address" } }} />
        <Button size="small" onClick={setLink}>{address.trim() ? "Set link" : "No link"}</Button>
      </Stack>}
      <Box sx={{ ...TEXT_STYLE, px: 1.5, "& .tiptap": { outline: "none", minHeight: 90, py: 1 } }}><EditorContent editor={editor} /></Box>
    </Box>
    {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
    <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, justifyContent: "flex-end", flexWrap: "wrap" }}>
      {onCancel && <Button size="small" onClick={onCancel}>Cancel</Button>}
      {choices.map((each, index) => <Button key={each.label} size="small" variant={index === choices.length - 1 ? "contained" : "outlined"}
        disabled={busy || (required && on?.empty)} onClick={() => save(each.onSave)}>{each.label}</Button>)}
    </Stack>
  </Box>;
};
export default RichTextEditor;
