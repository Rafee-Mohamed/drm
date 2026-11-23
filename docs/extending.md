# Component contracts

An engine is composed from three interfaces. Backend-specific configuration belongs
to their implementations; domain queries and common results remain in the core.

```ts
interface Compiler<Request, Context> {
  readonly compile: <Q extends Query>(
    query: Q,
  ) => CompiledQuery<Q, Request, Context>;
}

interface Executor<Request, RawResponse> {
  readonly execute: (request: Request) => Promise<RawResponse>;
}

interface Transformer<Request, RawResponse, Context> {
  readonly transform: <Q extends Query>(
    compiled: CompiledQuery<Q, Request, Context>,
    response: RawResponse,
  ) => QueryResult<Q>;
}
```

`CompiledQuery` keeps the original query, the executable request, and interpretation
context together. Context can contain generated response paths, field decoding
information, or other backend details. It must not be a mutable shared workspace
for whichever query happens to execute next.

## Type compatibility

`createQueryEngine()` infers request/context from the compiler and response from
the executor. `NoInfer` prevents downstream components from widening those types
to accommodate a mismatch. Interface members are function properties, which retain
strict parameter checking; method bivariance would weaken these guarantees.

The engine's three parameters are fixed at composition time. `Q` is generic per
`execute()` call, allowing one engine to serve unrelated query shapes while
preserving each result type. A transformer's result must correspond to its input
query rather than one fixed query captured elsewhere.

TypeScript is structurally typed. Two components with the same shapes can still
have incompatible interpretation conventions. Use a specific context contract,
validate runtime interpretation data, and test the components together. The
Elasticsearch implementation also verifies that compiler and transformer share
their storage mapping.

## Replacing an executor

A pooled, rate-limited, or instrumented executor can implement the same
`Executor<Request, RawResponse>` interface. A wrapper should return the original
response type and propagate errors. It must preserve the request's semantics,
including snapshot and pagination behavior when handling execution plans.

For the included adapter, `ElasticsearchRequest` is a plan of native search
templates. `ElasticsearchExecutor` runs the complete plan, manages the PIT, and
returns an envelope containing native search responses. A replacement must execute
that plan rather than send the envelope directly to `client.search()`.

The caller supplies and owns the Elasticsearch `Client`. The executor does not
close that client after a query; it only closes the query's PIT. This allows a
single connection pool to serve multiple engines or concurrent executions.

## Replacing a compiler

A compiler can choose another native DSL strategy while preserving the same
request/context contracts. If its request program or response interpretation
changes, its executor or
transformer contracts should change accordingly, making mismatched composition a
type error.

A new compiler must preserve:

1. Boolean grouping and explicit collection correlation.
2. Every earlier grouping constraint when changing scopes.
3. Entity counts versus populated-value counts.
4. Empty-input metric identities and missing group values.
5. Fetch limits independently of aggregate inputs.
6. Query-dependent response expression order and types.

## Adding a database adapter

Implement mapping, compilation, execution, and transformation under a separate
backend module and export it through its own package entry point. Reuse the core
interfaces and result contract. Keep the backend client as an optional peer when
possible, so core consumers do not install unrelated drivers.

A domain relationship does not determine a physical join or denormalization
strategy. A new adapter must explicitly map those relationships to its storage
layout and report unsupported capabilities. The engine abstraction alone does not
make the same domain automatically executable against another database.

## Verification expected of an adapter

Use compile-time tests for incompatible component types and inferred results.
Use a real database fixture with hand-calculated answers for filters, scope changes,
missing data, groups, metrics, and fetching. Include errors and pagination behavior.
A mocked executor verifies orchestration, not database query correctness.
