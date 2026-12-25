/*
  A list as a world map, for a resource with a country. The map is drawn from data in the build, so it needs no map
  service, key or internet connection. It places rows by country: finding a city would need a geocoding service.
*/
import { useMemo, useState } from "react";
import { Alert, Box, Chip, IconButton, LinearProgress, List, ListItemButton, ListItemText, Paper, Stack, Typography, useTheme } from "@mui/material";
import ZoomInIcon from "@mui/icons-material/ZoomIn";
import ZoomOutIcon from "@mui/icons-material/ZoomOut";
import { geoArea, geoCentroid, geoNaturalEarth1, geoPath } from "d3-geo";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import { useGetList } from "react-admin";
import { useNavigate } from "react-router-dom";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import type { Resource } from "../config/adminYaml";
import type { Row } from "../data/dataProvider";
import { nameOf } from "../fields/FieldValue";
import { isEmpty } from "../fields/kinds";
import { recordPath } from "./ParentPreview";

type Country = Feature<Polygon | MultiPolygon, { name: string }>;
const countries = (feature(world as any, (world as any).objects.countries) as any).features as Country[];

/** the map data's spelling -> what people write */
const ALSO: Record<string, string[]> = {
  "United States of America": ["usa", "us", "united states", "u.s.a.", "u.s.", "america"],
  "United Kingdom": ["uk", "u.k.", "great britain", "britain", "england", "scotland", "wales", "gb"],
  Netherlands: ["holland", "the netherlands"], Czechia: ["czech republic"], "South Korea": ["korea", "republic of korea"],
  Russia: ["russian federation"], "United Arab Emirates": ["uae"], "Côte d'Ivoire": ["ivory coast"], Turkey: ["türkiye", "turkiye"],
};
/** too small for this map's outlines: longitude, latitude */
const SMALL: Record<string, [number, number]> = { singapore: [103.8, 1.35], malta: [14.4, 35.9], "hong kong": [114.2, 22.3], bahrain: [50.6, 26], mauritius: [57.6, -20.3], monaco: [7.4, 43.7], liechtenstein: [9.5, 47.2] };

/** the middle of a country's largest part: France without Guiana, the USA without Alaska */
const middle = (country: Country): [number, number] => {
  if (country.geometry.type === "Polygon") return geoCentroid(country);
  const parts = country.geometry.coordinates.map((coordinates) => ({ type: "Polygon" as const, coordinates }));
  return geoCentroid(parts.reduce((a, b) => (geoArea(a) >= geoArea(b) ? a : b)));
};
const positions = new Map<string, [number, number]>(Object.entries(SMALL));
for (const country of countries) {
  const at = middle(country);
  for (const name of [country.properties.name, ...(ALSO[country.properties.name] ?? [])]) positions.set(name.toLowerCase(), at);
}

const WIDTH = 1000, HEIGHT = 480, MOST = 1000;
const projection = geoNaturalEarth1().fitSize([WIDTH, HEIGHT], { type: "Sphere" });
const outlines = countries.filter((each) => each.properties.name !== "Antarctica").map((each) => geoPath(projection)(each) ?? "");

const MapView = ({ resource, filter }: { resource: Resource; filter: Record<string, unknown> }) => {
  const { country, city } = resource.place!;
  const navigate = useNavigate();
  const { palette } = useTheme();
  const [chosen, choose] = useState<string>();
  const [zoom, setZoom] = useState(1);
  const { data, total = 0, error } = useGetList<Row>(resource.name, { filter, pagination: { page: 1, perPage: MOST }, sort: resource.sort });
  const { placed, missing } = useMemo(() => {
    const groups = new Map<string, Row[]>(), unplaced: Row[] = [];
    for (const row of data ?? []) {
      const name = String(row[country] ?? "").trim();
      if (positions.has(name.toLowerCase())) groups.set(name, [...(groups.get(name) ?? []), row]);
      else unplaced.push(row);
    }
    return { placed: groups, missing: unplaced };
  }, [data, country]);
  if (error) return <Alert severity="error">{(error as Error).message}</Alert>;
  if (!data) return <LinearProgress />;
  // zoom in on the chosen marker, or on the middle of them all; markers keep their size
  const points = (chosen ? [chosen] : [...placed.keys()]).map((name) => projection(positions.get(name.toLowerCase())!)!);
  const mean = (axis: 0 | 1, size: number) => {
    const at = points.length ? points.reduce((sum, point) => sum + point[axis], 0) / points.length : size / 2;
    return Math.min(Math.max(at - size / zoom / 2, 0), size - size / zoom);
  };
  const shown = chosen ? placed.get(chosen) ?? [] : [];
  return (
    <Paper variant="outlined" sx={{ borderRadius: 1, p: 2 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <Box component="svg" viewBox={`${mean(0, WIDTH)} ${mean(1, HEIGHT)} ${WIDTH / zoom} ${HEIGHT / zoom}`} role="group" aria-label={`${resource.label} map`} sx={{ flex: 1, minWidth: 0, width: 1 }}>
          {outlines.map((path, index) => <path key={index} d={path} fill={palette.action.selected} stroke={palette.background.paper} strokeWidth={0.6 / zoom} />)}
          {[...placed].map(([name, rows]) => {
            const [x, y] = projection(positions.get(name.toLowerCase())!)!;
            const pressed = name === chosen;
            const toggle = () => choose(pressed ? undefined : name);
            return (
              <g key={name} transform={`translate(${x},${y}) scale(${1 / zoom})`} role="button" tabIndex={0} aria-pressed={pressed} aria-label={`${name}: ${rows.length}`}
                style={{ cursor: "pointer" }} onClick={toggle}
                onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(); } }}>
                <title>{`${name}: ${rows.length}`}</title>
                <circle r={9 + Math.min(12, Math.sqrt(rows.length) * 2)} fill={palette.primary.main} fillOpacity={pressed ? 1 : 0.75} stroke={palette.background.paper} strokeWidth={1.5} />
                <text textAnchor="middle" dy="0.35em" fontSize={11} fontWeight={700} fill={palette.primary.contrastText}>{rows.length}</text>
              </g>
            );
          })}
        </Box>
        <Box sx={{ width: { md: 260 } }}>
          <Stack direction="row" sx={{ mb: 1 }}>
            <IconButton aria-label="Zoom in" disabled={zoom >= 8} onClick={() => setZoom(zoom * 2)}><ZoomInIcon /></IconButton>
            <IconButton aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom / 2)}><ZoomOutIcon /></IconButton>
          </Stack>
          {chosen ? <>
            <Typography sx={{ fontWeight: 600 }}>{chosen}</Typography>
            <List dense sx={{ maxHeight: 400, overflow: "auto" }}>{shown.map((row) => (
              <ListItemButton key={row.id} onClick={() => navigate(recordPath(resource.name, row.id))}>
                <ListItemText primary={nameOf(resource, row)} secondary={city ? row[city] : undefined} /></ListItemButton>))}</List>
          </> : <Typography color="textSecondary">Choose a marker to see its {resource.label} rows.</Typography>}
          {missing.length > 0 && <Chip size="small" sx={{ mt: 1 }} label={`${missing.length} not on the map`}
            title={[...new Set(missing.map((row) => (isEmpty(row[country]) ? "(no country)" : String(row[country]))))].join(", ")} />}
          {total > data.length && <Typography variant="caption" component="p">The first {data.length} of {total} rows</Typography>}
        </Box>
      </Stack>
    </Paper>
  );
};
export default MapView;
