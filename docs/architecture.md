# Architecture

DRM has a database-independent core and backend adapters. The core defines what a
query means and how components compose. An adapter decides how to execute that
query against a particular storage layout.

## Core

Imported from `drm`:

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

### Domain model

`entity()` declares a domain concept. `one()` and `many()` relate entities;
`object()` describes a contained value, and `array()` holds primitive values.
Definitions describe the domain independently of tables, indexes, or storage paths.

`Model<typeof definition>` infers entity data. `buildQueryModel()` instead produces
references for constructing queries: each carries its field type, domain identity,
and relationship route. Lazy, memoized relationship references support cyclic
models without constructing an infinite object graph.

### Query and result

The immutable builder records clause state in `QueryBuilder<W, G, A, F>`:

| Parameter | Meaning                           |
| --------- | --------------------------------- |
| `W`       | Whether `where()` has been called |
| `G`       | Ordered group expressions         |
| `A`       | Ordered aggregate expressions     |
| `F`       | Fetch target, or `undefined`      |

`build()` produces a completed `Query<G, A, F>`. Conditions, groups, metrics, and
fetch targets retain their domain references. Runtime checks validate dynamic
inputs alongside the compile-time restrictions.

`QueryResult<Q>` reflects that query: ordered expression/value pairs for groups
and metrics, plus schema-shaped records for a requested fetch. Backend response
names stay within the adapter. See [query semantics](queries.md) for the rules.

### Engine and component contracts

`QueryEngine<Request, RawResponse, Context>` composes three interfaces:

| Component     | Input                         | Output                                            |
| ------------- | ----------------------------- | ------------------------------------------------- |
| `Compiler`    | `Query`                       | `CompiledQuery`: original query, request, context |
| `Executor`    | Request                       | RawResponse                                       |
| `Transformer` | CompiledQuery and RawResponse | QueryResult                                       |

The engine calls them in that order. Context carries information from compilation
needed to interpret the response. The core places no database-specific structure
on Request, RawResponse, or Context; the supplied implementations define them.

`createQueryEngine()` checks their type compatibility. Each `execute<Q>()` call
retains its own query type and local execution state, so a reusable engine can
serve different queries concurrently. Compatible compilers, executors, and
transformers can be replaced independently. See [component contracts](extending.md)
for the generic signatures and substitution rules.

## Elasticsearch adapter

Imported from `drm/elasticsearch`. Its classes implement the Compiler, Executor,
and Transformer interfaces shown above; the engine orchestrates their calls.

```mermaid
flowchart LR
  Q[Query] --> C
  subgraph Adapter[Elasticsearch adapter]
    M[Storage mapping] --> C[ElasticsearchCompiler]
    M --> T[ElasticsearchTransformer]
    C -->|plan| X[ElasticsearchExecutor]
    C -->|context| T
    X -->|native responses| T
  end
  X <--> DB[(Elasticsearch)]
  T --> R[QueryResult]
```

### Storage mapping

`ElasticsearchMapping` connects domain references to physical fields and
relationships. Its `document` identifies the entity represented by one stored
document. `entryPoints` resolves other registered entities through that layout;
for example, a direct Line query can reach the lines inside stored Order documents.
This is adapter configuration, not a primary entity in the domain.

Relationships map to Elasticsearch object or nested fields. Collection relationships
use nested storage to preserve the connection between an element's properties.

### Indexed fields and returned JSON

Elasticsearch's indexed fields and its returned document JSON (`_source`) can have
different paths. In the retail example, one line contains:

```json
{ "note": "gift wrap" }
```

The index mapping indexes this text both for text search and as a whole-string
keyword field named `note.keyword`. Exact filters and grouping use that keyword
field. It is an additional indexed representation; the returned JSON still has
only `note`, with the original string.

DRM therefore maps that domain property with two paths:

```ts
const noteMapping = {
  field: qm.order.lines.note,
  path: 'items.note.keyword', // field used in database queries
  sourcePath: 'items.note', // value read from returned JSON
};
```

The transformer reads `items.note` to reconstruct the Line's `note: string` value.
For fields whose paths are identical, `sourcePath` can be omitted.

### Compilation and execution plan

The compiler resolves the domain query using the storage mapping. It produces
native search templates and context containing metric response paths and the mapping.
`ElasticsearchRequest` is the plan of templates; each template produces the
client's native `SearchRequest` when its group values are known.

For category → store → sum of line prices, execution:

1. Discovers category groups.
2. Selects a category and discovers its stores.
3. Applies both selections when calculating each store's metrics and fetched records.

Reapplying all earlier selections prevents unrelated lines from entering a metric
when traversal returns to an order and then enters its lines again. Group discovery
uses composite aggregation pages. Metrics are calculated in Elasticsearch.

### Fetching and response transformation

The executor returns an `ElasticsearchResponse` containing native `SearchResponse`
objects for metrics and fetched pages. The transformer combines those responses
with the original query and compilation context to build the common result.

Fetched documents use `search_after` paging. A source selector follows the mapped
relationship route to the requested entities. The decoder validates their fields,
preserves optional absence and nulls, and restores dates. Nested entity fetches
therefore return domain records rather than the enclosing storage document.

Contributor filters and prior group selections remain in force during traversal.
Mixed-scope OR/NOT analytics that cannot be projected safely are rejected during
compilation; see [qualification and contributors](queries.md#qualification-and-contributors).

### Snapshot and failures

Each execution opens one point-in-time snapshot for group pages, metrics, and
fetches, then closes it on success or failure. The caller owns the client and its
connection pool. A cleanup failure preserves an existing execution error.

Timeouts, failed shards, invalid responses, repeated cursors, and exhausted budgets
fail the query. Default budgets are 10,000 searches, 10,000 final rows, and 100,000
fetched records; they can be configured on the executor.

## Elasticsearch references

- [Composite aggregation](https://www.elastic.co/docs/reference/aggregations/search-aggregations-bucket-composite-aggregation)
- [Point-in-time searches](https://www.elastic.co/docs/api/doc/elasticsearch/v8/operation/operation-open-point-in-time)
- [Search pagination](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results)
