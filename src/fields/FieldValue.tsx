/* A field's value, for reading: in the grid, on a record page, and in the parent preview. */
import { Box, Link, Typography } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { useGetOne } from "react-admin";
import { useResourceConfig } from "../config/context";
import type { Attribute, Relationship, Resource } from "../config/adminYaml";
import { KEY_DELIMITER, PARENTS, type Row } from "../data/dataProvider";
import { usePreview } from "../pages/ParentPreview";
import { format, isEmpty, kindOf } from "./kinds";

/** the id of a row's parent: its foreign key, or the joined columns of a multi-column key */
export const parentId = (row: Row, lookup: Relationship): string | undefined => {
  const keys = lookup.fks.map((fk) => row?.[fk]);
  return keys.some(isEmpty) ? undefined : keys.join(KEY_DELIMITER);
};

export const nameOf = (resource: Resource, row: Row | undefined): string =>
  row ? String(isEmpty(row[resource.userKey]) ? row.id : row[resource.userKey]) : "";

/** a foreign key, shown as the parent's name. A click previews the parent. */
export const ParentLink = ({ row, lookup }: { row: Row; lookup: Relationship }) => {
  const target = useResourceConfig(lookup.resource);
  const preview = usePreview();
  const id = parentId(row, lookup);
  const joined: Row | undefined = row?.[PARENTS]?.[lookup.name];
  const isJoined = !!joined && joined.id === id; // not after the foreign key was changed
  const { data } = useGetOne(lookup.resource, { id: id ?? "" }, { enabled: !!id && !isJoined, retry: false });
  if (!id) return null;
  return (
    <Link component="button" type="button" underline="hover" title={`${target.label} ${id}`}
      sx={{ font: "inherit", textAlign: "left", verticalAlign: "baseline", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}
      onClick={(event) => { event.stopPropagation(); preview(lookup.resource, id); }}>
      {nameOf(target, isJoined ? joined : (data as Row)) || id}
    </Link>
  );
};

export const FieldValue = ({ resource, attribute, row, dense = false }: {
  resource: Resource; attribute: Attribute; row: Row; dense?: boolean;
}) => {
  if (attribute.lookup && parentId(row, attribute.lookup)) return <ParentLink row={row} lookup={attribute.lookup} />;
  const value = row?.[attribute.name];
  const kind = kindOf(resource.name, attribute);
  if (isEmpty(value)) return dense ? null : <Typography component="span" color="textDisabled">–</Typography>;
  if (kind === "boolean") {
    return value ? <CheckIcon fontSize="small" color="primary" titleAccess="Yes" sx={{ verticalAlign: "middle" }} />
      : <Typography component="span" variant="body2" color="textDisabled">No</Typography>;
  }
  if (kind === "image") {
    return <Box component="img" src={String(value)} alt={attribute.label}
      sx={dense ? { height: 28, borderRadius: 1, verticalAlign: "middle" } : { maxHeight: 180, maxWidth: "100%", borderRadius: 1.5 }} />;
  }
  if (kind === "link" && /^https?:/i.test(String(value))) {
    return <Link href={String(value)} target="_blank" rel="noopener" onClick={(event) => event.stopPropagation()}>{String(value)}</Link>;
  }
  return <Box component="span" sx={dense ? undefined : { whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{format(kind, value)}</Box>;
};
