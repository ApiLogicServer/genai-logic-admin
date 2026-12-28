/*
  The panel beside a page: how to use it, and what people suggest. It stays open from page to page.
  While someone is writing, it stays on the page they are writing about, so moving around the app loses nothing.
*/
import { lazy, Suspense, useEffect, useState } from "react";
import { Alert, Box, Button, Chip, IconButton, LinearProgress, Paper, Stack, Tab, Tabs, Tooltip, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import EditIcon from "@mui/icons-material/EditOutlined";
import HelpIcon from "@mui/icons-material/HelpOutlined";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNotify } from "react-admin";
import { useAdminData, useConfig } from "../config/context";
import { RichText } from "./RichText";
import { helpKey, suggestionsKey, useHasPanel, usePageHelp, usePanelOpen, useTarget, yamlHelp, type Page, type PageHelp, type Suggestion, type Suggestions,
  type Target } from "./usePageHelp";

const Editor = lazy(() => import("./RichTextEditor"));
const PAGE_NAMES: Record<Page, string> = { list: "list page", record: "record page" };
const STATUS_COLORS: Record<string, "default" | "info" | "success" | "warning"> = { Open: "info", Accepted: "success", Declined: "default", Done: "default" };

/** the (?) button on a page */
export const HelpButton = () => {
  const target = useTarget();
  const [open, setOpen] = usePanelOpen(target);
  if (!useHasPanel(target)) return null;
  return <Tooltip title={open ? "Hide help" : "Show help"}>
    <IconButton aria-label="Info" color={open ? "primary" : "default"} onClick={() => setOpen(!open)}><HelpIcon /></IconButton>
  </Tooltip>;
};

const Help = ({ target, help, onWriting }: { target: Target; help?: PageHelp | null; onWriting: (writing: boolean) => void }) => {
  const [writing, setWriting] = useState<PageHelp>(); // the help as it was when editing began
  const data = useAdminData();
  const queries = useQueryClient();
  const notify = useNotify();
  const { resource, page } = target;
  const markdown = help?.pages[page] ?? "";
  const html = help?.exists ? undefined : yamlHelp(target); // a help file replaces the text in admin.yaml
  const stop = () => { setWriting(undefined); onWriting(false); };

  if (writing) return <Suspense fallback={<LinearProgress />}>
    <Editor markdown={markdown} html={html} label={`Help for the ${resource.label} ${PAGE_NAMES[page]}`} onCancel={stop}
      onSave={async (text) => {
        let from = writing;
        const other: Page = page === "list" ? "record" : "list";
        const save = (which: Page, value: string) => data.service("PUT", `/page_help/${encodeURIComponent(resource.name)}`, { page: which, text: value, version: from.version }) as Promise<PageHelp>;
        // the first save makes the file, which replaces admin.yaml's text for both pages: bring the other page's text along
        const left = help?.exists ? undefined : yamlHelp({ resource, page: other });
        if (left) { const { htmlToMarkdown } = await import("./htmlToMarkdown"); from = await save(other, htmlToMarkdown(left)); setWriting(from); }
        await save(page, text);
        await queries.invalidateQueries({ queryKey: helpKey(target) });
        notify("Help saved", { type: "success" });
        stop();
      }} />
  </Suspense>;
  return <>
    {help?.can_edit && <Button size="small" variant="outlined" startIcon={<EditIcon />} sx={{ mb: 1.5 }} onClick={() => { setWriting(help); onWriting(true); }}>
      {html || markdown ? "Edit help" : "Write help"}</Button>}
    {html ? <RichText html={html} /> : markdown ? <RichText markdown={markdown} />
      : <Typography variant="body2" color="textSecondary">There is no help for this page yet.</Typography>}
  </>;
};

/** answer a suggestion. The buttons are the decision, so nobody can write "no" and leave it open by mistake */
const Decision = ({ each, decide, close }: { each: Suggestion; decide: (status: string, response: string) => Promise<unknown>; close: () => void }) => {
  const choice = (label: string, status: string) => ({ label, onSave: (response: string) => decide(status, response).then(close) });
  return <Box sx={{ mt: 1.5 }}><Suspense fallback={<LinearProgress />}>
    <Editor markdown={each.response} label="Response" onCancel={close}
      choices={[choice("Reply only", each.status), choice("Decline", "Declined"), choice("Accept", "Accepted")]} />
  </Suspense></Box>;
};

