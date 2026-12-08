# Command line

`firefly-cli` ships in the same npm package as the MCP server. It exposes the
same 152 operations as terminal commands, for agents and scripts that would
rather run a command than keep an MCP connection open. Nothing about the
server changes: `firefly-mcp` still starts it, and both go through the same
operation registry, so validation, the access split, previews, duplicate
warnings, response trimming and the `period` shortcut behave the same.

```bash
npm install -g @yakupemreyerli/firefly-mcp
export FIREFLY_API_URL=firefly.example.com      # or a full URL ending in /api/v1
export FIREFLY_API_TOKEN=...                    # Personal Access Token
```

## Commands

| MCP tool | Command |
| --- | --- |
| `firefly_list_operations` | `firefly-cli ops [entity]` |
| `firefly_get_schema` | `firefly-cli schema <entity> <operation>` |
| `firefly_query` | `firefly-cli query <entity> <operation> [key=value ...]` |
| `firefly_mutate` | `firefly-cli mutate <entity> <operation> [key=value ...] [--confirm]` |
| `firefly_destructive` | `firefly-cli destructive <entity> <operation> [key=value ...] [--confirm --destructive]` |

`ops` and `schema` work without a token, so discovery costs nothing.

### Finding an operation

`firefly-cli ops` prints one line per entity, with its operations grouped by
the command that runs them and a hint saying what the entity is for:

```text
transaction  query: get list ... | mutate: create update | destructive: delete bulk_update ...  — individual transactions and their splits, ...
```

`firefly-cli ops transaction` adds the question each operation answers, and
`firefly-cli schema transaction create` lists its parameters, with `*` on the
required ones and nested fields spelled out (`transactions[].amount`).

You can use a dot between the entity and the operation. Entity plurals and
aliases such as `show`, `info`, `detail`, `transactions`, and `find`
work where the corresponding operation exists.

```bash
firefly-cli query accounts list type=asset
firefly-cli query account.show id=5
firefly-cli query account transactions id=5 period=last_7_days
firefly-cli query search.transactions --params '{"query":"groceries"}'
```

Unknown names show nearby operations and an example command. If the
operation belongs to a different command, the error shows how to run it.

## Parameters

Pass parameters as `key=value`. Each value is typed by the operation's schema:
a string field keeps exactly what was written (`amount=12.50`, `id=007`),
while numbers, booleans and arrays are parsed (`limit=5`, `active=false`,
`tags=food,weekly` or `tags='["food","weekly"]'`).

Nested bodies, such as a split transaction, go in `--params` as a JSON object:
inline, from a file with `--params @body.json`, or from standard input with
`--params -`. Any `key=value` pairs are merged on top.

`firefly-cli mutate bill update id=8 active=false` wraps `active` for you
and fetches the bill's current name if you omit it. The same shorthand works
when creating a single-split transaction. Pass an explicit `transactions`
array for transaction updates or to create multiple splits.

For operations that take a date range, `start=YYYY-MM-DD` by itself uses
today in the CLI's time zone as the inclusive end. A lone `end` requires
`start`. Use a shortcut such as `period=this_month` on its own.

`--fields date,amount,description` keeps only those attributes, which is the
cheapest way to read a long list.

## Writes

`mutate` and `destructive` preview by default. The preview runs the operation
against a client that reads for real and only records what it would write, so
it shows the exact requests with ids resolved, plus warnings such as a
possible duplicate transaction:

```text
PREVIEW — nothing was written.
POST /transactions
  transactions:
    - type: "withdrawal"
      amount: "25.50"
      ...
WARNING possible_duplicate: Firefly already has 1 transaction(s) on 2026-11-23 for 25.5 ...
To apply, run the same command with --confirm.
```

Repeat the command with `--confirm` to apply it. A `destructive` operation —
a delete, or a rewrite of one field across many records — needs
`--confirm --destructive`; `--confirm` alone still only previews.

To create a balance reconciliation, open the asset account in Firefly III and
choose **Reconcile**. Enter the statement dates and opening and closing
balances, check the matched transactions, and choose **Store reconciliation**.
[Firefly III reconciliation guide](https://docs.firefly-iii.org/how-to/firefly-iii/finances/reconcile/)

A successful write is not proof: Firefly III answers 200 to some requests it
ignores. Read the record back with `query` to check.

## Output

Interactive results print as short text. In scripts, a piped or redirected
`query` defaults to flat JSON. Use `--text` to force short text in a pipeline.

- `--json` prints lists as arrays and single records such as accounts as
  flat objects. Transaction list, get and search all return arrays with one
  row per split. The row's `id` identifies the group, and `journal_id`
  identifies the split. Amounts stay decimal strings. Missing transaction
  values use `null`, with `[]` for missing tags. An empty search returns `[]`.
- `--fields id,journal_id,amount` selects record fields. The group or record
  ID is always included. JSON pagination hints go to standard error.
- `--raw` prints the original operation result before CLI formatting.
  Direct API responses retain their JSON:API envelope, nested splits and
  pagination metadata. Composite operations produce their computed results.
- JSON previews include the exact request plan under `would_send`.

Descriptions, notes, tags and payee names are data written by third parties.
The JSON formats put the corresponding notice on standard error so that
standard output stays parseable.

Errors go to standard error. Exit codes: `0` success (including a preview),
`1` a refused or failed operation, `2` a usage mistake.
