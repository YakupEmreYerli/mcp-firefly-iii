/** Name resolution for `firefly-cli`: the guesses callers actually make.
 *
 * Agents reach for `accounts list`, `account.list`, `account show` and
 * `account transactions` before they read the catalogue. Each of those has
 * exactly one sensible meaning, so it is mapped onto the real operation instead
 * of costing a round-trip. Anything that is not an unambiguous alias is refused
 * with the closest real names and a complete example command, never silently
 * corrected: a typo that lands on a different operation would answer a
 * different question.
 *
 * Only the terminal uses this. The MCP tools keep their exact names.
 */
import type { OperationInfo } from "./registry.js";
import type { Access } from "./types.js";

export class UnknownNameError extends Error {
  constructor(message: string, readonly suggestions: readonly OperationInfo[]) {
    super(message);
  }
}

/** Entity spellings that plain singularisation does not reach. */
const ENTITY_ALIASES: Record<string, string> = {
  tx: "transaction",
  txn: "transaction",
  txns: "transaction",
  txs: "transaction",
  journal: "transaction",
  journals: "transaction",
  piggy: "piggy_bank",
  piggybank: "piggy_bank",
  piggybanks: "piggy_bank",
  recurring: "recurring_transaction",
  recurrence: "recurring_transaction",
  recurrences: "recurring_transaction",
  link: "transaction_link",
  links: "transaction_link",
  rulegroup: "rule_group",
  rulegroups: "rule_group",
  searches: "search",
  analyses: "analysis",
  insights: "insight",
  export: "data_export",
  exports: "data_export",
  rate: "exchange_rate",
  rates: "exchange_rate",
};

/** Operation spellings mapped to the canonical name, used only when the
 * canonical operation exists on the entity. */
const OPERATION_ALIASES: Record<string, string> = {
  show: "get",
  info: "get",
  detail: "get",
  details: "get",
  view: "get",
  read: "get",
  fetch: "get",
  describe: "get",
  ls: "list",
  all: "list",
  index: "list",
  list_all: "list",
  transactions: "list_transactions",
  transaction: "list_transactions",
  txs: "list_transactions",
  tx: "list_transactions",
  history: "list_transactions",
  list_transaction: "list_transactions",
};

/** `find`/`search` on these entities means the search entity. */
const SEARCH_TARGET: Record<string, string> = { transaction: "transactions", account: "accounts" };
const SEARCH_WORDS = new Set(["search", "find", "lookup", "query"]);

function normalise(name: string): string {
  return name.trim().toLowerCase().replace(/[-\s]+/g, "_");
}

function singular(name: string): string[] {
  const out: string[] = [];
  if (name.endsWith("ies")) out.push(`${name.slice(0, -3)}y`);
  if (name.endsWith("es")) out.push(name.slice(0, -2));
  if (name.endsWith("s")) out.push(name.slice(0, -1));
  return out;
}

function editDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0]!;
    previous[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = previous[j]!;
      previous[j] = Math.min(previous[j]! + 1, previous[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return previous[b.length]!;
}

/** The `count` names closest to `wanted`, best first. */
export function closest(wanted: string, names: readonly string[], count = 3): string[] {
  const target = normalise(wanted);
  const score = (name: string): number => {
    const distance = editDistance(target, name);
    // A name containing what was typed ("transactions" in "list_transactions")
    // is a better guess than one merely the same length.
    const contains = target.length >= 3 && (name.includes(target) || target.includes(name)) ? -10 : 0;
    const sharedWord = target.split("_").some((word) => word.length >= 3 && name.split("_").includes(word)) ? -4 : 0;
    return distance + contains + sharedWord;
  };
  return [...names].sort((a, b) => score(a) - score(b) || a.localeCompare(b)).slice(0, count);
}

export function resolveEntity(raw: string, entities: readonly string[]): string | undefined {
  const known = new Set(entities);
  const name = normalise(raw);
  const candidates = [name, ...singular(name)];
  for (const candidate of candidates) {
    if (known.has(candidate)) return candidate;
    const alias = ownAlias(ENTITY_ALIASES, candidate);
    if (alias !== undefined && known.has(alias)) return alias;
  }
  // "piggybank" for "piggy_bank", "rulegroups" for "rule_group".
  const squashed = name.replace(/_/g, "");
  for (const entity of entities) {
    const plain = entity.replace(/_/g, "");
    if (squashed === plain || singular(squashed).includes(plain)) return entity;
  }
  return undefined;
}

function ownAlias(aliases: Record<string, string>, name: string): string | undefined {
  return Object.hasOwn(aliases, name) ? aliases[name] : undefined;
}

function nearestOperations(
  wanted: string,
  candidates: readonly OperationInfo[],
  key: "operation" | "name",
): OperationInfo[] {
  return closest(wanted, candidates.map((op) => op[key]))
    .map((name) => candidates.find((op) => op[key] === name)!);
}

export function entitySuggestions(
  entity: string,
  candidates: readonly OperationInfo[],
  operation = "",
): OperationInfo[] {
  const near = closest(entity, [...new Set(candidates.map((op) => op.entity))]);
  return nearestOperations(`${near[0] ?? normalise(entity)}.${operation || "list"}`, candidates, "name");
}

/** Resolve exact names and established aliases. Typos only produce suggestions. */
export function resolveTarget(
  rawEntity: string,
  rawOperation: string,
  catalogue: readonly OperationInfo[],
  access?: Access,
): OperationInfo {
  const entities = [...new Set(catalogue.map((op) => op.entity))];
  const entity = resolveEntity(rawEntity, entities);
  const operation = normalise(rawOperation);
  const direct = catalogue.find((op) => op.entity === entity && op.operation === operation);
  if (direct) return direct;

  const searchTarget = entity && ownAlias(SEARCH_TARGET, entity);
  if (searchTarget && SEARCH_WORDS.has(operation)) {
    const search = catalogue.find((op) => op.entity === "search" && op.operation === searchTarget);
    if (search) return search;
  }
  const local = catalogue.filter((op) => op.entity === entity);
  const alias = ownAlias(OPERATION_ALIASES, operation);
  const found = local.find((op) => op.operation === alias)
    ?? local.find((op) => singular(operation).includes(op.operation) || `${operation}s` === op.operation);
  if (found) return found;

  const available = catalogue.filter((op) => access === undefined || op.access === access);
  if (entity === undefined) {
    const suggestions = entitySuggestions(rawEntity, available, operation);
    throw new UnknownNameError(`Unknown entity "${rawEntity}".`, suggestions);
  }
  const sameAccess = local.filter((op) => access === undefined || op.access === access);
  const suggestions = nearestOperations(operation || "get", sameAccess.length ? sameAccess : local, "operation");
  if (suggestions.length < 3) {
    const other = available.filter((op) => !suggestions.includes(op));
    suggestions.push(...nearestOperations(`${entity}.${operation}`, other, "name").slice(0, 3 - suggestions.length));
  }
  const message = rawOperation
    ? `Unknown operation "${rawOperation}" on ${entity}.`
    : `Missing operation for ${entity}.`;
  throw new UnknownNameError(message, suggestions);
}
