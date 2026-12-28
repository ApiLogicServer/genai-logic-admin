/*
  The grid, on list pages and on a record page's child tabs. It adds and changes whole rows in place:
  one save per row is one transaction, so the rules see all its columns together. If a rule refuses the row, the row
  stays open with what was typed, and the rule's message is shown above the grid.
*/
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, IconButton, Stack, Tooltip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/EditOutlined";
import SaveIcon from "@mui/icons-material/Check";
import {
  DataGrid, GridRowEditStopReasons, GridRowModes, gridEditRowsStateSelector, useGridApiContext, useGridSelector,
  type GridColDef, type GridFilterModel, type GridRenderEditCellParams, type GridRowModesModel, type GridSortModel,
} from "@mui/x-data-grid";
import { Confirm, useGetMany, useNotify, useRefresh } from "react-admin";
import { useNavigate } from "react-router-dom";
import { useAdminData } from "../config/context";
import { isEditable, type Attribute, type Resource } from "../config/adminYaml";
import { isShown } from "../config/showWhen";
import { changes, PARENTS, type Row } from "../data/dataProvider";
import { FieldInput } from "../fields/FieldInput";
import { FieldValue, nameOf } from "../fields/FieldValue";
import { isEmpty, isNumeric, kindOf, toServer } from "../fields/kinds";
import { recordPath } from "../pages/ParentPreview";

const NEW = "__new"; // marks a row that is not saved yet
const isNew = (row: any) => !!row?.[NEW];
const ACTIONS = "__actions";

/** an open cell. It sees the whole row's edits, so show_when follows what is being typed. */
const EditCell = ({ resource, attribute, params }: { resource: Resource; attribute: Attribute; params: GridRenderEditCellParams }) => {
  const api = useGridApiContext();
  const editing = useGridSelector(api, gridEditRowsStateSelector)[params.id] ?? {};
  const row = { ...params.row, ...Object.fromEntries(Object.entries(editing).map(([name, cell]) => [name, cell.value])) } as Row;
  if (!isShown(attribute.showWhen, row, isNew(params.row))) return null;
  if (!isEditable(attribute, isNew(params.row))) return <Box sx={{ px: 1.25 }}><FieldValue resource={resource} attribute={attribute} row={row} dense /></Box>;
  return (
    <Box sx={{ px: 0.5, width: 1 }}>
      <FieldInput dense resource={resource} attribute={attribute} row={row} autoFocus={params.hasFocus}
        onChange={(values) => {
          for (const [field, value] of Object.entries(values)) {
            if (field in editing) api.current.setEditCellValue({ id: params.id, field, value });
          }
        }} />
    </Box>
  );
};

export interface RowGridProps {
  resource: Resource;
  rows: Row[];
  total: number;
  loading: boolean;
  page: number;
  perPage: number;
  sort: { field: string; order: string };
  onPage: (page: number, perPage: number) => void;
  onSort: (field: string, order: "ASC" | "DESC") => void;
  onFilter?: (model: GridFilterModel) => void;
  /** on a child tab: the parent's key, set on new rows and not shown as a column */
  parentKeys?: Record<string, unknown>;
  toolbar: (add: { canAddRow: boolean; addRow: () => void }) => ReactNode;
}