const SuggestionList = ({ target, onWriting }: { target: Target; onWriting: (writing: boolean) => void }) => {
  const data = useAdminData();
  const queries = useQueryClient();
  const [deciding, setDeciding] = useState<string>();
  const [adding, setAdding] = useState(false);
  const notify = useNotify();
  const path = `/page_suggestions/${encodeURIComponent(target.resource.name)}`;
  const { data: found, error, isPending } = useQuery<Suggestions>({ queryKey: suggestionsKey(target), retry: false, queryFn: () => data.service("GET", path) as Promise<Suggestions> });
  const decide = async (each: Suggestion, status: string, response: string) => {
    queries.setQueryData(suggestionsKey(target), await data.service("PATCH", `${path}/${each.id}`, { status, response, version: each.version }));
    queries.invalidateQueries({ queryKey: helpKey(target) });
  };
  if (error) return <Alert severity="error">{(error as Error).message}</Alert>;
  if (isPending) return <LinearProgress />;
  const closed = (each: Suggestion) => each.status === "Declined" || each.status === "Done";
  const shown = [...found.suggestions].sort((a, b) => Number(closed(a)) - Number(closed(b)) || Number(b.id) - Number(a.id));
  return <Stack spacing={1.5}>
    {adding ? <Suspense fallback={<LinearProgress />}>
      <Editor label="Suggestion" saveLabel="Add suggestion" required onCancel={() => { setAdding(false); onWriting(false); }} onSave={async (suggestion) => {
        queries.setQueryData(suggestionsKey(target), await data.service("POST", path, { page: target.page, suggestion }));
        queries.invalidateQueries({ queryKey: helpKey(target) });
        setAdding(false); onWriting(false);
      }} />
    </Suspense> : !deciding && <Box><Button size="small" variant="outlined" onClick={() => { setAdding(true); onWriting(true); }}>Suggest a change</Button></Box>}
    {!shown.length && !adding && <Typography variant="body2" color="textSecondary">No suggestions yet.</Typography>}
    {shown.map((each) => <Paper key={each.id} variant="outlined" className="suggestion" sx={{ p: 1.5, opacity: closed(each) ? 0.75 : 1 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Typography variant="caption" color="textSecondary" sx={{ flex: 1 }}>{each.created_by}, {each.created_on} · {PAGE_NAMES[each.page] ?? each.page}</Typography>
        <Chip size="small" label={each.status} color={STATUS_COLORS[each.status] ?? "default"} />
      </Stack>
      <RichText markdown={each.suggestion} />
      {deciding === each.id ? <Decision each={each} decide={(status, response) => decide(each, status, response)} close={() => { setDeciding(undefined); onWriting(false); }} /> : <>
        {(each.response || each.decided_by) && <Box sx={{ mt: 1, pl: 1.5, borderLeft: 3, borderColor: "divider" }}>
          <Typography variant="caption" color="textSecondary">{each.decided_by ? `${each.status} by ${each.decided_by}, ${each.decided_on}` : "Response"}</Typography>
          {each.response && <RichText markdown={each.response} />}
        </Box>}
        {found.can_decide && !deciding && !adding && <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
          <Button size="small" onClick={() => { setDeciding(each.id); onWriting(true); }}>Respond</Button>
          {each.status === "Accepted" && <Button size="small" onClick={() => decide(each, "Done", each.response ?? "").catch((problem: Error) => notify(problem.message, { type: "error" }))}>Mark done</Button>}
        </Stack>}
      </>}
    </Paper>)}
  </Stack>;
};

export const HelpPanel = () => {
  const here = useTarget();
  const [tab, setTab] = useState<"help" | "suggestions">("help");
  const [writingAbout, setWritingAbout] = useState<Target>();
  const target = writingAbout ?? here;
  const [open, setOpen] = usePanelOpen(target);
  const { data: help, isLoading } = usePageHelp(target);
  const hasPanel = useHasPanel(target);
  const editing = !!useConfig().help?.editing;
  const writing = !!writingAbout;
  useEffect(() => {
    if (!writing) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [writing]);

  if (!target || !open || !hasPanel) return null;
  const shown = editing ? tab : "help";
  const onWriting = (now: boolean) => setWritingAbout(now ? target : undefined);
  return <Paper component="aside" aria-label="Help" className="help-panel" elevation={0} sx={{
    width: { xs: "min(100vw, 360px)", lg: 380 }, flexShrink: 0, borderLeft: 1, borderColor: "divider", borderRadius: 0, zIndex: 2,
    position: { xs: "fixed", md: "sticky" }, right: { xs: 0, md: "auto" }, top: 48, height: "calc(100vh - 48px)", overflow: "auto", mr: { md: -3 }, ml: { md: 3 },
    boxShadow: { xs: 8, md: 0 },
  }}>
    <Stack direction="row" sx={{ alignItems: "center", pl: 2, pr: 1, pt: 1 }}>
      <Typography variant="subtitle2" component="div" sx={{ flex: 1 }}>{target.resource.label}: {PAGE_NAMES[target.page]}</Typography>
      <IconButton size="small" aria-label="Close help" disabled={writing} onClick={() => setOpen(false)}><CloseIcon fontSize="small" /></IconButton>
    </Stack>
    {editing && <Tabs value={shown} onChange={(_, next) => setTab(next)} sx={{ px: 1, borderBottom: 1, borderColor: "divider" }}>
      <Tab value="help" label="Help" disabled={writing && shown !== "help"} />
      <Tab value="suggestions" label="Suggestions" disabled={writing && shown !== "suggestions"} />
    </Tabs>}
    <Box sx={{ p: 2 }} key={`${target.resource.name}.${target.page}`}>
      {isLoading ? null : shown === "help" ? <Help target={target} help={help} onWriting={onWriting} /> : <SuggestionList target={target} onWriting={onWriting} />}
      {!!help?.uncommitted && <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 3 }}>
        {help.uncommitted} help or suggestion {help.uncommitted === 1 ? "file" : "files"} not committed to git</Typography>}
    </Box>
  </Paper>;
};
