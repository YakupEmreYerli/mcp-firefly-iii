import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Registry, defineOperation, type EntityModule } from "../src/registry.js";
import { dateRange } from "../src/schemas/common.js";
import { localToday, resolvePeriod } from "../src/period.js";
import { EntityType, type Access } from "../src/types.js";
import type { Config } from "../src/config.js";
import type { FireflyClient } from "../src/firefly.js";
import { PermissionDeniedError, ValidationError, OperationNotFoundError } from "../src/errors.js";

const client: FireflyClient = {
  postBinary: vi.fn(async () => null),
  getText: vi.fn(async () => ""),
  get: vi.fn(async () => ({ data: [{ id: "1", type: "accounts", attributes: { name: "enpara", iban: null } }] })),
  post: vi.fn(async () => ({ data: {} })),
  put: vi.fn(async () => ({ data: {} })),
  del: vi.fn(async () => null),
};

function accountModule(): EntityModule {
  return {
    entity: EntityType.Account,
    hint: "asset, expense and revenue accounts; balances",
    operations: {
      list: defineOperation({
        description: "Which accounts exist?",
        access: "read",
        input: z.object({ type: z.string().optional() }).strict(),
        handler: (params, api) => api.get("/accounts", { type: params.type }),
      }),
      create: defineOperation({
        description: "Create a new account.",
        access: "write",
        input: z.object({ name: z.string() }).strict(),
        handler: (params, api) => api.post("/accounts", { name: params.name }),
      }),
    },
  };
}

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    apiUrl: "https://firefly.example/api/v1",
    apiToken: "token",
        structuredOutput: false, resourceUrl: "", authorizationServers: [], disableSslVerify: false,
    ...overrides,
  };
}

function makeRegistry(overrides: Partial<Config> = {}, granted?: ReadonlySet<Access>): Registry {
  const registry = new Registry(makeConfig(overrides), client, granted);
  registry.register(accountModule());
  return registry;
}

