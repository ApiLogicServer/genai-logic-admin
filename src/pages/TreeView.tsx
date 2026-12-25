/* A list as a tree, for a resource that has children of its own kind. The chosen record opens at the right, with its tabs. */
import { useState } from "react";
import { Alert, Box, IconButton, List, ListItemButton, ListItemText, Paper, Typography } from "@mui/material";
import ExpandIcon from "@mui/icons-material/ChevronRight";
import { useGetList } from "react-admin";
import type { Resource } from "../config/adminYaml";
import type { Row } from "../data/dataProvider";
import { nameOf } from "../fields/FieldValue";
import { RecordPage } from "./RecordPage";

const MOST = 200; // per level

interface LevelProps { resource: Resource; parent: string | null; above: string[]; chosen?: string; choose: (id: string) => void }

const Level = ({ resource, parent, above, chosen, choose }: LevelProps) => {
  const { data, total = 0, error } = useGetList<Row>(resource.name, {
    filter: { [resource.tree!.fks[0]]: parent }, pagination: { page: 1, perPage: MOST }, sort: { field: resource.userKey, order: "ASC" },
  });
  if (error) return <Alert severity="error">{(error as Error).message}</Alert>;
  if (!data) return null;
  if (!data.length) return parent === null ? <Typography sx={{ p: 2 }} color="textSecondary">No top-level rows</Typography>
    : <Typography variant="body2" color="textDisabled" sx={{ pl: 5 + above.length * 2, py: 0.5 }}>none</Typography>;
  return <>
    {data.map((row) => <Branch key={row.id} row={row} resource={resource} parent={row.id} above={above} chosen={chosen} choose={choose} />)}
    {total > MOST && <Typography variant="caption" sx={{ pl: 5 }}>The first {MOST} of {total}</Typography>}
  </>;
};

const Branch = ({ row, ...level }: LevelProps & { row: Row }) => {
  const { resource, above, chosen, choose } = level;
  const [open, setOpen] = useState(!above.length);
  const loops = above.includes(row.id);
  return <>
    <ListItemButton dense selected={chosen === row.id} onClick={() => choose(row.id)} sx={{ pl: 1 + above.length * 2 }} data-node={row.id}>
      <IconButton size="small" disabled={loops} aria-label={`${open ? "Collapse" : "Expand"} ${nameOf(resource, row)}`}
        onClick={(event) => { event.stopPropagation(); setOpen(!open); }}>
        <ExpandIcon fontSize="small" sx={{ transform: open ? "rotate(90deg)" : undefined, transition: "transform .15s" }} />
      </IconButton>
      <ListItemText primary={nameOf(resource, row)} />
    </ListItemButton>
    {open && !loops && <Level {...level} parent={row.id} above={[...above, row.id]} />}
  </>;
};

export const TreeView = ({ resource }: { resource: Resource }) => {
  const [chosen, choose] = useState<string>();
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "280px minmax(0, 1fr)" }, alignItems: "start" }}>
      <Paper variant="outlined" sx={{ borderRadius: 1, overflow: "auto", maxHeight: "75vh" }}>
        <List dense><Level resource={resource} parent={null} above={[]} chosen={chosen} choose={choose} /></List>
      </Paper>
      {chosen ? <RecordPage key={chosen} name={resource.name} mode="show" shownId={chosen} />
        : <Typography color="textSecondary" sx={{ p: 3 }}>Choose a {resource.label} to see it here.</Typography>}
    </Box>
  );
};
