import { lazy, Suspense, useEffect, useState, type ReactElement } from "react";
import { Box, Button, Chip, IconButton, InputAdornment, LinearProgress, Paper, Stack, TablePagination, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CardsIcon from "@mui/icons-material/GridViewOutlined";
import ListIcon from "@mui/icons-material/TableRowsOutlined";
import MapIcon from "@mui/icons-material/PublicOutlined";
import TreeIcon from "@mui/icons-material/AccountTreeOutlined";
import DownloadIcon from "@mui/icons-material/FileDownloadOutlined";
import FormIcon from "@mui/icons-material/PostAdd";
import SearchIcon from "@mui/icons-material/Search";
import type { GridFilterModel } from "@mui/x-data-grid";
import { ListBase, useListContext, useNotify, useStore } from "react-admin";
import { useNavigate } from "react-router-dom";
import { useAdminData, useResourceConfig } from "../config/context";
import type { Resource } from "../config/adminYaml";
import type { Row } from "../data/dataProvider";
import { isEmpty } from "../fields/kinds";
import { RowGrid } from "../grid/RowGrid";
import { CardsView } from "./CardsView";
import { InfoButton, InfoText } from "./Info";
import { TreeView } from "./TreeView";

/** the grid's filter panel -> the same filter form that admin.yaml's menu_filters use */
const OPERATORS: Record<string, (value: any) => unknown> = {
  contains: (value) => ({ ilike: `%${value}%` }), doesNotContain: (value) => ({ notilike: `%${value}%` }),
  equals: (value) => value, doesNotEqual: (value) => ({ ne: value }),
  startsWith: (value) => ({ ilike: `${value}%` }), endsWith: (value) => ({ ilike: `%${value}` }), isAnyOf: (value) => value,
  "=": (value) => Number(value), "!=": (value) => ({ ne: Number(value) }), ">": (value) => ({ gt: Number(value) }),
  ">=": (value) => ({ ge: Number(value) }), "<": (value) => ({ lt: Number(value) }), "<=": (value) => ({ le: Number(value) }),
  isEmpty: () => null, isNotEmpty: () => ({ ne: null }),
};
const fromPanel = ({ items: [item] }: GridFilterModel): Record<string, unknown> | undefined => {
  if (!item || !OPERATORS[item.operator]) return undefined;
  const noValue = isEmpty(item.value) || (Array.isArray(item.value) && !item.value.length);
  return noValue && !/Empty$/.test(item.operator) ? undefined : { [item.field]: OPERATORS[item.operator](item.value) };
};

const describe = (resource: Resource, name: string, value: any): string => {
  const label = resource.attributes.find((each) => each.name === name)?.label ?? name;
  if (value === null) return `${label} is empty`;
  if (Array.isArray(value)) return `${label}: ${value.join(" or ")}`;
  if (typeof value === "object") {
    const words: Record<string, string> = { ilike: "contains", notilike: "does not contain", ne: "is not", gt: ">", ge: "≥", lt: "<", le: "≤" };
    return Object.entries(value).map(([op, each]) => each === null ? `${label} is not empty` : `${label} ${words[op] ?? op} ${String(each).replace(/^%|%$/g, "")}`).join(", ");
  }
  return `${label}: ${typeof value === "boolean" ? (value ? "Yes" : "No") : value}`;
};

const Search = () => {
  const { filterValues, setFilters } = useListContext();
  const [text, setText] = useState<string>(filterValues.q ?? "");
  useEffect(() => { setText(filterValues.q ?? ""); }, [filterValues.q]);
  useEffect(() => {
    if (text === (filterValues.q ?? "")) return;
    const timer = setTimeout(() => { const { q: _q, ...rest } = filterValues; setFilters(text ? { ...rest, q: text } : rest); }, 350);
    return () => clearTimeout(timer);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <TextField variant="outlined" size="small" placeholder="Search" value={text} onChange={(event) => setText(event.target.value)} sx={{ width: 260 }}
    slotProps={{ htmlInput: { "aria-label": "Search" }, input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />;
};

const ExportButton = ({ resource }: { resource: Resource }) => {
  const data = useAdminData();
  const notify = useNotify();
  const { filterValues: filter, sort } = useListContext();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const rows: Row[] = [], perPage = 200, most = 5000;
      for (let page = 1; ; page++) {
        const { data: some, total = 0 } = await data.getList<Row>(resource.name, { filter, sort, pagination: { page, perPage } });
        rows.push(...some);
        if (!some.length || rows.length >= total) break;
        if (rows.length >= most) { notify(`Exported the first ${rows.length} of ${total} rows`, { type: "warning" }); break; }
      }
      // a cell that starts with = + - or @ could run as a formula when a spreadsheet opens the file
      const cell = (value: unknown) => {
        const text = isEmpty(value) ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
        return `"${(typeof value === "string" && /^[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
      };
      const lines = [resource.attributes.map((each) => cell(each.label)), ...rows.map((row) => resource.attributes.map((each) => cell(row[each.name])))];
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([lines.map((line) => line.join(",")).join("\r\n")], { type: "text/csv" }));
      link.download = `${resource.name}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (problem) { notify((problem as Error).message, { type: "error" }); }
    setBusy(false);
  };
  return <Tooltip title="Export to CSV"><span><IconButton aria-label="Export" disabled={busy} onClick={run}><DownloadIcon /></IconButton></span></Tooltip>;
};

/** the views a resource supports, from its admin.yaml alone: an image, children of its own kind, a country */
type View = "list" | "cards" | "tree" | "map";
const VIEWS: Record<View, { label: string; icon: ReactElement }> = {
  list: { label: "List", icon: <ListIcon fontSize="small" /> }, cards: { label: "Cards", icon: <CardsIcon fontSize="small" /> },
  tree: { label: "Tree", icon: <TreeIcon fontSize="small" /> }, map: { label: "Map", icon: <MapIcon fontSize="small" /> },
};
const viewsOf = (resource: Resource): View[] =>
  ["list", ...(resource.image ? ["cards"] : []), ...(resource.tree ? ["tree"] : []), ...(resource.place ? ["map"] : [])] as View[];
const MapView = lazy(() => import("./MapView"));

const ListContent = ({ resource }: { resource: Resource }) => {
  const list = useListContext<Row>();
  const navigate = useNavigate();
  const [panel, setPanel] = useState<string>(); // the column the filter panel is filtering
  const views = viewsOf(resource);
  const [chosen, setView] = useStore<View>(`view.${resource.name}`, "list");
  const view = views.includes(chosen) ? chosen : "list";
  const { q: _q, ...filters } = list.filterValues;
  const menuFilter = resource.menuFilters.find((each) => JSON.stringify(each.filter) === JSON.stringify(filters));
  const form = () => navigate(`/${encodeURIComponent(resource.name)}/create`);

  useEffect(() => { document.title = menuFilter?.label ?? resource.label; }, [resource, menuFilter]);
  return (
    <Box sx={{ py: 2 }}>
      <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }} spacing={1}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 600 }}>{menuFilter?.label ?? resource.label}</Typography>
        <Typography color="textSecondary">{list.isPending ? "" : list.total}</Typography>
        <Box sx={{ flex: 1 }} />
        {views.length > 1 && <ToggleButtonGroup exclusive size="small" value={view} onChange={(_, next) => next && setView(next)} aria-label="View">
          {views.map((each) => <ToggleButton key={each} value={each} aria-label={VIEWS[each].label}>
            <Tooltip title={VIEWS[each].label}>{VIEWS[each].icon}</Tooltip></ToggleButton>)}
        </ToggleButtonGroup>}
        <InfoButton html={resource.infoList} />
      </Stack>
      <InfoText html={resource.infoList} />
      {list.error && <Typography color="error" sx={{ mb: 1 }}>{(list.error as Error).message}</Typography>}
      {view === "tree" ? <TreeView resource={resource} /> : view === "map" ? (
        <Suspense fallback={<LinearProgress />}><MapView resource={resource} filter={list.filterValues} /></Suspense>
      ) : view === "cards" ? <>
        <Box sx={{ mb: 1.5 }}><Search /></Box>
        <CardsView resource={resource} rows={list.data ?? []} />
        <TablePagination component="div" count={list.total ?? 0} page={list.page - 1} rowsPerPage={list.perPage} rowsPerPageOptions={[10, 25, 50, 100]}
          onPageChange={(_, page) => list.setPage(page + 1)} onRowsPerPageChange={(event) => list.setPerPage(Number(event.target.value))} />
      </> : <Paper variant="outlined" sx={{ overflow: "hidden", borderRadius: 1 }}>
        <RowGrid resource={resource} rows={list.data ?? []} total={list.total ?? 0} loading={list.isPending && !list.error}
          page={list.page} perPage={list.perPage} sort={list.sort as any}
          onPage={(page, perPage) => { if (perPage !== list.perPage) list.setPerPage(perPage); else list.setPage(page); }}
          onSort={(field, order) => list.setSort({ field, order })}
          onFilter={(model) => {
            const next = fromPanel(model), rest = { ...list.filterValues };
            if (!next && !panel) return;
            if (panel) delete rest[panel];
            setPanel(next ? Object.keys(next)[0] : undefined);
            list.setFilters({ ...rest, ...next });
          }}
          toolbar={({ canAddRow, addRow }) => <>
            <Search />
            {Object.entries(filters).map(([name, value]) => (
              <Chip key={name} label={describe(resource, name, value)} color="primary" variant="outlined" size="small"
                onDelete={() => { const { [name]: _gone, ...rest } = list.filterValues; list.setFilters(rest); }} />
            ))}
            <Box sx={{ flex: 1 }} />
            <ExportButton resource={resource} />
            {canAddRow && <Tooltip title="Add with the full form"><IconButton aria-label="Add with form" onClick={form}><FormIcon /></IconButton></Tooltip>}
            {resource.canCreate && <Button variant="contained" startIcon={<AddIcon />} onClick={canAddRow ? addRow : form}>Add</Button>}
          </>} />
      </Paper>}
    </Box>
  );
};

export const ListPage = ({ name }: { name: string }) => {
  const resource = useResourceConfig(name);
  return <ListBase resource={name} perPage={25} sort={resource.sort}><ListContent key={name} resource={resource} /></ListBase>;
};
