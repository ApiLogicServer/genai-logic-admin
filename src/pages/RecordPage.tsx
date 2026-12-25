/*
  One page for a record: read it, edit it in place, or enter a new one. Its child rows are below, in tabs, and
  stay visible while the record is edited.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Button, IconButton, LinearProgress, Paper, Stack, Tab, Tabs, Tooltip, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/EditOutlined";
import FormIcon from "@mui/icons-material/PostAdd";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import { Confirm, useGetManyReference, useGetOne, useNotify, useRefresh } from "react-admin";
import { Link as RouterLink, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAdminData, useResourceConfig } from "../config/context";
import { isEditable, type Action, type Relationship, type Resource } from "../config/adminYaml";
import { isShown } from "../config/showWhen";
import { changes, KEY_DELIMITER, type Row } from "../data/dataProvider";
import { FieldInput } from "../fields/FieldInput";
import { FieldValue, nameOf } from "../fields/FieldValue";
import { isEmpty, kindOf, toServer } from "../fields/kinds";
import { RowGrid } from "../grid/RowGrid";
import { InfoButton, InfoText } from "./Info";
import { recordPath } from "./ParentPreview";

const listPath = (resource: Resource) => `/${encodeURIComponent(resource.name)}`;

const ChildTab = ({ parent, relationship }: { parent: Row; relationship: Relationship }) => {
  const child = useResourceConfig(relationship.resource);
  const navigate = useNavigate();
  const [{ page, perPage }, setPage] = useState({ page: 1, perPage: 25 });
  const [sort, setSort] = useState<{ field: string; order: "ASC" | "DESC" }>(child.sort);
  const { data = [], total = 0, isPending, error } = useGetManyReference<Row>(child.name, {
    target: relationship.fks.join(KEY_DELIMITER), id: parent.id, pagination: { page, perPage }, sort, meta: { fks: relationship.fks },
  });
  const keys = relationship.fks.length > 1 ? parent.id.split(KEY_DELIMITER) : [parent.id];
  const parentKeys = Object.fromEntries(relationship.fks.map((fk, index) => [fk, keys[index]]));
  const form = () => navigate(`${listPath(child)}/create`, { state: { defaults: parentKeys, back: true } });
  return <>
    {error && <Alert severity="error" sx={{ m: 1.5 }}>{(error as Error).message}</Alert>}
    <RowGrid resource={child} rows={data} total={total} loading={isPending} page={page} perPage={perPage} sort={sort}
      onPage={(nextPage, nextPerPage) => setPage({ page: nextPage, perPage: nextPerPage })}
      onSort={(field, order) => setSort({ field, order })} parentKeys={parentKeys}
      toolbar={({ canAddRow, addRow }) => <>
        <Typography variant="body2" color="textSecondary">{total} {total === 1 ? "row" : "rows"}</Typography>
        <Box sx={{ flex: 1 }} />
        {canAddRow && <Tooltip title="Add with the full form"><IconButton size="small" aria-label="Add with form" onClick={form}><FormIcon /></IconButton></Tooltip>}
        {child.canCreate && <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={canAddRow ? addRow : form}>Add {child.label}</Button>}
      </>} />
  </>;
};

const Children = ({ resource, row }: { resource: Resource; row: Row }) => {
  const [tab, setTab] = useState(0);
  if (!resource.children.length) return null;
  const shown = resource.children[Math.min(tab, resource.children.length - 1)];
  return (
    <Paper variant="outlined" sx={{ mt: 2, borderRadius: 1, overflow: "hidden" }}>
      <Tabs value={resource.children.indexOf(shown)} onChange={(_, next) => setTab(next)} variant="scrollable" sx={{ borderBottom: 1, borderColor: "divider" }}>
        {resource.children.map((each) => <Tab key={each.name} label={each.label} sx={{ textTransform: "none", fontWeight: 600 }} />)}
      </Tabs>
      <ChildTab key={`${shown.name}.${row.id}`} parent={row} relationship={shown} />
    </Paper>
  );
};

const ActionButtons = ({ resource, row, onError }: { resource: Resource; row: Row; onError: (message?: string) => void }) => {
  const data = useAdminData();
  const notify = useNotify();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  const run = async (action: Action) => {
    setBusy(true);
    onError(undefined);
    try {
      if (action.set) await data.updateMany(resource.name, { ids: [row.id], data: action.set }); // just these columns
      else await data.execute(resource.name, row.id, action.name);
      notify(`${action.label}: done`, { type: "success" });
    } catch (problem) { onError(`${action.label}: ${(problem as Error).message}`); }
    setBusy(false);
    refresh();
  };
  return <>{resource.actions.filter((each) => isShown(each.showWhen, row, false)).map((each) => (
    <Button key={each.name} variant="contained" disabled={busy} onClick={() => run(each)}>{each.label}</Button>))}</>;
};

/** warn before leaving with unsaved edits: inside the app, or by closing or reloading the page */
const LeaveGuard = ({ dirty }: { dirty: boolean }) => {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return <Confirm isOpen={blocker.state === "blocked"} title="Leave without saving?" content="Your changes will be lost."
    confirm="Leave" cancel="Stay" onConfirm={() => blocker.proceed?.()} onClose={() => blocker.reset?.()} />;
};