export const RowGrid = (props: RowGridProps) => {
  const { resource, rows, total, loading, page, perPage, sort, parentKeys } = props;
  const data = useAdminData();
  const notify = useNotify();
  const refresh = useRefresh();
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState<Row[]>([]);
  const [justAdded, setJustAdded] = useState<Row[]>([]); // kept in view on top, wherever they sort
  const [modes, setModes] = useState<GridRowModesModel>({});
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState<Row>();
  const openAfterSave = useRef<string>(undefined); // the new row being saved with "Save and open"

  // re-read with the rest, since later changes can alter them
  const { data: reread = [] } = useGetMany(resource.name, { ids: justAdded.map((row) => row.id) }, { enabled: justAdded.length > 0 });
  const shownRows = useMemo(() => {
    const current = new Map([...justAdded, ...(reread as Row[]).filter(Boolean), ...rows].map((row) => [row.id, row]));
    const top = new Set(justAdded.map((row) => row.id));
    return [...drafts, ...justAdded.map((row) => current.get(row.id)!), ...rows.filter((row) => !top.has(row.id))];
  }, [drafts, justAdded, reread, rows]);

  const attributes = resource.attributes.filter((each) => !each.hideInList && !(parentKeys && each.name in parentKeys));
  const first = new Set(attributes.slice(0, resource.maxListColumns).map((each) => each.name));
  // a row can be added here only if every required field is a column; otherwise Add opens the form
  const canAddRow = resource.canCreate && attributes.every((each) =>
    !each.required || first.has(each.name) || !isShown(each.showWhen, {}, true));

  // a row with others below it (an Order and its Items) can be saved and opened in one step, ready to add them
  const canOpen = resource.children.length > 0;
  const adding = drafts.length > 0;

  const setMode = (id: string, mode: GridRowModes, more = {}) => setModes((all) => ({ ...all, [id]: { mode, ...more } as any }));
  const dropDraft = (id: string) => setDrafts((all) => all.filter((row) => row.id !== id));
  const cancel = (id: string) => {
    setError(undefined);
    setMode(id, GridRowModes.View, { ignoreModifications: true });
    dropDraft(id);
  };
  const addRow = () => {
    const id = `new-${Date.now()}`;
    const focus = attributes.find((each) => first.has(each.name) && !each.readonly && isShown(each.showWhen, {}, true));
    setError(undefined);
    setDrafts((all) => [{ id, [NEW]: true, ...parentKeys }, ...all]);
    setMode(id, GridRowModes.Edit, { fieldToFocus: focus?.name });
  };

  const save = async (edited: Row, before: Row): Promise<Row> => {
    const inserting = isNew(before);
    const thenOpen = openAfterSave.current === before.id;
    openAfterSave.current = undefined;
    const values: Record<string, unknown> = {};
    for (const each of attributes) values[each.name] = toServer(kindOf(resource.name, each), edited[each.name]);
    const missing = attributes.filter((each) => each.required && isEmpty(values[each.name]) && isShown(each.showWhen, edited, inserting));
    if (missing.length) throw new Error(`Please enter ${missing.map((each) => each.label).join(", ")}`);
    if (values.id === before.id && inserting) delete values.id; // the draft's own id, not a key you typed
    if (inserting) {
      const { data: created } = await data.create<Row>(resource.name, {
        data: Object.fromEntries(Object.entries({ ...values, ...parentKeys }).filter(([, value]) => !isEmpty(value))),
      });
      setJustAdded((all) => [created, ...all]);
      dropDraft(before.id);
      notify(`${resource.label} added`, { type: "success" });
      refresh(); // this grid, and the parent's sums and counts
      if (thenOpen) navigate(recordPath(resource.name, created.id));
      return edited;
    }
    if (!Object.keys(changes(values, before)).length) return before;
    const { data: saved } = await data.update<Row>(resource.name, { id: before.id, data: values, previousData: before });
    notify(`${resource.label} saved`, { type: "success" });
    refresh();
    return { ...before, ...saved, [PARENTS]: {} };
  };

  const remove = async () => {
    const row = deleting!;
    setDeleting(undefined);
    try {
      await data.delete(resource.name, { id: row.id, previousData: row });
      setJustAdded((all) => all.filter((each) => each.id !== row.id));
      notify(`${resource.label} deleted`, { type: "success" });
      setError(undefined);
    } catch (problem) { setError((problem as Error).message); }
    refresh();
  };

  const columns: GridColDef[] = attributes.map((attribute): GridColDef => {
    const kind = kindOf(resource.name, attribute);
    const number = isNumeric(kind) && !attribute.lookup && attribute.name.toLowerCase() !== "id";
    const narrow = number || kind === "boolean" || kind === "date";
    return {
      field: attribute.name, headerName: attribute.label, description: attribute.info,
      editable: resource.canEdit || resource.canCreate,
      align: number ? "right" : "left", headerAlign: number ? "right" : "left",
      minWidth: attribute.lookup ? 170 : narrow ? 115 : 130, flex: narrow ? 0.7 : 1,
      type: number ? "number" : "string", // for the filter panel's operators
      renderCell: ({ row }) => isShown(attribute.showWhen, row, isNew(row))
        ? <FieldValue resource={resource} attribute={attribute} row={row} dense /> : null,
      renderEditCell: (params) => <EditCell resource={resource} attribute={attribute} params={params} />,
    };
  });
  columns.push({
    field: ACTIONS, headerName: "", width: canOpen && adding ? 224 : 92, sortable: false, filterable: false, hideable: false, disableColumnMenu: true, align: "right",
    renderCell: ({ row }) => {
      const id = String(row.id);
      const button = (label: string, icon: ReactNode, onClick: () => void, color?: "primary") => (
        <Tooltip title={label}><IconButton size="small" color={color} aria-label={label}
          onClick={(event) => { event.stopPropagation(); onClick(); }}>{icon}</IconButton></Tooltip>);
      if (modes[id]?.mode === GridRowModes.Edit) {
        return <>
          {canOpen && isNew(row) && <Button size="small" variant="contained" sx={{ mr: 0.5, whiteSpace: "nowrap" }}
            onClick={(event) => { event.stopPropagation(); openAfterSave.current = id; setMode(id, GridRowModes.View); }}>Save and open</Button>}
          {button("Save", <SaveIcon fontSize="small" />, () => setMode(id, GridRowModes.View), "primary")}
          {button("Cancel", <CloseIcon fontSize="small" />, () => cancel(id))}
        </>;
      }
      return <Box className="row-buttons">
        {resource.canEdit && button("Edit row", <EditIcon fontSize="small" />, () => { setError(undefined); setMode(id, GridRowModes.Edit); })}
        {resource.canDelete && button("Delete", <DeleteIcon fontSize="small" />, () => setDeleting(row as Row))}
      </Box>;
    },
  });

  const sortModel: GridSortModel = attributes.some((each) => each.name === sort.field)
    ? [{ field: sort.field, sort: sort.order === "DESC" ? "desc" : "asc" }] : [];

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", px: 1.5, py: 1, flexWrap: "wrap" }}>
        {props.toolbar({ canAddRow, addRow })}
      </Stack>
      {error && <Alert severity="error" onClose={() => setError(undefined)} sx={{ mx: 1.5, mb: 1 }}>{error}</Alert>}
      <Box sx={{ display: "flex", flexDirection: "column" }}>
        <DataGrid
          rows={shownRows} columns={columns} loading={loading} rowCount={total} label={resource.label}
          initialState={{ columns: { columnVisibilityModel: Object.fromEntries(attributes.filter((each) => !first.has(each.name)).map((each) => [each.name, false])) } }}
          editMode="row" rowModesModel={modes} onRowModesModelChange={setModes}
          isCellEditable={({ row }) => isNew(row) || resource.canEdit}
          // one click opens the record, so a row is edited with its pencil; and only Save or Enter saves it
          onCellDoubleClick={(_, event) => { event.defaultMuiPrevented = true; }}
          onRowEditStop={({ reason, id }, event) => {
            if (reason === GridRowEditStopReasons.rowFocusOut || reason === GridRowEditStopReasons.tabKeyDown
              || reason === GridRowEditStopReasons.shiftTabKeyDown) event.defaultMuiPrevented = true;
            if (reason === GridRowEditStopReasons.escapeKeyDown) { setError(undefined); dropDraft(String(id)); }
          }}
          processRowUpdate={async (edited, before) => { setError(undefined); return save(edited as Row, before as Row); }}
          onProcessRowUpdateError={(problem) => setError((problem as Error).message)}
          onRowClick={({ row }) => { if (!isNew(row) && modes[row.id]?.mode !== GridRowModes.Edit) navigate(recordPath(resource.name, row.id)); }}
          paginationMode="server" sortingMode="server" filterMode="server"
          paginationModel={{ page: page - 1, pageSize: perPage }} pageSizeOptions={[10, 25, 50, 100]}
          onPaginationModelChange={(model) => props.onPage(model.pageSize === perPage ? model.page + 1 : 1, model.pageSize)}
          sortModel={sortModel}
          onSortModelChange={([model]) => props.onSort(model?.field ?? resource.sort.field, model?.sort === "desc" ? "DESC" : "ASC")}
          disableColumnFilter={!props.onFilter} onFilterModelChange={props.onFilter}
          columnBufferPx={4000} disableRowSelectionOnClick rowHeight={46} columnHeaderHeight={44}
          hideFooter={total <= perPage && perPage <= 25 && page === 1}
          localeText={{ noRowsLabel: `No ${resource.label} rows` }}
          sx={{
            border: 0, borderRadius: 0, "--DataGrid-overlayHeight": "120px",
            "& .MuiDataGrid-row": { cursor: "pointer" },
            "& .MuiDataGrid-row--editing": { cursor: "default", boxShadow: "none", bgcolor: "action.hover" },
            "& .MuiDataGrid-row--editing .MuiDataGrid-cell": { bgcolor: "transparent" },
            // the open row's buttons stay in view, however wide the grid
            [`& .MuiDataGrid-row--editing .MuiDataGrid-cell[data-field="${ACTIONS}"]`]: {
              position: "sticky", right: 0, zIndex: 3, bgcolor: "background.paper", boxShadow: "-6px 0 6px -6px rgba(0,0,0,.35)",
            },
            "& .MuiDataGrid-cell--editing": { p: 0, boxShadow: "none !important", outline: "none !important", display: "flex", alignItems: "center" },
            "& .row-buttons": { opacity: 0.45 }, "& .MuiDataGrid-row:hover .row-buttons, & .row-buttons:focus-within": { opacity: 1 },
            "& .MuiDataGrid-columnHeaderTitle": { fontWeight: 600 },
          }} />
      </Box>
      <Confirm isOpen={!!deleting} title={`Delete ${resource.label} ${deleting ? nameOf(resource, deleting) : ""}?`}
        content="This cannot be undone." onConfirm={remove} onClose={() => setDeleting(undefined)} />
    </Box>
  );
};

