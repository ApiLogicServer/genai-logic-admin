/*
  What kind of value a field holds, so it gets the right input and format.
  admin.yaml's `type` decides. Most generated files give a type for only a few columns, so for the rest the app
  learns it from the values it reads (a column stays text as soon as one value does not fit).
*/
import type { Attribute } from "../config/adminYaml";

export type Kind = "text" | "textarea" | "number" | "decimal" | "boolean" | "date" | "datetime" | "password" | "image" | "link";

const DECLARED: Record<string, Kind> = {
  textarea: "textarea", code: "textarea", json: "textarea", number: "number", integer: "number", int: "number",
  decimal: "decimal", numeric: "decimal", float: "decimal", boolean: "boolean", bool: "boolean", date: "date",
  datetime: "datetime", timestamp: "datetime", password: "password", image: "image", link: "link", url: "link",
};

/** "address": a web address that may or may not be an image. It is shown as text, unless others in the column are images */
type Learned = Kind | "address";
const learned = new Map<string, Learned>();

/** an address this page can load: a name such as "davolio.jpg" is not enough */
const IMAGE = /^(data:image\/|(https?:\/\/|\/)[^\s?#]*\.(jpe?g|png|gif|svg|webp)([?#]\S*)?$)/i;

const ADDRESS = /^(https?:\/\/|\/)\S+$/i;

const kindOfValue = (value: unknown): Learned => {
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value)) return "date";
  if (typeof value === "string" && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(value)) return "datetime";
  if (typeof value === "string" && IMAGE.test(value)) return "image";
  if (typeof value === "string" && ADDRESS.test(value)) return "address";
  return "text";
};

const both = (one: Learned, other: Learned): Learned => one === other ? one
  : [one, other].every((each) => each === "image" || each === "address") ? "image" : "text";

export const observe = (resource: string, attributes: Record<string, unknown> = {}) => {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === "") continue;
    const key = `${resource}.${name}`, kind = kindOfValue(value), before = learned.get(key);
    learned.set(key, before ? both(before, kind) : kind);
  }
};

export const kindOf = (resource: string, attribute: Attribute): Kind => {
  const found = learned.get(`${resource}.${attribute.name}`) ?? "text";
  return (attribute.type && DECLARED[attribute.type]) || (found === "address" ? "text" : found);
};

export const isNumeric = (kind: Kind) => kind === "number" || kind === "decimal";
export const isEmpty = (value: unknown) => value === null || value === undefined || value === "";

/** what an input holds (text) -> what the server gets */
export const toServer = (kind: Kind, value: unknown): unknown => {
  if (value === "") return null;
  if (isNumeric(kind) && typeof value === "string") {
    const number = Number(value);
    return Number.isNaN(number) ? value : number;
  }
  return value;
};

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6, useGrouping: false });
const decimal = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export const format = (kind: Kind, value: unknown): string => {
  if (isEmpty(value)) return "";
  if (kind === "decimal" && !Number.isNaN(Number(value))) return decimal.format(Number(value));
  if (kind === "number" && typeof value === "number") return number.format(value);
  if (kind === "boolean") return value ? "Yes" : "No";
  if (kind === "password") return "••••••";
  if (kind === "date" || kind === "datetime") {
    const text = String(value).replace(" ", "T");
    const parsed = new Date(text.length === 10 ? `${text}T00:00` : text); // a date alone is local, not UTC midnight
    if (Number.isNaN(parsed.getTime())) return String(value);
    return (kind === "date" ? date : dateTime).format(parsed);
  }
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};
