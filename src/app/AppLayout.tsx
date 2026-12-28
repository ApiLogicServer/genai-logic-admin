import { useEffect, useState, type ReactNode } from "react";
import { Box, Dialog, DialogContent, DialogTitle, Divider, ListItemIcon, ListItemText, MenuItem, TextField, Typography } from "@mui/material";
import AppsIcon from "@mui/icons-material/AppsOutlined";
import FilterIcon from "@mui/icons-material/FilterAlt";
import HomeIcon from "@mui/icons-material/HomeOutlined";
import PaletteIcon from "@mui/icons-material/PaletteOutlined";
import TableIcon from "@mui/icons-material/TableRowsOutlined";
import { AppBar, Layout, Logout, Menu, TitlePortal, UserMenu, useStore } from "react-admin";
import { useLocation } from "react-router-dom";
import { appNameFor, loadApps } from "../config/adminYaml";
import { useConfig } from "../config/context";
import { HelpPanel } from "../help/HelpPanel";
import { PreviewProvider } from "../pages/ParentPreview";
import { DEFAULT_THEME, THEMES } from "./themes";
import { APP_INFO } from "./version";

export const THEME_KEY = "colorTheme"; // the user's own choice; "" follows the project

const Settings = ({ close }: { close: () => void }) => {
  const { theme } = useConfig();
  const [chosen, choose] = useStore<string>(THEME_KEY, "");
  return (
    <Dialog open onClose={close} maxWidth="xs" fullWidth>
      <DialogTitle>UI Settings</DialogTitle>
      <DialogContent>
        <TextField variant="outlined" select fullWidth label="Color theme" value={chosen} onChange={(event) => choose(event.target.value)} sx={{ mt: 1 }}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Project default ({theme ?? DEFAULT_THEME})</MenuItem>
          {Object.entries(THEMES).map(([name, each]) => <MenuItem key={name} value={name}>{each.label}</MenuItem>)}
        </TextField>
      </DialogContent>
    </Dialog>
  );
};

const AppMenuBar = () => {
  const { authentication } = useConfig();
  const [open, setOpen] = useState(false);
  const [apps, setApps] = useState<string[]>([]);
  useEffect(() => { loadApps().then(setApps); }, []);
  const here = appNameFor(window.location.pathname);
  return <>
    <AppBar userMenu={<UserMenu>
      <MenuItem onClick={() => setOpen(true)}><ListItemIcon><PaletteIcon fontSize="small" /></ListItemIcon><ListItemText>UI Settings</ListItemText></MenuItem>
      {apps.length > 1 && <Divider />}
      {apps.length > 1 && apps.map((each) => (
        <MenuItem key={each} component="a" href={`/admin/${encodeURIComponent(each)}`} selected={each === here} aria-current={each === here ? "page" : undefined}>
          <ListItemIcon><AppsIcon fontSize="small" /></ListItemIcon><ListItemText>{each}</ListItemText>
        </MenuItem>
      ))}
      {authentication && <Divider />}
      {authentication && <Logout />}
      <Divider />
      <Typography component="li" role="note" variant="caption" className="app-version-menu" sx={{ display: "block", px: 2, py: 0.5, color: "text.secondary" }}>
        Admin App (gla) {APP_INFO.version}<br />{APP_INFO.commit && <>{APP_INFO.commit}<br /></>}Built {APP_INFO.built}
      </Typography>
    </UserMenu>}>
      <TitlePortal /><Box sx={{ flex: 1 }} />
    </AppBar>
    {open && <Settings close={() => setOpen(false)} />}
  </>;
};

const pathFor = (name: string, filter?: Record<string, unknown>) => {
  // the address holds the list's state, so a menu filter is just an address. Without a filter, clear the last one.
  const query = new URLSearchParams({ filter: JSON.stringify(filter ?? {}), page: "1" });
  return `/${encodeURIComponent(name)}?${query}`;
};

const AppMenu = () => {
  const { resources } = useConfig();
  const { pathname, search } = useLocation();
  const current = new URLSearchParams(search).get("filter");
  return (
    <Menu sx={{ pb: 4 }}>
      <Menu.Item to="/" primaryText="Home" leftIcon={<HomeIcon />} />
      {Object.values(resources).filter((each) => !each.hidden).flatMap((each) => {
        const here = pathname.split("/")[1] === encodeURIComponent(each.name);
        const filtered = each.menuFilters.find((one) => here && JSON.stringify(one.filter) === current);
        const mark = (on: boolean) => ({ selected: on, className: on ? "RaMenuItemLink-active" : undefined });
        return [
          <Menu.Item key={each.name} to={pathFor(each.name)} primaryText={each.label} leftIcon={<TableIcon />} {...mark(here && !filtered)} />,
          ...each.menuFilters.map((one) => (
            <Menu.Item key={`${each.name}.${one.label}`} to={pathFor(each.name, one.filter)} primaryText={one.label}
              leftIcon={<FilterIcon fontSize="small" />} sx={{ pl: 3.5, fontSize: 14 }} {...mark(filtered === one)} />
          )),
        ];
      })}
    </Menu>
  );
};

// minWidth: react-admin's layout is otherwise as wide as its content, so a wide grid pushes the buttons off screen
export const AppLayout = ({ children }: { children?: ReactNode }) => (
  <Layout appBar={AppMenuBar} menu={AppMenu} sx={{ minWidth: 0, "& .RaLayout-content": { px: { xs: 1, sm: 3 }, minWidth: 0 } }}>
    <PreviewProvider>
      <Box sx={{ display: "flex", alignItems: "flex-start" }}><Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box><HelpPanel /></Box>
    </PreviewProvider>
  </Layout>
);
