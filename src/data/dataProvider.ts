/*
  React-admin data provider for the SAFRS JSON:API of a GenAI-Logic project.
  A record is the row's columns, plus its id, plus the joined parents under PARENTS.
*/
import { HttpError, type DataProvider } from "react-admin";
import type { AdminConfig, Resource } from "../config/adminYaml";
import { observe } from "../fields/kinds";

export const PARENTS = "__parents";
export const KEY_DELIMITER = "_"; // SAFRS joins a multi-column key with this

export type Row = Record<string, any> & { id: string };
export type GetToken = () => Promise<string | undefined>;

export interface AdminDataProvider extends DataProvider {
  /** rows for a lookup: text may match any of the target's search fields */
  lookup: (resource: string, text: string) => Promise<Row[]>;
  /** call a server method on a row (@jsonapi_rpc): POST /api/Order/1/submit */
  execute: (resource: string, id: string, method: string) => Promise<unknown>;
  /** call one of the project's own services, outside the API: /page_help/Order */
  service: (method: string, path: string, body?: unknown) => Promise<unknown>;
}

/** the message a user should see. For a rule, the server puts it in the first error's title. */
export const errorMessage = (body: any, fallback: string): string => {
  const first = Array.isArray(body?.errors) ? body.errors[0] : undefined;
  return (typeof first?.detail === "string" && first.detail) || first?.title || body?.msg || body?.message || fallback;
};

