/* A page's help text (info_list, info_show). The (?) button shows or hides it, and the app remembers the choice. */
import { Box, IconButton, Tooltip } from "@mui/material";
import HelpIcon from "@mui/icons-material/HelpOutlined";
import { useStore } from "react-admin";
import { useConfig } from "../config/context";

const useInfo = () => useStore<boolean>("showInfo", useConfig().showInfo);

export const InfoButton = ({ html }: { html?: string }) => {
  const [shown, setShown] = useInfo();
  if (!html) return null;
  return <Tooltip title={shown ? "Hide info" : "Show info"}>
    <IconButton aria-label="Info" color={shown ? "primary" : "default"} onClick={() => setShown(!shown)}><HelpIcon /></IconButton>
  </Tooltip>;
};

export const InfoText = ({ html }: { html?: string }) => {
  const [shown] = useInfo();
  if (!html || !shown) return null;
  // the HTML comes from the project's own admin.yaml, as in SRA
  return <Box className="info-text" sx={{
    mb: 2, px: 2.5, py: 1.5, borderLeft: 4, borderColor: "primary.main", bgcolor: "background.paper", borderRadius: 1, fontSize: 14, maxHeight: 300, overflow: "auto",
    "& h1": { fontSize: 18, my: 1 }, "& h2": { fontSize: 16, my: 1 }, "& h3": { fontSize: 15, my: 1 },
    "& ul": { my: 0.5, pl: 3 }, "& a": { color: "primary.main" },
  }} dangerouslySetInnerHTML={{ __html: html }} />;
};
