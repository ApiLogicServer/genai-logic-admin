/* Formatted text, to read */
import { useMemo } from "react";
import { Box } from "@mui/material";
import { toHtml } from "./markdown";

export const TEXT_STYLE = {
  fontSize: 14, lineHeight: 1.5, overflowWrap: "anywhere",
  "& h1": { fontSize: 18, my: 1 }, "& h2": { fontSize: 16, my: 1 }, "& h3": { fontSize: 15, my: 1 }, "& p": { my: 1 },
  "& ul, & ol": { my: 0.5, pl: 3 }, "& li p": { my: 0.25 }, "& a": { color: "primary.main" }, "& img": { maxWidth: "100%" },
  "& table": { borderCollapse: "collapse" }, "& th, & td": { border: 1, borderColor: "divider", px: 1, py: 0.5, textAlign: "left" },
} as const;

export const RichText = ({ markdown, html }: { markdown?: string; html?: string }) => {
  const shown = useMemo(() => html ?? toHtml(markdown ?? ""), [markdown, html]);
  return <Box className="info-text" sx={TEXT_STYLE} dangerouslySetInnerHTML={{ __html: shown }} />;
};
