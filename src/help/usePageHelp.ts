/*
  A page's help and suggestions, from the project's server (api/api_discovery/page_help.py). A project created before that
  service has none of it: then the page shows admin.yaml's info_list and info_show, as before.
*/
import { useQuery } from "@tanstack/react-query";
import { useStore } from "react-admin";
import { useLocation } from "react-router-dom";
import { useAdminData, useConfig } from "../config/context";
import type { Resource } from "../config/adminYaml";

export type Page = "list" | "record";
export interface Target { resource: Resource; page: Page }
export interface PageHelp {
  exists: boolean; version: string; pages: Record<Page, string>;
  editing: boolean; // is this a development server, with editing on?
  can_edit?: boolean; uncommitted?: number | null;
}
export interface Suggestion {
  id: string; page: Page; suggestion: string; created_by: string; created_on: string; status: string;
  response?: string; decided_by?: string; decided_on?: string; version: string;
}
export interface Suggestions { suggestions: Suggestion[]; can_decide: boolean }

/** the page in the address: /Order is the list, /Order/12/show is a record */
export const useTarget = (): Target | undefined => {
  const { resources } = useConfig();
  const [, name, rest] = useLocation().pathname.split("/");
  const resource = resources[decodeURIComponent(name ?? "")];
  return resource && { resource, page: rest ? "record" : "list" };
};

/** is the panel open? Until someone opens or closes it, it opens by itself only where there is help to read */
export const usePanelOpen = (target?: Target): [boolean, (open: boolean) => void] => {
  const { showInfo, help } = useConfig();
  const [chosen, choose] = useStore<boolean | undefined>("showInfo", undefined);
  const hasHelp = !!target && !!(help?.pages[target.resource.name]?.includes(target.page) || yamlHelp(target));
  return [chosen ?? (showInfo && hasHelp), choose];
};

export const helpKey = (target?: Target) => ["page_help", target?.resource.name];
export const suggestionsKey = (target?: Target) => ["page_suggestions", target?.resource.name];

export const usePageHelp = (target?: Target) => {
  const data = useAdminData();
  const config = useConfig();
  return useQuery<PageHelp | null>({
    queryKey: helpKey(target), enabled: !!target && !!config.help, retry: false, staleTime: 30_000,
    queryFn: () => data.service("GET", `/page_help/${encodeURIComponent(target!.resource.name)}`).then((found: any) => found?.pages ? found : null, () => null),
  });
};

/** does this page have a panel? Known from the start, so the panel never appears late */
export const useHasPanel = (target?: Target): boolean => {
  const { help } = useConfig();
  return !!target && !!(help?.editing || help?.pages[target.resource.name]?.includes(target.page) || yamlHelp(target));
};

/** help written in admin.yaml. It is HTML, and trusted: the project's developer writes it */
export const yamlHelp = ({ resource, page }: Target) => (page === "list" ? resource.infoList : resource.infoShow);
