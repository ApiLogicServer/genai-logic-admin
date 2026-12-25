/* Color themes, with SRA's names (admin.yaml settings.style_guide.admin_theme). Each has a light and a dark version. */
import { defaultDarkTheme, defaultLightTheme, houseDarkTheme, houseLightTheme, nanoDarkTheme, nanoLightTheme,
  radiantDarkTheme, radiantLightTheme, type RaThemeOptions } from "react-admin";
import { deepmerge } from "@mui/utils";

export interface AppTheme { label: string; light: RaThemeOptions; dark: RaThemeOptions }

const brand = (label: string, main: string, bar: string, onDark: string): AppTheme => {
  const make = (base: RaThemeOptions, dark: boolean): RaThemeOptions => deepmerge(base, {
    palette: {
      primary: { main: dark ? onDark : main },
      secondary: { main: bar, contrastText: "#fff" }, // react-admin's top bar
      ...(dark ? {} : { background: { default: "#f5f7f6", paper: "#ffffff" } }),
    },
    shape: { borderRadius: 8 },
    typography: { fontFamily: 'Inter, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', button: { textTransform: "none", fontWeight: 600 } },
    sidebar: { width: 220, closedWidth: 50 },
    components: { MuiButton: { defaultProps: { disableElevation: true } } },
  } as any);
  return { label, light: make(defaultLightTheme, false), dark: make(defaultDarkTheme, true) };
};

export const THEMES: Record<string, AppTheme> = {
  forest: brand("Forest", "#1a7f45", "#004225", "#6fcf97"),
  violet: brand("Violet", "#4d148c", "#4d148c", "#c3a2f0"),
  indigo: brand("Indigo", "#3f51b5", "#2c3a8c", "#9fa8da"),
  nano: { label: "Nano", light: nanoLightTheme, dark: nanoDarkTheme },
  radiant: { label: "Radiant", light: radiantLightTheme, dark: radiantDarkTheme },
  house: { label: "House", light: houseLightTheme, dark: houseDarkTheme },
};

/** the theme when admin.yaml names none, or an unknown one */
export const DEFAULT_THEME = "violet";

export const themeNamed = (name?: string): AppTheme =>
  THEMES[(name ?? "").trim().toLowerCase().replace(/theme$/, "")] ?? THEMES[DEFAULT_THEME];
