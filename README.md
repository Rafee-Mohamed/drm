# DRM — Domain Relation Modelling

DRM is a TypeScript library for modelling a domain as entities and relationships,
and expressing type-safe queries over that model. Define what the domain contains
and how its parts relate, then use that structure to filter, group, aggregate, and
fetch data.

The domain model gives queries their vocabulary and types. A separate storage
mapping connects it to the database's physical schema, while a compiler, executor,
and transformer translate the query, retrieve the data, and return a result that
reflects what was requested.

## Why DRM exists

Complex analytics combines filters, relationships, groups, and aggregates. Building
database queries by hand makes application code responsible for both the domain
intent and the details of storage traversal. That logic becomes difficult to reuse
and reason about. Mistakes can produce valid requests with incorrect counts or
totals, and storage changes reach into the application queries themselves.

DRM addresses this by giving applications a shared, typed representation of their
domain and query intent. Field types constrain comparisons and operations;
relationships describe the routes a query can follow. Backend adapters own the
storage-specific translation and response handling. The initial motivation was
unreliable hand-built Elasticsearch nested queries and aggregations; Elasticsearch
is the first implemented adapter.

## Design and execution

The **core**, imported from `drm`, defines the domain model, typed query language,
result types, and engine contracts. It has no database dependency.

```mermaid
flowchart LR
  subgraph Core
    D[Domain model] --> B[QueryBuilder]
    B -->|build| Q[Query]
    subgraph Engine[QueryEngine]
      C[Compiler] -->|request| X[Executor]
      X -->|raw response| T[Transformer]
      C -->|query and context| T
    end
    Q -->|execute| C
    T --> R[QueryResult]
  end
```

Compiler, Executor, and Transformer are core interfaces. Backend adapters supply
the implementations composed by the engine.

An engine composes a **compiler** that translates a Query, an **executor** that runs
the compiled request, and a **transformer** that produces its QueryResult. Their
interfaces tie request, response, and compilation context types together. Components
can be replaced or wrapped while preserving that contract, and one engine can
execute many different queries.

The **Elasticsearch adapter**, imported from `drm/elasticsearch`, implements those
contracts and supplies the storage mapping. It handles indexed field paths, nested
scopes, paging, and response decoding. Those choices stay outside the domain model.
Another backend would supply its own mapping and components; automatic database
switching and fallback are not implemented.

[Architecture](docs/architecture.md) explains the core first, then how the
Elasticsearch adapter implements it. [Component contracts](docs/extending.md)
covers type compatibility and extension.

## Using the library

The following example asks: **for active orders, how many units belong to each
category, and what is their average unit price?** The snippets build on one another.

### Install from this checkout

Requires Node 22.12+ and TypeScript 5.4+ for typed consumers. To build a local package:

```sh
npm ci
npm run build
npm pack --pack-destination /tmp
```

In the application that will use DRM:

```sh
npm install /tmp/drm-0.1.0.tgz
npm install @elastic/elasticsearch@8.17.0
```

Import core APIs from `drm` and the adapter from `drm/elasticsearch`. The core has
no runtime dependencies; the Elasticsearch client is an optional peer dependency.

### 1. Define the domain

```ts
import {
  QueryBuilder,
  buildQueryModel,
  entity,
  eq,
  field,
  FieldType,
  isFalse,
  many,
} from 'drm';

const line = entity('line', {
  category: field(FieldType.STRING),
  quantity: field(FieldType.INT),
  price: field(FieldType.FLOAT),
});

const order = entity('order', {
  id: field(FieldType.STRING),
  cancelled: field(FieldType.BOOL),
  lines: many(line),
});

const qm = buildQueryModel({ order, line });
```

An Order has many Lines. Both are registered entity entry points: queries can use
`qm.line` directly or navigate through `qm.order.lines`. The domain does not have a
permanent primary entity; the adapter will resolve each entry point to its storage
route.

`one()` expresses a single related entity, `object()` a contained structured value,
and `array()` a collection of primitive values. Descriptors support `.nullable()`
and `.optional()`; these distinguish a present null value from an absent property.
`Model<typeof order>` infers the corresponding application data type.

