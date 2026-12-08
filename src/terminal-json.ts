/** `firefly-cli --json`: one stable, flat shape per record, for scripts and agents.
 *
 * The MCP payload is Firefly's JSON:API with splits lifted into `attributes`:
 * records sit under `data`, a single record is an object and a list an array,
 * and a field lives at `data[i].attributes.amount`. Code written against one
 * operation's output then breaks on the next. Here every list is a plain array
 * of flat objects, and every transaction row has the same keys whether it came
 * from `transaction list`, `transaction get`, `search transactions` or
 * `account list_transactions`.
 *
 * Amounts stay strings and only trailing zeros are dropped.
 */
import { flattenTransactions } from "./flatten.js";
import { trimAmount } from "./render.js";

type Row = Record<string, unknown>;

function isRecord(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The keys of every transaction row, in this order, `null` when Firefly sent none. */
const TRANSACTION_KEYS = [
  "id", "journal_id", "date", "type", "amount", "currency_code", "description",
  "source_id", "source_name", "destination_id", "destination_name",
  "category_name", "budget_name", "tags", "notes",
] as const;

function amount(value: unknown): unknown {
  return typeof value === "string" ? trimAmount(value) : value;
}

function isTransactionRow(record: Row): boolean {
  return record.type === "transactions" && isRecord(record.attributes);
}

function transactionRow(record: Row, fields?: readonly string[]): Row {
  const a = record.attributes as Row;
  const full: Row = { ...a, id: record.id ?? null, journal_id: a.transaction_journal_id ?? null };
  const keys = fields && fields.length > 0 ? ["id", ...fields.filter((key) => key !== "id")] : TRANSACTION_KEYS;
  return Object.fromEntries(keys.map((key) => {
    const value = Object.hasOwn(full, key) ? full[key] : null;
    if (key === "tags") return [key, Array.isArray(value) ? value : []];
    if (key === "amount" || key === "foreign_amount") return [key, amount(value ?? null)];
    return [key, value ?? null];
  }));
}

/** Any other record: its id and attributes on one level, links dropped. */
function flatRecord(record: Row, fields?: readonly string[]): Row {
  const attributes = isRecord(record.attributes) ? record.attributes : {};
  const full: Row = { ...attributes, id: record.id ?? null };
  if (!fields || fields.length === 0) return full;
  return {
    id: full.id,
    ...Object.fromEntries(fields.map((key) => [key, Object.hasOwn(full, key) ? full[key] ?? null : null])),
  };
}

function toRow(record: Row, fields?: readonly string[]): Row {
  return isTransactionRow(record) ? transactionRow(record, fields) : flatRecord(record, fields);
}

type Pagination = { current: number; total: number };

function pagination(payload: Row): Pagination | undefined {
  const meta = isRecord(payload.meta) && isRecord(payload.meta.pagination) ? payload.meta.pagination : undefined;
  if (!meta) return undefined;
  const current = Number(meta.current_page);
  const total = Number(meta.total_pages);
  if (!Number.isFinite(current) || !Number.isFinite(total)) return undefined;
  return { current, total };
}

function isResource(value: unknown): value is Row {
  return isRecord(value) && typeof value.type === "string" && ("attributes" in value || "id" in value);
}

/** The agent shape of an operation's result, and its paging when there is more.
 *
 * - a list (`data: [...]`) → array of flat objects;
 * - a transaction (`transaction get`) → array too, one row per split, so a
 *   split transaction never hides behind the first split;
 * - any other single record → one flat object;
 * - a computed report (insight, summary, analysis) → as it is.
 */
export function agentJson(payload: unknown, fields?: readonly string[]): { value: unknown; more?: Pagination } {
  const flattened = flattenTransactions(payload);
  if (!isRecord(flattened)) return { value: payload };
  const data = flattened.data;
  if (Array.isArray(data) && data.every(isResource)) {
    const pages = pagination(flattened);
    return { value: data.map((record) => toRow(record, fields)), ...(pages && pages.current < pages.total ? { more: pages } : {}) };
  }
  if (isResource(data)) {
    return { value: isTransactionRow(data) ? [transactionRow(data, fields)] : flatRecord(data, fields) };
  }
  return { value: payload };
}