/** database errors, in the user's words: no SQL, and the field's label */
export const readable = (message: string, resource?: Resource): string => {
  const empty = message.match(/NOT NULL constraint failed: \w+\.(\w+)/i)?.[1]
    ?? message.match(/null value in column "(\w+)"/i)?.[1];
  if (empty) return `Please enter ${resource?.attributes.find((each) => each.name.toLowerCase() === empty.toLowerCase())?.label ?? empty}`;
  return message.replace(/\s*\[SQL:[\s\S]*$/, "");
};

interface Condition { name: string; op: string; val: unknown }

/** {Ready: true} equals; {ShipVia: [1, 2]} any of; {ShippedDate: null} empty; {AmountTotal: {gt: 100}} compares */
export const conditions = (filter: Record<string, any> = {}): Condition[] =>
  Object.entries(filter).filter(([name, value]) => name !== "q" && value !== undefined).flatMap(([name, value]) => {
    if (Array.isArray(value)) return [{ name, op: "in", val: value }];
    if (value && typeof value === "object") return Object.entries(value).map(([op, val]) => ({ name, op, val }));
    return [{ name, op: "eq", val: value }];
  });

/** the columns to send: those that differ from what was read */
export const changes = (data: Record<string, any>, previous: Record<string, any> = {}): Record<string, any> =>
  Object.fromEntries(Object.entries(data).filter(([name, value]) =>
    name !== "id" && name !== PARENTS && value !== undefined && value !== previous[name]));

export const createDataProvider = (config: AdminConfig, getToken: GetToken): AdminDataProvider => {
  const resourceOf = (name: string): Resource => {
    const resource = config.resources[name];
    if (!resource) throw new Error(`${name} is not in admin.yaml`);
    return resource;
  };

  const request = async (path: string, options: { method?: string; body?: unknown; signal?: AbortSignal; root?: string } = {}) => {
    const token = await getToken();
    const response = await fetch(`${options.root ?? config.apiRoot}/${path}`, {
      method: options.method ?? "GET",
      signal: options.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    let json: any;
    try { json = text ? JSON.parse(text) : undefined; } catch { json = undefined; }
    // SAFRS can answer 200 or 201 with an errors body
    if (!response.ok || json?.errors?.length) {
      const resource = config.resources[decodeURIComponent(path.split(/[/?]/)[0])];
      throw new HttpError(readable(errorMessage(json, response.statusText || `Error ${response.status}`), resource), response.status, json);
    }
    return json;
  };

  const url = (resource: string, id?: unknown) =>
    encodeURIComponent(resource) + (id === undefined ? "" : `/${encodeURIComponent(String(id))}`);

  const rowsOf = (resource: Resource, json: any): Row[] => {
    const included = new Map<string, any>((json.included ?? []).map((each: any) => [`${each.type}:${each.id}`, each]));
    const items = Array.isArray(json.data) ? json.data : json.data ? [json.data] : [];
    return items.map((item: any) => {
      const parents: Record<string, Row> = {};
      for (const parent of resource.parents) {
        const link = item.relationships?.[parent.name]?.data;
        const found = link && !Array.isArray(link) && included.get(`${link.type}:${link.id}`);
        if (found) parents[parent.name] = { ...found.attributes, id: String(found.id) };
      }
      observe(resource.name, item.attributes);
      return { ...item.attributes, id: String(item.id), [PARENTS]: parents };
    });
  };

  const read = async (name: string, options: {
    where: Condition[]; page?: number; perPage?: number; sort?: { field: string; order: string }; signal?: AbortSignal;
  }) => {
    const resource = resourceOf(name);
    const { page = 1, perPage = 25, sort = resource.sort } = options;
    const query = new URLSearchParams({
      "page[offset]": String((page - 1) * perPage),
      "page[limit]": String(perPage),
      sort: `${sort.order === "DESC" ? "-" : ""}${sort.field}`,
    });
    if (resource.parents.length) query.set("include", resource.parents.map((parent) => parent.name).join(","));
    if (options.where.length) query.set("filter", JSON.stringify(options.where)); // the server ANDs these
    const json = await request(`${url(name)}?${query}`, { signal: options.signal });
    const data = rowsOf(resource, json);
    return { data, total: Number(json.meta?.total ?? json.meta?.count ?? data.length) };
  };

  const searchConditions = (name: string, text: unknown): Condition[] => {
    if (!text) return [];
    const resource = resourceOf(name);
    const searched = resource.attributes.filter((each) => each.search);
    const columns = searched.length ? searched.map((each) => each.name) : [resource.userKey];
    return columns.map((column) => ({ name: column, op: "ilike", val: `%${text}%` }));
  };

  const getOne = async (name: string, id: unknown, signal?: AbortSignal): Promise<Row> => {
    const resource = resourceOf(name);
    const include = resource.parents.map((parent) => parent.name).join(",");
    const json = await request(`${url(name, id)}?include=${include}`, { signal });
    const [row] = rowsOf(resource, json);
    if (!row) throw new HttpError(`${resource.label} ${id} was not found`, 404);
    return row;
  };

  const write = async (name: string, attributes: Record<string, any>, id?: unknown, typedId?: unknown): Promise<Row> => {
    const resource = resourceOf(name);
    const rowId = id ?? typedId; // adding: a key you typed goes here, or the server makes one up
    const json = await request(url(name, id), {
      method: id === undefined ? "POST" : "PATCH",
      body: { data: { type: resource.type, ...(rowId == null || rowId === "" ? {} : { id: String(rowId) }), attributes } },
    });
    return rowsOf(resource, json)[0];
  };

  const remove = (name: string, id: unknown) => request(url(name, id), { method: "DELETE" });

  const provider = {
    getList: (name: string, params: any) => read(name, {
      where: [...conditions(params.filter), ...searchConditions(name, params.filter?.q)],
      page: params.pagination?.page, perPage: params.pagination?.perPage, sort: params.sort, signal: params.signal,
    }),

    getOne: async (name: string, params: any) => ({ data: await getOne(name, params.id, params.signal) }),

    // one request each: SAFRS cannot filter multi-column keys by a list of ids
    getMany: async (name: string, params: any) =>
      ({ data: await Promise.all(params.ids.map((id: unknown) => getOne(name, id, params.signal))) }),

    /** a record page's child rows. target is the child's foreign key; meta.fks has its columns, when there are several */
    getManyReference: (name: string, params: any) => {
      const fks: string[] = params.meta?.fks ?? [params.target];
      const keys = fks.length > 1 ? String(params.id).split(KEY_DELIMITER) : [params.id];
      return read(name, {
        where: [...fks.map((fk, index) => ({ name: fk, op: "eq", val: keys[index] })), ...conditions(params.filter)],
        page: params.pagination?.page, perPage: params.pagination?.perPage, sort: params.sort, signal: params.signal,
      });
    },

    create: async (name: string, params: any) => ({ data: await write(name, changes(params.data), undefined, params.data.id) }),

    update: async (name: string, params: any) => {
      const changed = changes(params.data, params.previousData);
      // optimistic locking: when the server sent a checksum, return it, so a row changed by someone else is refused
      const checksum = params.previousData?.S_CheckSum;
      return { data: await write(name, checksum ? { ...changed, S_CheckSum: checksum } : changed, params.id) };
    },

    updateMany: async (name: string, params: any) => {
      for (const id of params.ids) await write(name, params.data, id);
      return { data: params.ids };
    },

    delete: async (name: string, params: any) => {
      await remove(name, params.id);
      return { data: params.previousData ?? { id: params.id } };
    },

    deleteMany: async (name: string, params: any) => {
      for (const id of params.ids) await remove(name, id);
      return { data: params.ids };
    },

    lookup: async (name: string, text: string) => {
      // one request per search field, merged: a single request would need the text in ALL of them
      const searches = text ? searchConditions(name, text).map((each) => [each]) : [[]];
      const resource = resourceOf(name);
      const sort = { field: resource.userKey, order: "ASC" };
      const found = await Promise.all(searches.map((where) => read(name, { where, perPage: 25, sort })));
      const rows = new Map(found.flatMap((each) => each.data).map((row) => [row.id, row]));
      return [...rows.values()];
    },

    execute: (name: string, id: string, method: string) =>
      request(`${url(name, id)}/${encodeURIComponent(method)}`, { method: "POST", body: {} }),
    service: (method: string, path: string, body?: unknown) => request(path.replace(/^\//, ""), { method, body, root: "" }),
  };
  return provider as unknown as AdminDataProvider;
};
