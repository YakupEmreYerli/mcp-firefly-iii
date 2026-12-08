/** Parameter shaping for `firefly-cli`: turn what a caller typed into what the
 * operation's schema expects, where there is exactly one way to read it.
 *
 * Every rule here is a rewrite with a single meaning. Where a guess could mean
 * two things the parameters are left alone and the schema refuses them with its
 * own message. The MCP tools do not use this module: a model there sends JSON
 * against the published schema, a person or agent in a shell types key=value.
 */
import { localToday } from "./period.js";

export type JsonSchema = {
  type?: string;
  enum?: unknown[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  required?: string[];
  minimum?: number;
};

export class ParamsError extends Error {}

type Params = Record<string, unknown>;

function isRecord(value: unknown): value is Params {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A top-level property that holds the operation's body: an object
 * (`bill_update`) or a list of objects (`transactions`). */
type Container = { name: string; kind: "object" | "array"; fields: Record<string, JsonSchema> };

function soleContainer(schema: JsonSchema, singleSplit: boolean): Container | undefined {
  const out: Container[] = [];
  for (const [name, field] of Object.entries(schema.properties ?? {})) {
    if (field.type === "object" && field.properties) {
      out.push({ name, kind: "object", fields: field.properties });
    } else if (singleSplit && name === "transactions" && field.type === "array" &&
      field.items?.type === "object" && field.items.properties) {
      out.push({ name, kind: "array", fields: field.items.properties });
    }
  }
  return out.length === 1 ? out[0] : undefined;
}

/** The one container that declares `key`, if exactly one does. */
function containerFor(schema: JsonSchema, key: string, container: Container | undefined): Container | undefined {
  if (schema.properties && Object.hasOwn(schema.properties, key)) return undefined;
  return container && Object.hasOwn(container.fields, key) ? container : undefined;
}

function typed(raw: string, field: JsonSchema | undefined): unknown {
  if (field?.type === "string" || field === undefined) return raw;
  if (field.type === "array" && field.items?.type === "string" && !raw.trimStart().startsWith("[")) {
    return raw === "" ? [] : raw.split(",").map((item) => item.trim());
  }
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function setParam(params: Params, key: string, value: unknown, container?: Container): void {
  if (!container) {
    params[key] = value;
    return;
  }
  const current = params[container.name];
  const body = container.kind === "array"
    ? Array.isArray(current) && current.length === 1 ? current[0] : undefined
    : current;
  if (Object.hasOwn(params, container.name) && !isRecord(body)) {
    const expected = container.kind === "array" ? "an array with one object. For multiple splits, use --params with each split specified." : "an object.";
    throw new ParamsError(`Can't combine "${key}" with ${container.name}. Expected ${expected}`);
  }
  const updated = { ...(isRecord(body) ? body : {}), [key]: value };
  params[container.name] = container.kind === "array" ? [updated] : updated;
}

/** Merge JSON and schema-typed key=value pairs, including fields in a wrapper.
 * Flat transaction fields describe a single split. The JSON array form can
 * explicitly describe any number of splits.
 */
export function coerceParams(pairs: readonly string[], schema: JsonSchema, base: Params = {}, singleSplit = false): Params {
  const params: Params = Object.create(null) as Params;
  const wrapper = soleContainer(schema, singleSplit);
  // Explicit wrappers can go anywhere in the input JSON object. Load them
  // first and then apply any flat fields, followed by the shell overrides.
  for (const [key, value] of Object.entries(base)) {
    if (!containerFor(schema, key, wrapper)) params[key] = value;
  }
  for (const [key, value] of Object.entries(base)) {
    const container = containerFor(schema, key, wrapper);
    if (container) setParam(params, key, value, container);
  }
  for (const pair of pairs) {
    const at = pair.indexOf("=");
    if (at <= 0) throw new ParamsError(`Expected key=value, got "${pair}".`);
    const key = pair.slice(0, at);
    const raw = pair.slice(at + 1);
    const [outer, inner, ...rest] = key.split(".");
    const dotted = inner && rest.length === 0 && wrapper?.kind === "object" && wrapper.name === outer;
    const container = dotted ? wrapper : containerFor(schema, key, wrapper);
    const field = dotted ? inner : key;
    const fields = container?.fields ?? schema.properties;
    setParam(params, field, typed(raw, fields && Object.hasOwn(fields, field) ? fields[field] : undefined), container);
  }
  return params;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `start` alone means "from then until today"; `end` alone means nothing.
 *
 * Firefly answers a lone `start` with a 422 about the order of the dates, which
 * names neither the missing field nor the fix. A missing `end` has one reading,
 * today. A missing `start` has none — the beginning of the ledger? of the
 * month? — so it is refused with the forms that work.
 */
export function defaultDateRange(params: Params, schema: JsonSchema, today = localToday()): Params {
  const props = schema.properties ?? {};
  if (props.start === undefined || props.end === undefined || params.period !== undefined) return params;
  const { start, end } = params;
  if (end !== undefined && start === undefined) {
    throw new ParamsError(
      props.period
        ? "end needs a start date too. Add start=YYYY-MM-DD or replace end with period=this_month."
        : "end needs a start date too. Add start=YYYY-MM-DD.",
    );
  }
  if (start !== undefined && end === undefined) {
    if (typeof start === "string" && ISO_DATE.test(start) && start > today) {
      throw new ParamsError(`start=${start} is after today, so end cannot default to today. Add end=YYYY-MM-DD.`);
    }
    return { ...params, end: today };
  }
  return params;
}

/** The web workflow creates the contra-account and marks the selected entries
 * reconciled. The API's generic store path can reject the contra-account or
 * fall back to Cash when a side is missing (Firefly III v6.6.3).
 */
export function rejectReconciliationCreate(params: Params): void {
  const splits = params.transactions;
  if (Array.isArray(splits) && splits.some((split) => isRecord(split) && split.type === "reconciliation")) {
    throw new ParamsError(
      "Create balance reconciliations in the Firefly III web app. Go to Accounts → Asset accounts, " +
        "open the account and choose Reconcile. Select the statement dates, enter its opening and closing balances, " +
        "check the cleared transactions and choose Store reconciliation. For money moved between your own accounts, use type=transfer.",
    );
  }
}
