/*
  The home page is the project's own: settings.HomeJS names a script, and its getContent(config) returns the page's HTML,
  often with the project's dashboard in a frame. Same contract as SRA, so existing projects need no change.
*/
import { useEffect, useState } from "react";
import { Box, Card, CardActionArea, CardContent, LinearProgress, Paper, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { APP_INFO } from "../app/version";
import { useConfig } from "../config/context";

const loaded = new Map<string, Promise<void>>();
const loadScript = (url: string): Promise<void> => {
  let promise = loaded.get(url); // once: home.js declares top-level names, and a second load would fail on them
  if (!promise) {
    promise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = url;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`could not load ${url}`));
      document.head.append(script);
    });
    loaded.set(url, promise);
  }
  return promise;
};

/** older projects name localhost:5656 in HomeJS; if that is not where this app runs, use its own address */
const loadHome = async (url: string) => {
  try { await loadScript(url); }
  catch (problem) {
    const own = new URL(new URL(url, window.location.href).pathname, window.location.origin).href;
    if (own === new URL(url, window.location.href).href) throw problem;
    await loadScript(own);
  }
};

const Overview = () => {
  const { resources } = useConfig();
  const navigate = useNavigate();
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
      {Object.values(resources).filter((each) => !each.hidden).map((each) => (
        <Card key={each.name} variant="outlined"><CardActionArea onClick={() => navigate(`/${encodeURIComponent(each.name)}`)}>
          <CardContent><Typography sx={{ fontWeight: 600 }}>{each.label}</Typography></CardContent></CardActionArea></Card>
      ))}
    </Box>
  );
};

const Version = () => (
  <Typography variant="caption" component="div" className="app-version" sx={{ mb: 0.5, textAlign: "right", color: "text.secondary" }}>
    Admin App (genai-logic-admin) {APP_INFO.version} · {APP_INFO.commit && `${APP_INFO.commit} · `}built {APP_INFO.built}
  </Typography>
);

export const HomePage = () => {
  const { homeJS, raw } = useConfig();
  const [html, setHtml] = useState<string | null>(); // null: there is none
  useEffect(() => {
    document.title = "Home";
    if (!homeJS) return setHtml(null);
    loadHome(homeJS).then(() => setHtml((window as any).getContent?.(raw) ?? null))
      .catch((problem) => { console.warn(problem); setHtml(null); });
  }, [homeJS, raw]);
  return (
    <Box sx={{ pt: 0.5, pb: 2 }}>
      <Version /> {/* at the top: the project's page can be long */}
      {html === undefined && <LinearProgress />}
      {html === null && <Overview />}
      {/* the page's HTML is written for a light background */}
      {html && <Paper variant="outlined" className="home-content" sx={{ p: 2, borderRadius: 1, bgcolor: "#fff", color: "#222", backgroundImage: "none" }}
        dangerouslySetInnerHTML={{ __html: html }} />}
    </Box>
  );
};
