/*
  admin.yaml, parsed and put in one shape for the rest of the app.
  The format is SRA's, unchanged. Two optional additions: `menu_filters` on a resource, and `readonly` on an attribute.
*/
import { load } from "js-yaml";

export interface Relationship {
  name: string;
  label: string;
  direction: "tomany" | "toone";
  fks: string[];
  resource: string; // the other resource's name
}

export interface Attribute {
  name: string;
  label: string;
  type?: string; // lower case
  info?: string;
  required: boolean;
  readonly: boolean;
  search: boolean;
  sort?: "ASC" | "DESC";
  showWhen?: string;
  hideInList: boolean;
  hideInForm: boolean;
  lookup?: Relationship; // this attribute is a foreign key: edit it with a lookup, show it as a join
}

export interface Action { name: string; label: string; showWhen?: string; set?: Record<string, unknown> }

export interface MenuFilter { label: string; filter: Record<string, unknown> }

export interface Resource {
  name: string;
  type: string;
  label: string;
  userKey: string;
  hidden: boolean;
  attributes: Attribute[];
  image?: string; // its first image attribute: the picture on its cards
  tree?: Relationship; // its children of the same resource (a Department's Departments): the list can show a tree
  place?: { country: string; city?: string }; // where its rows are: the list can show a map
  children: Relationship[]; // to-many: the tabs on a record page
  parents: Relationship[]; // to-one: joins and lookups
  actions: Action[];
  menuFilters: MenuFilter[];
  infoList?: string;
  infoShow?: string;
  maxListColumns: number;
  sort: { field: string; order: "ASC" | "DESC" };
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface AdminConfig {
  apiRoot: string;
  authentication?: {
    endpoint?: string;
    keycloak?: { url: string; realm: string; clientId: string };
  };
  resources: Record<string, Resource>;
  homeJS?: string;
  theme?: string;
  showInfo: boolean;
  help?: { editing: boolean; pages: Record<string, string[]> }; // from the server: may help be edited, and which pages have a help file
  raw: any; // home.js receives this, as it does from SRA
}

const isObject = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const isTrue = (value: unknown) => value === true || String(value).toLowerCase() === "true";

/** "ContactName" and "contact_name" -> "Contact Name" */
export const humanize = (name: string): string => {
  const words = name.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").trim();
  return words.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
};

/** generated labels look like " Company Name*": the space and star only mark the key field */
const cleanLabel = (label: unknown): string | undefined =>
  label === undefined || label === null ? undefined : String(label).trim().replace(/\s*\*$/, "") || undefined;

const asRelationship = (raw: any, name: string): Relationship | undefined => {
  const resource = raw?.resource ?? raw?.target;
  if (!raw?.direction || !resource || !Array.isArray(raw.fks) || !raw.fks.length) return undefined;
  return {
    name, resource,
    label: cleanLabel(raw.label) ?? humanize(name.replace(/List$/, "")),
    direction: raw.direction === "toone" ? "toone" : "tomany",
    fks: raw.fks.map(String),
  };
};

/** tab_groups is a list; in older files, a map. `relationships` is an older name for it. */
const relationshipsOf = (raw: any): Relationship[] => {
  const found = new Map<string, Relationship>();
  for (const group of [raw.relationships, raw.tab_groups]) {
    const entries: [string, any][] = Array.isArray(group)
      ? group.map((each) => [String(each?.name), each])
      : Object.entries(group ?? {});
    for (const [name, each] of entries) {
      const relationship = asRelationship(each, name);
      if (relationship) found.set(name, relationship);
    }
  }
  return [...found.values()];
};

/** an attribute is {name, ...}; in older files, {CompanyName: {label, ...}} or just a name */
const rawAttribute = (raw: any): any => {
  if (typeof raw === "string") return { name: raw };
  if (!isObject(raw)) return undefined;
  if (raw.name) return raw;
  const [name, rest] = Object.entries(raw)[0] ?? [];
  if (!name) return undefined;
  return { name, ...(Array.isArray(rest) ? Object.assign({}, ...rest) : rest) };
};

const asAttribute = (raw: any, parents: Relationship[]): Attribute => {
  // with a multi-column key, the first column gets the lookup, and choosing a row sets them all
  const lookup = parents.find((parent) => parent.fks[0] === raw.name);
  // CustomerId is better called Customer; fulfillment_status already has a good name
  const namedForParent = lookup && lookup.fks.length === 1 && /id$/i.test(raw.name);
  return {
    name: String(raw.name),
    label: cleanLabel(raw.label) ?? (namedForParent ? lookup.label : humanize(String(raw.name))),
    type: raw.type ? String(raw.type).toLowerCase() : undefined,
    info: raw.info,
    required: isTrue(raw.required),
    readonly: isTrue(raw.readonly),
    search: !!raw.search,
    sort: raw.sort ? (raw.sort === "DESC" ? "DESC" : "ASC") : undefined,
    showWhen: raw.show_when === undefined ? undefined : String(raw.show_when),
    hideInList: raw.hidden === true || raw.hidden === "list" || isTrue(raw.hide_list),
    hideInForm: raw.hidden === true || isTrue(raw.hide_edit),
    lookup,
  };
};

const asResource = (name: string, raw: any, known: Set<string>, defaultColumns: number): Resource => {
  const relationships = relationshipsOf(raw).filter((each) => known.has(each.resource));
  const parents = relationships.filter((each) => each.direction === "toone");
  const rawAttributes = Array.isArray(raw.attributes) ? raw.attributes : raw.columns ?? [];
  const attributes: Attribute[] = rawAttributes.map(rawAttribute).filter(Boolean)
    .map((each: any) => asAttribute(each, parents));
  const sorted = attributes.find((each) => each.sort);
  const buttonHidden = (button: string) =>
    Array.isArray(raw.buttons) && raw.buttons.some((each: any) => each?.name === button && each.hidden);
  const children = relationships.filter((each) => each.direction === "tomany");
  const named = (wanted: string) => attributes.find((each) => each.name.toLowerCase() === wanted)?.name;
  const country = named("country");
  return {
    name,
    image: attributes.find((each) => each.type === "image")?.name,
    tree: children.find((each) => each.resource === name && each.fks.length === 1),
    place: country && !parents.length ? { country, city: named("city") } : undefined,
    type: raw.type ?? name,
    label: cleanLabel(raw.label) ?? humanize(name),
    userKey: raw.user_key ?? "id",
    hidden: !!raw.hidden,
    attributes,
    parents,
    children,
    actions: (Array.isArray(raw.actions) ? raw.actions : []).filter((each: any) => each?.name).map((each: any) => ({
      name: each.name,
      label: each.label ?? humanize(each.name),
      showWhen: each.show_when === undefined ? undefined : String(each.show_when),
      set: isObject(each.set) ? each.set : undefined,
    })),
    menuFilters: (Array.isArray(raw.menu_filters) ? raw.menu_filters : [])
      .filter((each: any) => each?.label && isObject(each.filter)),
    infoList: raw.info_list,
    infoShow: raw.info_show,
    maxListColumns: Number(raw.max_list_columns ?? defaultColumns),
    sort: { field: sorted?.name ?? "id", order: sorted?.sort ?? "ASC" },
    canCreate: raw.create !== false,
    canEdit: raw.edit !== false && !buttonHidden("edit"),
    canDelete: raw.delete !== false && !buttonHidden("delete"),
  };
};

/** can this be typed in? Not the key of a row that exists: changing it would make it another row */
export const isEditable = (attribute: Attribute, inserting: boolean): boolean =>
  !attribute.readonly && (inserting || attribute.name.toLowerCase() !== "id");

export const parseAdminYaml = (text: string): AdminConfig => {
  const raw = load(text) as any;
  if (!isObject(raw)) throw new Error("the file is empty, or is not a map");
  if (!raw.api_root) throw new Error("api_root is missing");
  const rawResources: [string, any][] = Object.entries(raw.resources ?? {}).filter(([, each]) => isObject(each)) as any;
  rawResources.sort(([, a], [, b]) => (b.order || 0) - (a.order || 0));
  const known = new Set(rawResources.map(([name]) => name));
  const defaultColumns = Number(raw.settings?.max_list_columns) || 8;
  return {
    apiRoot: String(raw.api_root).replace(/\/$/, ""),
    authentication: isObject(raw.authentication) ? raw.authentication : undefined,
    resources: Object.fromEntries(rawResources.map(([name, each]) => [name, asResource(name, each, known, defaultColumns)])),
    homeJS: raw.settings?.HomeJS,
    theme: raw.settings?.style_guide?.admin_theme,
    showInfo: isTrue(raw.info_toggle_checked),
    raw,
  };
};

/** each ui/admin/<name>.yaml is an app, at /admin/<name>. /admin-app/... is admin.yaml */
export const appNameFor = (pathname: string): string => pathname.match(/^\/admin\/([^/]+)/)?.[1].replace(/\.yaml$/, "") ?? "admin";
export const yamlUrlFor = (pathname: string): string => `/ui/admin/${appNameFor(pathname)}.yaml`;

/** the project's apps, by name. None if the project's server is too old to say */
export const loadApps = async (): Promise<string[]> => {
  try {
    const response = await fetch("/admin_apps", { cache: "no-store" });
    const apps = response.ok ? await response.json() : [];
    return Array.isArray(apps) ? apps : [];
  } catch { return []; }
};

export class NoSuchApp extends Error {
  constructor(readonly app: string, readonly apps: string[]) {
    super(`There is no app named ${app}: this project has no ui/admin/${app}.yaml`);
    this.name = "NoSuchApp";
  }
}

export const loadAdminConfig = async (): Promise<AdminConfig> => {
  const url = yamlUrlFor(window.location.pathname);
  const response = await fetch(url, { cache: "no-store" }); // always the current file: nothing to go stale
  if (response.status === 404) throw new NoSuchApp(decodeURIComponent(appNameFor(window.location.pathname)), await loadApps());
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  const config = parseAdminYaml(await response.text());
  // known before the first page is drawn: a panel that appears later moves everything under the user's mouse
  try {
    const help = await fetch("/page_help", { cache: "no-store" });
    const found = help.ok ? await help.json() : undefined;
    if (found?.pages) config.help = found;
  } catch { /* a project without this service */ }
  return config;
};