const Fields = ({ resource, row, editing, inserting, missing, onChange }: {
  resource: Resource; row: Row; editing: boolean; inserting: boolean; missing: string[]; onChange: (values: Record<string, unknown>) => void;
}) => {
  const shown = resource.attributes.filter((each) => !each.hideInForm && isShown(each.showWhen, row, inserting));
  const focus = shown.find((each) => isEditable(each, inserting))?.name;
  return (
    <Box sx={{ display: "grid", gap: editing ? 2 : 2.5, gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", alignItems: "start" }}>
      {shown.map((each) => {
        const kind = kindOf(resource.name, each);
        const wide = kind === "textarea" ? { gridColumn: { sm: "span 2" } } : {};
        if (editing && isEditable(each, inserting)) {
          return <Box key={each.name} sx={wide}><FieldInput resource={resource} attribute={each} row={row} onChange={onChange}
            autoFocus={each.name === focus} error={missing.includes(each.name) ? "Required" : undefined} /></Box>;
        }
        return (
          <Box key={each.name} sx={{ minWidth: 0, ...wide }} data-field={each.name}>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
              <Typography variant="caption" color="textSecondary">{each.label}</Typography>
              {each.info && <Tooltip title={each.info}><InfoIcon sx={{ fontSize: 14, color: "text.disabled" }} /></Tooltip>}
            </Stack>
            <Typography component="div" variant="body2" sx={{ minHeight: 22 }}><FieldValue resource={resource} attribute={each} row={row} /></Typography>
          </Box>
        );
      })}
    </Box>
  );
};

/** shownId: the record to show inside another page (the tree), instead of the one in the address */
export const RecordPage = ({ name, mode, shownId }: { name: string; mode: "show" | "edit" | "create"; shownId?: string }) => {
  const resource = useResourceConfig(name);
  const params = useParams();
  const id = shownId ?? params.id;
  const state = useLocation().state as { defaults?: Record<string, unknown>; back?: boolean } | null;
  const inserting = mode === "create";
  const data = useAdminData();
  const navigate = useNavigate();
  const notify = useNotify();
  const refresh = useRefresh();
  const { data: read, isPending, error: readError } = useGetOne<Row>(name, { id: id ?? "" }, { enabled: !inserting, retry: false });
  const blank = useMemo(() => ({ id: "", ...state?.defaults }) as Row, [state]);
  const saved = inserting ? blank : read;
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const started = useRef<Row | undefined>(undefined); // the row as it was when editing began, so a save sends only real changes
  const [missing, setMissing] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const leaving = useRef(false);
  const editing = mode !== "show";

  useEffect(() => { setEdits({}); setMissing([]); setError(undefined); started.current = undefined; leaving.current = false; }, [name, id, mode]);
  const title = inserting ? `New ${resource.label}` : `${resource.label} ${nameOf(resource, saved)}`;
  useEffect(() => { if (!shownId) document.title = title; }, [title, shownId]);

  if (readError) return <Alert severity="error" sx={{ my: 2 }}>{(readError as Error).message}</Alert>;
  if (!saved || (!inserting && isPending)) return <LinearProgress sx={{ my: 2 }} />;
  const row = { ...saved, ...edits } as Row;
  const go = (path: string, options = {}) => { leaving.current = true; setEdits({}); setTimeout(() => navigate(path, options)); };

  const save = async (then: "show" | "another") => {
    const values: Record<string, unknown> = { ...edits };
    for (const each of resource.attributes) if (each.name in values) values[each.name] = toServer(kindOf(name, each), values[each.name]);
    const full = { ...saved, ...values } as Row;
    const empty = resource.attributes.filter((each) =>
      each.required && !each.hideInForm && !each.readonly && isShown(each.showWhen, full, inserting) && isEmpty(full[each.name]));
    setMissing(empty.map((each) => each.name));
    setError(empty.length ? `Please enter ${empty.map((each) => each.label).join(", ")}` : undefined);
    if (empty.length) return;
    setBusy(true);
    try {
      if (inserting) {
        const { data: created } = await data.create<Row>(name, { data: Object.fromEntries(Object.entries(full).filter(([, value]) => !isEmpty(value))) });
        notify(`${resource.label} added`, { type: "success" });
        refresh();
        if (then === "another") setEdits({}); else go(recordPath(name, created.id), { replace: true });
      } else {
        const before = started.current ?? saved;
        if (Object.keys(changes(values, before)).length) {
          await data.update<Row>(name, { id: saved.id, data: values, previousData: before });
          notify(`${resource.label} saved`, { type: "success" });
          refresh();
        }
        go(recordPath(name, saved.id), { replace: true });
      }
    } catch (problem) { setError((problem as Error).message); } // the form keeps what was typed
    setBusy(false);
  };

  const cancel = () => (inserting ? (state?.back ? navigate(-1) : navigate(listPath(resource))) : go(recordPath(name, saved.id), { replace: true }));
  const remove = async () => {
    setDeleting(false);
    try {
      await data.delete(name, { id: saved.id, previousData: saved });
      notify(`${resource.label} deleted`, { type: "success" });
      refresh();
      go(listPath(resource));
    } catch (problem) { setError((problem as Error).message); }
  };

  return (
    <Box component="form" noValidate sx={{ py: 2 }} onSubmit={(event) => { event.preventDefault(); if (editing) save("show"); }}>
      <LeaveGuard dirty={editing && !leaving.current && Object.keys(edits).length > 0} />
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5, flexWrap: "wrap" }}>
        <Box>
          {!shownId && <Typography component={RouterLink} to={listPath(resource)} variant="body2" color="textSecondary" sx={{ textDecoration: "none", color: "text.secondary" }}>‹ {resource.label}</Typography>}
          <Typography variant="h5" component="h1" sx={{ fontWeight: 600 }}>{inserting ? title : nameOf(resource, saved)}</Typography>
        </Box>
        <Box sx={{ flex: 1 }} />
        <InfoButton html={resource.infoShow} />
        {editing ? <>
          <Button onClick={cancel}>Cancel</Button>
          {inserting && <Button variant="outlined" disabled={busy} onClick={() => save("another")}>Save and add another</Button>}
          <Button type="submit" variant="contained" disabled={busy}>Save</Button>
        </> : <>
          {resource.canDelete && <Tooltip title="Delete"><IconButton aria-label="Delete record" onClick={() => setDeleting(true)}><DeleteIcon /></IconButton></Tooltip>}
          {resource.canEdit && <Button variant="outlined" startIcon={<EditIcon />} onClick={() => navigate(`${listPath(resource)}/${encodeURIComponent(saved.id)}`)}>Edit</Button>}
          <ActionButtons resource={resource} row={saved} onError={setError} />
        </>}
      </Stack>
      {error && <Alert severity="error" onClose={() => setError(undefined)} sx={{ mb: 2 }}>{error}</Alert>}
      <InfoText html={resource.infoShow} />
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 1 }}>
        <Fields resource={resource} row={row} editing={editing} inserting={inserting} missing={missing}
          onChange={(values) => { started.current ??= saved; setEdits((all) => ({ ...all, ...values })); }} />
      </Paper>
      {!inserting && <Children resource={resource} row={saved} />}
      <Confirm isOpen={deleting} title={`Delete ${title}?`} content="This cannot be undone." onConfirm={remove} onClose={() => setDeleting(false)} />
    </Box>
  );
};