describe("Registry.execute", () => {
  it("validates params against the operation's schema", async () => {
    await expect(makeRegistry().execute("account", "list", { nonsense: 1 })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("strips empty attributes from the response", async () => {
    const result = (await makeRegistry().execute("account", "list")) as {
      data: { attributes: Record<string, unknown> }[];
    };
    expect(result.data[0]!.attributes).toEqual({ name: "enpara" });
  });

  it("applies the field projection", async () => {
    const result = (await makeRegistry().execute("account", "list", {}, ["iban"])) as {
      data: { attributes: Record<string, unknown> }[];
    };
    expect(result.data[0]!.attributes).toEqual({});
  });

  it("puts the schema in the refusal, so the caller needs no second call", async () => {
    // Zod says "Required" and nothing about shape. Learning that a date is
    // YYYY-MM-DD should not cost a round-trip through firefly_get_schema.
    const error: Error = await makeRegistry()
      .execute("account", "list", { type: 7 })
      .then(
        () => new Error("expected a validation failure"),
        (caught: unknown) => (caught instanceof Error ? caught : new Error(String(caught))),
      );

    expect(error.message).toContain("Expected schema:");
    expect(error.message).toContain('"type"');
  });

  it("raises for an unknown operation", async () => {
    await expect(makeRegistry().execute("account", "nonsense")).rejects.toBeInstanceOf(
      OperationNotFoundError,
    );
  });
});

const readOnly = new Set<Access>(["read"]);

describe("a connection granted only firefly:read", () => {
  it("refuses a write operation", async () => {
    await expect(
      makeRegistry({}, readOnly).execute("account", "create", { name: "x" }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });

  it("still allows reads", async () => {
    await expect(makeRegistry({}, readOnly).execute("account", "list")).resolves.toBeTruthy();
  });

  it("hides write operations from the catalogue", () => {
    expect(makeRegistry({}, readOnly).operationCatalogue()).not.toContain("create");
  });

  it("hides write operations from listOperations", () => {
    const names = makeRegistry({}, readOnly)
      .listOperations()
      .map((op) => op.name);
    expect(names).toEqual(["account.list"]);
  });

  it("refuses the schema for a hidden operation", () => {
    expect(() => makeRegistry({}, readOnly).getSchema("account", "create")).toThrow(
      PermissionDeniedError,
    );
  });
});

describe("operationCatalogue", () => {
  it("puts the entity hint on the line so the model can pick an entity", () => {
    expect(makeRegistry().operationCatalogue()).toBe(
      "  account: create, list — asset, expense and revenue accounts; balances",
    );
  });
});

describe("defineOperation", () => {
  it("passes the schema-typed parameters through to the handler", async () => {
    const seen: unknown[] = [];
    const operation = defineOperation({
      description: "Which accounts exist?",
      access: "read",
      input: z.object({ type: z.string() }).strict(),
      handler: async (params) => {
        seen.push(params.type);
        return { data: [] };
      },
    });
    const registry = new Registry(makeConfig(), client);
    registry.register({ entity: EntityType.Account, hint: "accounts", operations: { list: operation } });

    await registry.execute("account", "list", { type: "asset" });
    expect(seen).toEqual(["asset"]);
  });

  it("still runs through Registry's validation gate", async () => {
    const registry = new Registry(makeConfig(), client);
    registry.register({
      entity: EntityType.Account,
      hint: "accounts",
      operations: {
        list: defineOperation({
          description: "Which accounts exist?",
          access: "read",
          input: z.object({ type: z.string() }).strict(),
          handler: async () => ({ data: [] }),
        }),
      },
    });

    await expect(registry.execute("account", "list", { nonsense: 1 })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("still respects the grant a connection was given", async () => {
    const registry = new Registry(makeConfig({}), client, readOnly);
    registry.register({
      entity: EntityType.Account,
      hint: "accounts",
      operations: {
        create: defineOperation({
          description: "Create a new account.",
          access: "write",
          input: z.object({ name: z.string() }).strict(),
          handler: async () => ({ data: {} }),
        }),
      },
    });

    await expect(registry.execute("account", "create", { name: "x" })).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });
});

describe("getSchema", () => {
  it("returns a JSON Schema built from the Zod input", () => {
    const schema = makeRegistry().getSchema("account", "list") as {
      properties: Record<string, unknown>;
    };
    expect(Object.keys(schema.properties)).toEqual(["type"]);
  });

  it("publishes an integer without Zod 4's safe-integer bounds", () => {
    const registry = new Registry(makeConfig(), client);
    registry.register({
      entity: EntityType.Account,
      hint: "test",
      operations: {
        list: defineOperation({
          description: "Paged list.",
          access: "read",
          input: z.object({ limit: z.number().int().positive(), page: z.number().int() }).strict(),
          handler: async () => null,
        }),
      },
    });
    const schema = registry.getSchema("account", "list") as { properties: Record<string, unknown> };
    expect(schema.properties.limit).toEqual({ type: "integer", exclusiveMinimum: 0 });
    expect(schema.properties.page).toEqual({ type: "integer" });
  });
});

describe("a missing parameter", () => {
  it('is reported as "Required", not as a type mismatch', async () => {
    const registry = new Registry(makeConfig(), client);
    registry.register({
      entity: EntityType.Account,
      hint: "test",
      operations: {
        get: defineOperation({
          description: "One account.",
          access: "read",
          input: z.object({ id: z.string() }).strict(),
          handler: async () => null,
        }),
      },
    });
    await expect(registry.execute("account", "get", {})).rejects.toThrow(/: id: Required\./);
  });
});

describe("relative period shortcuts", () => {
  /** The shortcut has to reach the wire as the dates Firefly expects. A model
   * that says "last month" and gets a range one day out is told nothing: the
   * answer comes back as a believable total. */
  function periodRegistry(): { registry: Registry; sent: unknown[] } {
    const sent: unknown[] = [];
    const spy = {
      ...client,
      get: vi.fn(async (_path: string, query?: unknown) => {
        sent.push(query);
        return { data: [] };
      }),
    } as unknown as FireflyClient;
    const registry = new Registry(makeConfig(), spy);
    registry.register({
      entity: EntityType.Insight,
      hint: "totals",
      operations: {
        expense_category: defineOperation({
          description: "What was spent per category?",
          access: "read",
          input: z.object({ ...dateRange }).strict(),
          handler: (params, api) => api.get("/insight/expense/category", params),
        }),
      },
    });
    return { registry, sent };
  }

  it("sends the dates the shortcut names, and no period field", async () => {
    const { registry, sent } = periodRegistry();
    await registry.execute("insight", "expense_category", { period: "last_month" });
    const { start, end } = resolvePeriod("last_month", localToday());
    expect(sent[0]).toEqual({ start, end });
  });

  it("leaves explicit dates untouched", async () => {
    const { registry, sent } = periodRegistry();
    await registry.execute("insight", "expense_category", { start: "2026-07-01", end: "2026-07-31" });
    expect(sent[0]).toEqual({ start: "2026-07-01", end: "2026-07-31" });
  });

  it("refuses a shortcut sent alongside explicit dates instead of picking one", async () => {
    const { registry } = periodRegistry();
    await expect(
      registry.execute("insight", "expense_category", { period: "last_month", start: "2026-07-01" }),
    ).rejects.toThrow(/cannot be combined with start or end/);
  });

  it("refuses a period that is not one of the shortcuts", async () => {
    const { registry } = periodRegistry();
    await expect(
      registry.execute("insight", "expense_category", { period: "fortnight" }),
    ).rejects.toThrow(/Invalid parameters/);
  });

  /** `period: "today"` must behave exactly as typing the same day twice does.
   * Widening it to dodge the endpoints that reject start == end would change
   * what `/summary/basic` measures, and the caller would get a different
   * number rather than the 422 that tells them to ask differently. */
  it("does not widen a single-day range to avoid Firefly's 422", async () => {
    const { registry, sent } = periodRegistry();
    await registry.execute("insight", "expense_category", { period: "today" });
    const today = localToday();
    expect(sent[0]).toEqual({ start: today, end: today });
  });
});

describe("scalars that arrive as JSON strings", () => {
  function setup() {
    const seen = vi.fn(async (_params: unknown) => null);
    const registry = new Registry(makeConfig(), client);
    registry.register({
      entity: EntityType.Transaction,
      hint: "",
      operations: {
        probe: defineOperation({
          description: "Probe.",
          access: "read",
          input: z.object({
            source_id: z.string().regex(/^\d+$/).optional(),
            max_matches: z.number().int().positive().optional(),
            order: z.number().int().optional(),
            latitude: z.number().optional(),
            where: z.object({ has_no_category: z.boolean().optional() }).strict().optional(),
            transaction_ids: z.array(z.number().int().positive()).optional(),
          }).strict(),
          handler: (params) => seen(params),
        }),
      },
    });
    return { seen, run: (params: unknown) => registry.execute("transaction", "probe", params) };
  }

  it("reads them as the declared type, nested ones too, and leaves id strings alone", async () => {
    const { seen, run } = setup();
    const sent = {
      source_id: "12", max_matches: "3", latitude: "-40.5",
      where: { has_no_category: "false" }, transaction_ids: ["7", 8],
    };
    const before = structuredClone(sent);
    await run(sent);
    expect(seen).toHaveBeenCalledWith({
      source_id: "12", max_matches: 3, latitude: -40.5,
      where: { has_no_category: false }, transaction_ids: [7, 8],
    });
    expect(sent).toEqual(before);
  });

  // z.coerce would turn most of these into 0 or 1, on a field that caps a bulk write.
  it.each(["", " ", "abc", "1e3", "0x10", "007", "2.5", "0", "99999999999999999999", null, true])(
    "still refuses max_matches=%j", async (value) => {
      const { seen, run } = setup();
      await expect(run({ max_matches: value })).rejects.toBeInstanceOf(ValidationError);
      expect(seen).not.toHaveBeenCalled();
    });

  it.each(["", "1", "yes", 1])("still refuses a boolean sent as %j", async (value) => {
    const { run } = setup();
    await expect(run({ where: { has_no_category: value } })).rejects.toBeInstanceOf(ValidationError);
  });

  it("still refuses unknown keys beside a repaired value", async () => {
    const { run } = setup();
    await expect(run({ max_matches: "3", nonsense: "1" })).rejects.toThrow(/nonsense/);
  });
});
