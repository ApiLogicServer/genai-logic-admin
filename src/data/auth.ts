/*
  Login: none, SQL (admin.yaml authentication.endpoint) or Keycloak (authentication.keycloak).
  The server fills in that section, so the app follows the project's security setting.
*/
import type { AuthProvider } from "react-admin";
import type { AdminConfig } from "../config/adminYaml";
import type { GetToken } from "./dataProvider";

export interface Auth { authProvider?: AuthProvider; getToken: GetToken; usesKeycloak: boolean }

/** projects often share an address (localhost:5656). The key names the project, so one never uses another's login. */
const storageKey = (config: AdminConfig) => {
  let hash = 0;
  for (const letter of config.apiRoot + Object.keys(config.resources).join()) hash = (hash * 31 + letter.charCodeAt(0)) | 0;
  return `genai-logic-admin.login.${(hash >>> 0).toString(36)}`;
};

// a session that has ended means "log in again". Not 403: that is one refused request, and its message matters.
const sessionEnded = (error: any) => error?.status === 401 || error?.status === 422;

const sqlAuth = (config: AdminConfig, endpoint: string): Auth => {
  const key = storageKey(config);
  const read = (): { token: string; user: string } | undefined => {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; } catch { return undefined; }
  };
  return {
    usesKeycloak: false,
    getToken: async () => read()?.token,
    authProvider: {
      login: async ({ username, password }: { username: string; password: string }) => {
        const response = await fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
        });
        const body = await response.json().catch(() => undefined);
        if (!response.ok || !body?.access_token) throw new Error("That user name and password did not match.");
        localStorage.setItem(key, JSON.stringify({ token: body.access_token, user: username }));
      },
      logout: async () => { localStorage.removeItem(key); },
      checkAuth: async () => { if (!read()) throw new Error("Please log in"); },
      checkError: async (error) => { if (sessionEnded(error)) { localStorage.removeItem(key); throw error; } },
      getIdentity: async () => ({ id: read()?.user ?? "", fullName: read()?.user ?? "" }),
      getPermissions: async () => undefined,
    },
  };
};

const keycloakAuth = async (settings: { url: string; realm: string; clientId: string }): Promise<Auth> => {
  const { default: Keycloak } = await import("keycloak-js");
  const keycloak = new Keycloak(settings);
  // responseMode query: the default puts its answer after #, where this app keeps its page address
  await keycloak.init({ onLoad: "login-required", responseMode: "query", checkLoginIframe: false, pkceMethod: "S256" });
  const name = () => String(keycloak.tokenParsed?.preferred_username ?? keycloak.tokenParsed?.sub ?? "");
  return {
    usesKeycloak: true,
    getToken: async () => {
      try { await keycloak.updateToken(30); } catch { await keycloak.login(); }
      return keycloak.token;
    },
    authProvider: {
      login: async () => { await keycloak.login(); },
      logout: async () => {
        if (keycloak.authenticated) await keycloak.logout({ redirectUri: window.location.origin + window.location.pathname });
      },
      checkAuth: async () => { if (!keycloak.authenticated) await keycloak.login(); },
      checkError: async (error) => { if (sessionEnded(error)) await keycloak.login(); },
      getIdentity: async () => ({ id: name(), fullName: name() }),
      getPermissions: async () => undefined,
    },
  };
};

export const createAuth = async (config: AdminConfig): Promise<Auth> => {
  const { keycloak, endpoint } = config.authentication ?? {};
  if (keycloak) return keycloakAuth(keycloak);
  if (endpoint) return sqlAuth(config, endpoint);
  return { getToken: async () => undefined, usesKeycloak: false };
};
