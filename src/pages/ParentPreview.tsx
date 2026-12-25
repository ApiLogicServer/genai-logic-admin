/* A click on a parent's name (eg, an Order's Customer) opens it in a side panel, so you keep your place. */
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Box, Button, Drawer, IconButton, LinearProgress, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import OpenInNewIcon from "@mui/icons-material/ArrowForward";
import { useGetOne } from "react-admin";
import { useNavigate } from "react-router-dom";
import { useResourceConfig } from "../config/context";
import { FieldValue, nameOf } from "../fields/FieldValue";
import { isShown } from "../config/showWhen";
import type { Row } from "../data/dataProvider";

const PreviewContext = createContext<(resource: string, id: string) => void>(() => undefined);
export const usePreview = () => useContext(PreviewContext);
export const recordPath = (resource: string, id: string) => `/${encodeURIComponent(resource)}/${encodeURIComponent(id)}/show`;

const Preview = ({ resource: name, id, close }: { resource: string; id: string; close: () => void }) => {
  const resource = useResourceConfig(name);
  const navigate = useNavigate();
  const { data, isPending, error } = useGetOne(name, { id }, { retry: false });
  const row = data as Row | undefined;
  return (
    <Box sx={{ width: { xs: "100vw", sm: 400 }, p: 3 }} role="dialog" aria-label={`${resource.label} preview`}>
      <Stack direction="row" sx={{ alignItems: "flex-start", mb: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="overline" color="textSecondary">{resource.label}</Typography>
          <Typography variant="h6" sx={{ lineHeight: 1.2 }}>{nameOf(resource, row) || id}</Typography>
        </Box>
        <IconButton onClick={close} aria-label="Close"><CloseIcon /></IconButton>
      </Stack>
      {isPending && <LinearProgress />}
      {error && <Typography color="error">{(error as Error).message}</Typography>}
      {row && (
        <>
          <Button variant="contained" size="small" endIcon={<OpenInNewIcon />} sx={{ mb: 2 }}
            onClick={() => { close(); navigate(recordPath(name, id)); }}>Open</Button>
          {resource.attributes.filter((each) => !each.hideInForm && isShown(each.showWhen, row, false)).map((each) => (
            <Stack key={each.name} direction="row" spacing={2} sx={{ py: 0.75, borderBottom: 1, borderColor: "divider" }}>
              <Typography variant="body2" color="textSecondary" sx={{ width: 140, flexShrink: 0 }}>{each.label}</Typography>
              <Typography variant="body2" component="div" sx={{ minWidth: 0 }}><FieldValue resource={resource} attribute={each} row={row} /></Typography>
            </Stack>
          ))}
        </>
      )}
    </Box>
  );
};

export const PreviewProvider = ({ children }: { children: ReactNode }) => {
  const [shown, setShown] = useState<{ resource: string; id: string }>();
  const [open, setOpen] = useState(false);
  const show = useCallback((resource: string, id: string) => { setShown({ resource, id }); setOpen(true); }, []);
  return (
    <PreviewContext.Provider value={show}>
      {children}
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)}>
        {shown && <Preview {...shown} close={() => setOpen(false)} />}
      </Drawer>
    </PreviewContext.Provider>
  );
};
