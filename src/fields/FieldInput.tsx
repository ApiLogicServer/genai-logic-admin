/* A field's input: the same one in a grid row (dense) and on a form. */
import { useState } from "react";
import { Autocomplete, Box, Checkbox, FormControlLabel, TextField, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useGetOne } from "react-admin";
import { useAdminData, useResourceConfig } from "../config/context";
import type { Attribute, Relationship, Resource } from "../config/adminYaml";
import { KEY_DELIMITER, type Row } from "../data/dataProvider";
import { nameOf, parentId } from "./FieldValue";
import { isEmpty, isNumeric, kindOf } from "./kinds";

interface InputProps {
  resource: Resource;
  attribute: Attribute;
  row: Row; // with the edits so far
  onChange: (values: Record<string, unknown>) => void; // a lookup on a multi-column key sets several columns
  dense?: boolean;
  autoFocus?: boolean;
  error?: string;
}

const LookupInput = ({ attribute, lookup, row, onChange, dense, autoFocus, error }: InputProps & { lookup: Relationship }) => {
  const target = useResourceConfig(lookup.resource);
  const data = useAdminData();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const id = parentId(row, lookup);
  const { data: current } = useGetOne(lookup.resource, { id: id ?? "" }, { enabled: !!id, retry: false });
  const { data: found = [], isFetching } = useQuery({
    queryKey: [lookup.resource, "lookup", typed],
    queryFn: () => data.lookup(lookup.resource, typed),
    enabled: open, placeholderData: (before) => before,
  });
  const second = target.attributes.find((each) => each.search && each.name !== target.userKey)?.name;
  const value: Row | null = id ? ((current as Row) ?? ({ id } as Row)) : null;

  const choose = (chosen: Row | null) => {
    if (!chosen) return onChange(Object.fromEntries(lookup.fks.map((fk) => [fk, null])));
    const keys = lookup.fks.length > 1 ? chosen.id.split(KEY_DELIMITER) : [chosen.id];
    onChange(Object.fromEntries(lookup.fks.map((fk, index) => [fk, keys[index]])));
  };

  return (
    <Autocomplete<Row> fullWidth size="small" open={open} value={value} options={found} loading={isFetching}
      onOpen={() => { setTyped(""); setOpen(true); }} onClose={() => setOpen(false)}
      onChange={(_, chosen) => choose(chosen)}
      onInputChange={(_, text, reason) => { if (reason === "input") setTyped(text); }}
      // Enter picks the highlighted row; only with the list closed does it save the grid row
      onKeyDown={(event) => { if (open && ["Enter", "Escape", "Tab"].includes(event.key)) event.stopPropagation(); }}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      getOptionLabel={(each) => nameOf(target, each)}
      filterOptions={(rows) => rows /* the server searched */}
      slotProps={{ popper: { style: { minWidth: 280 } } }}
      renderOption={({ key: _key, ...props }, each) => (
        <Box component="li" {...props} key={each.id} sx={{ display: "flex", gap: 1.5 }}>
          <span style={{ flex: 1 }}>{nameOf(target, each)}</span>
          <Typography variant="caption" color="textSecondary">{second ? String(each[second] ?? "") : each.id}</Typography>
        </Box>
      )}
      renderInput={(props) => (
        <TextField variant="outlined" {...props} autoFocus={autoFocus} error={!!error} helperText={dense ? undefined : error}
          label={dense ? undefined : attribute.label} required={!dense && attribute.required}
          placeholder={dense ? attribute.label : undefined} />
      )} />
  );
};

export const FieldInput = (props: InputProps) => {
  const { resource, attribute, row, onChange, dense, autoFocus, error } = props;
  if (attribute.lookup) return <LookupInput {...props} lookup={attribute.lookup} />;
  const kind = kindOf(resource.name, attribute);
  const value = row?.[attribute.name];
  const set = (next: unknown) => onChange({ [attribute.name]: next });

  if (kind === "boolean") {
    const box = <Checkbox checked={!!value} autoFocus={autoFocus} onChange={(event) => set(event.target.checked)}
      size={dense ? "small" : "medium"} slotProps={{ input: { "aria-label": attribute.label } }} />;
    return dense ? box : <FormControlLabel control={box} label={attribute.label} />;
  }
  const isDate = kind === "date" || kind === "datetime";
  const text = isEmpty(value) ? "" : String(value);
  return (
    <TextField variant="outlined" fullWidth size="small" autoFocus={autoFocus} error={!!error} helperText={dense ? undefined : error}
      label={dense ? undefined : attribute.label} required={!dense && attribute.required}
      type={isNumeric(kind) ? "number" : kind === "date" ? "date" : kind === "datetime" ? "datetime-local" : kind === "password" ? "password" : "text"}
      value={kind === "datetime" ? text.replace(" ", "T").slice(0, 16) : kind === "date" ? text.slice(0, 10) : text}
      onChange={(event) => set(event.target.value)}
      multiline={kind === "textarea" && !dense} minRows={kind === "textarea" && !dense ? 3 : undefined}
      slotProps={{
        inputLabel: isDate ? { shrink: true } : undefined,
        htmlInput: { "aria-label": attribute.label, ...(isNumeric(kind) ? { step: "any" } : {}) },
      }} />
  );
};