### 2. Describe the question

```ts
const query = new QueryBuilder()
  .where(isFalse(qm.order.cancelled))
  .groupBy(qm.line.category)
  .sum(qm.line.quantity)
  .avg(qm.line.price)
  .build();
```

This groups lines from active orders by category, sums their quantities, and
averages their recorded unit prices. Quantity affects the sum; the average is per
line, not quantity-weighted.

The vocabulary is SQL-familiar, with explicit navigation through domain
relationships. One `where()` accepts an `and()` / `or()` / `not()` condition tree.
`within()` requires predicates to match the same related element. Repeated
`groupBy()` calls append to the ordered grouping list; metrics can be chained or
passed as expressions to `select()`.

Field types constrain the operations: comparing quantity with a string or summing
category is a compile-time error. Builder state also prevents a second `where()`
or building a query with no requested output. Builders are immutable, and `build()`
returns a completed `Query` for the engine to execute. Runtime validation covers
dynamic inputs and database responses as well.

### 3. Map the storage layout and compose an engine

```ts
import { Client } from '@elastic/elasticsearch';
import { createQueryEngine } from 'drm';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchMapping,
  ElasticsearchTransformer,
} from 'drm/elasticsearch';

const mapping = new ElasticsearchMapping({
  index: 'orders',
  document: qm.order,
  entryPoints: [{ entity: qm.line, through: qm.order.lines }],
  relationships: [
    { relationship: qm.order.lines, path: 'line_items', nested: true },
  ],
  fields: [
    { field: qm.order.id, path: 'id' },
    { field: qm.order.cancelled, path: 'cancelled' },
    { field: qm.order.lines.category, path: 'line_items.category' },
    { field: qm.order.lines.quantity, path: 'line_items.quantity' },
    { field: qm.order.lines.price, path: 'line_items.unit_price' },
  ],
});

const client = new Client({ node: 'http://127.0.0.1:9200' });
const engine = createQueryEngine({
  compiler: new ElasticsearchCompiler(mapping),
  executor: new ElasticsearchExecutor(client),
  transformer: new ElasticsearchTransformer(mapping),
});
```

Here one stored document represents an Order, with Lines stored as nested
`line_items`. `entryPoints` maps direct Line queries through that relationship.
The domain's `price` is physically `line_items.unit_price`; application queries
continue to use the domain reference.

This configuration describes an existing layout; it does not create an index or
migrate data. The index needs numeric quantity/price fields, an exact-value category
field, and a nested `line_items` mapping. The runnable example below includes a
complete index definition and seeder.

### 4. Execute and read the answer

```ts
const result = await engine.execute(query);

for (const row of result.rows) {
  console.log({
    category: row.groups[0].value, // string
    units: row.aggregates[0].value, // number
    averageUnitPrice: row.aggregates[1].value, // number | null
  });
}
```

Each row represents one final group combination. `groups` and `aggregates` contain
`{ expression, value }` pairs in query order; `result.query` retains the completed
request. Their tuple positions and value types follow the query through execution.
An average can be null when there are no populated values.

The names in `console.log()` are chosen by this application. DRM's result contract
works for arbitrary domain queries, with optional aliases on expressions. Turning
the answer into an API payload, chart, or report belongs to the consumer.

The same engine can fetch entity data:

```ts
const bookLines = new QueryBuilder()
  .where(eq(qm.line.category, 'books'))
  .fetch(qm.line)
  .limit(10)
  .build();

const books = await engine.execute(bookLines);
const lines = books.rows[0]?.fetch.records; // readonly Model<typeof line>[] | undefined
```

Fetch returns the selected entity's schema-shaped data, including its relationships.
It can accompany groups and metrics. `limit(n)` caps fetched entities per final
group without limiting aggregate inputs; omitting it retrieves all matches within
the executor budgets. Close the caller-owned client with `await client.close()`
when the application is finished using its engines.

## A complete domain example

The [retail analytics example](examples/retail-analytics/README.md) expands this into
Orders, Customers, Lines, nested Adjustments, and custom properties captured with
orders and customers. Its walkthrough explains the domain and relationships, the
storage mapping, and the meaning of each query.

Queries include demand by category/store, ratings by captured region, totals across
sibling collections, adjustment audits returning their parent lines, and customer
property filters. A small dataset makes the expected answers possible to check by
hand; those answers are also asserted against Elasticsearch.

From this repository:

```sh
docker compose up -d --wait
npm run example:seed
npm run example
```

If Elasticsearch is already running, use it directly. `ELASTICSEARCH_URL` selects
the endpoint; the default is `http://127.0.0.1:9200`. The example also accepts
`ELASTICSEARCH_INDEX` and `ELASTICSEARCH_API_KEY`. Its seeder refuses to overwrite
an existing index. The local compose service disables authentication and binds to
loopback for development.

## Testing and reliability

Tests cover the public types, query behavior, database answers, and packaged library.

| Check                      | What it verifies                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run type-check`       | Schema inference, invalid operations, builder states, result types, and component compatibility. |
| `npm test`                 | Query construction, validation, compilation, transformation, and executor failure handling.      |
| `npm run test:integration` | Real Elasticsearch answers, relationship traversal, paging, fetching, and snapshot consistency.  |
| `npm run check:package`    | Installation, runtime imports, and declarations in a fresh package consumer.                     |
| `npm run check:example`    | Executable example scripts, overwrite refusal, and read-only query execution.                    |

Integration tests use small retail fixtures with hand-calculated answers, including
cases where unrelated records would inflate a total. They run against Elasticsearch
8.17 and create and remove their own test indexes. Compile-time assertions separately
check that incompatible operands and components remain type errors.

```sh
npm run check   # types, lint, unit tests, build, structure, doc links, Prettier
npm run verify  # all checks above, including database, package, and example checks
```

`check` needs no running database. `verify` needs Elasticsearch at
`ELASTICSEARCH_URL`, and package verification may need registry access to install
the optional client in its temporary consumer. See [development](DEVELOPMENT.md)
for setup, individual checks, test conventions, and formatting rules.

## Repository layout

| Path                         | Responsibility                                                           |
| ---------------------------- | ------------------------------------------------------------------------ |
| `src/schema/`                | Domain descriptors, inferred data types, navigable query references      |
| `src/condition/`             | Typed predicates and Boolean condition trees                             |
| `src/query/`                 | Query builder, grouping/aggregate expressions, completed query contracts |
| `src/engine/`                | Compiler, executor, transformer, and engine composition contracts        |
| `src/result/`                | Common query-dependent result types                                      |
| `src/elasticsearch/`         | Adapter: `mapping/`, `compiler/`, `plan/`, `executor/`, `transformer/`   |
| `examples/retail-analytics/` | Complete application domain, sample data, queries, and walkthrough       |
| `test/`                      | Runtime, compile-time, integration, and package-consumer checks          |
| `docs/`                      | Architecture, query semantics, and component extension                   |
| `scripts/`                   | Build cleanup and structure, documentation, package, and example checks  |

## Scope and further reading

The current library supports read-only conditions, distinct-value grouping,
count/sum/average/minimum/maximum, and entity fetching across mapped relationships.
Nested analytics supports AND across scopes and Boolean expressions within a scope.
OR/NOT combinations that mix contributor scopes with independent ancestor or
sibling predicates are rejected during compilation; see the
[qualification and contributor rules](docs/queries.md#qualification-and-contributors).
String-array counts are also rejected because keyword indexing loses repeated
elements; see [metric semantics](docs/queries.md#metrics) for supported counts.

HAVING, histogram grouping, public group pagination, sorting/projection expressions,
computed arithmetic metrics, and joins across separately stored indexes remain
extensions. Multi-scope analytics can issue several native searches per group;
the current plan favors preserving constraints, with explicit execution budgets.

- [Architecture](docs/architecture.md): modelling, query construction, scope planning,
  execution lifecycle, and failure behavior.
- [Query semantics](docs/queries.md): correlation, grouping, metrics, fetching, and
  the result contract.
- [Component contracts](docs/extending.md): type compatibility and replacing or
  implementing backend components.
- [Development](DEVELOPMENT.md): local setup, tests, packaging, and code conventions.
