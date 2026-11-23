# Query semantics

A query combines a filter, an ordered list of groups and metrics, and at most one
entity fetch. These rules define the answer independently of a database's response
format. The Elasticsearch adapter implements them through native scoped searches.

## Conditions

Use one `where()` clause with `and`, `or`, and `not`. Parentheses remain represented
in the condition tree; the compiler does not flatten them into an implicit sequence.

| Operation                | Accepted operands                           |
| ------------------------ | ------------------------------------------- |
| `eq`, `notEq`            | The field's scalar type; null when nullable |
| `gt`, `gte`, `lt`, `lte` | Numeric or Date fields; non-null operands   |
| `isIn`, `isNotIn`        | A list of compatible scalar operands        |
| `isTrue`, `isFalse`      | Boolean fields                              |
| `isNull`, `isNotNull`    | Field presence tests                        |

Primitive arrays compare their elements. Dates are supplied as `Date` and captured
as ISO values, so later mutation does not change the filter. Invalid finite numbers,
unsafe integers, wrong primitive types, and invalid dates are rejected at runtime.

Empty `and()` is true; empty `or()` is false. Empty membership is false for `isIn`
and true for `isNotIn`. Negation applies to the entire enclosed expression.

## Correlating related records

These predicates can match different lines in the same order:

```ts
and(eq(qm.order.lines.category, 'books'), eq(qm.order.lines.rating, 2));
```

Use `within()` when one related element must satisfy both conditions:

```ts
within(
  qm.order.lines,
  and(eq(qm.order.lines.category, 'books'), eq(qm.order.lines.rating, 2)),
);
```

`not(within(...))` means no related element satisfies the enclosed condition.
A negative field predicate stays inside that implicit element test:
`notEq(lines.category, 'books')` can match an order with a non-book line.
`not(eq(lines.category, 'books'))` instead excludes orders containing any book line.

Nested `within()` calls preserve their parent/child relationship. References from
an unrelated route cannot be used inside a collection scope.

## Qualification and contributors

The complete filter first qualifies stored documents. For related grouping,
metrics, and related fetches, predicates applying to that relationship also
restrict contributing entities. For example:

```ts
new QueryBuilder()
  .where(eq(qm.order.properties.propertyId, propertyIds.region))
  .groupBy(qm.order.properties.value)
  .count(qm.order)
  .build();
```

Only region property values become groups. A checkout-channel property on the same
order does not become an extra group. Fetching an Order still returns that complete
Order entity, including its properties and lines. Fetching a Line returns matching
Line entities rather than their enclosing orders.

This distinction also explains why independent related predicates can qualify an
order while no individual line satisfies all of the line-level contributor filters.
Use `within()` whenever qualification itself must require the same element.

AND across scopes and Boolean groups within one scope are supported. A nested
analytics selector cannot currently project OR or negated combinations that mix
its scope with independent ancestor/sibling predicates. Such analytics raise a
clear error instead of replacing the missing branch with true or false. The same
condition tree can still qualify a plain document fetch or document-level metric.
This restriction is checked during compilation, before database execution.

## Grouping

`groupBy(a, b)` and `groupBy(a).groupBy(b)` describe the same ordered grouping list.
Each result row represents one final combination. All requested metrics belong to
that combination. Repeated fields are rejected.

The adapter pages composite buckets internally. Groups are returned in ascending
key order, with missing keys first. Missing/null optional values and empty primitive
arrays form a null bucket; an absent collection has no related entities to group.
A missing required scalar value is an invalid domain response, not an invented null.

`GroupValue<typeof expression>` reflects field type, nullability, optional parents,
and empty-array possibilities. Dates are restored as `Date`; Boolean keys are
restored as Boolean values.

## Metrics

| Expression      | Meaning                                         | Empty input |
| --------------- | ----------------------------------------------- | ----------- |
| `count(entity)` | Number of matching entity instances             | `0`         |
| `count(field)`  | Number of populated scalar/array-element values | `0`         |
| `sum(field)`    | Sum of numeric values                           | `0`         |
| `avg(field)`    | Average numeric value                           | `null`      |
| `min(field)`    | Smallest numeric value                          | `null`      |
| `max(field)`    | Largest numeric value                           | `null`      |

Numeric metrics accept integer/float fields, including nullable numeric fields.
Nulls do not contribute. They do not accept string, Boolean, Date, or entity targets.
An entity count is distinct from counting one of its nullable fields.

The Elasticsearch adapter rejects counts of STRING/TXT arrays. Keyword indexing
discards repeated values within one document, so native value counts cannot recover
the number of original array elements. Grouping these arrays and fetching their
original values remain supported; numeric-array counts preserve repeated elements.

A related object entity needs an indexed, required, non-null scalar field to
establish its presence for an entity count. Nullable fields or arrays alone are
insufficient: an entity can exist while those fields have no indexed values. Such
counts are rejected during compilation. Counts and other metrics are validated
before constructing the common result.

## Fetching

`fetch(entity)` selects the output entity. It can be a direct entry point or a path
through other entities, provided the storage mapping defines its route. Returned
records match `Model<typeof entityDefinition>` recursively.

`limit(n)` requires fetch and accepts a non-negative safe integer. It caps fetched
entities per final group. Zero returns no records but leaves grouping and metrics
unchanged. Omitting it retrieves all matching entities within the executor budgets.
Fetch order is storage traversal order; no business ordering is promised.

The decoder distinguishes `property?: T` from `property: T | null`. It discards
unmapped storage extras, validates primitive types and relationships, and converts
Date fields. The returned data remains ordinary application data.

## Results

```ts
interface QueryResult<Q extends Query> {
  readonly query: Q;
  readonly rows: readonly ResultRow<Q>[];
}
```

A row contains:

- `groups`: ordered `{ expression, value }` pairs.
- `aggregates`: ordered `{ expression, value }` pairs.
- `fetch`: `{ target, records }` when requested, otherwise `undefined`.

Use `describe()` to read the domain path carried by an expression's reference:

```ts
for (const group of row.groups) {
  const field = describe(group.expression.field);

  console.log(field.path, group.value);
}
```

The path identifies the requested domain field; its physical storage path stays
in the adapter mapping.

Without groups, there is one result row, even for empty input. With groups, no
matching groups means no rows. Optional aliases live on their expressions. They
do not become required application-specific keys in the response contract.

A query's exact type survives `engine.execute(query)`. Runtime response validation
is still essential: TypeScript cannot prove that stored data or network responses
satisfy the declared schema.

## Current boundaries

This release supports read-only conditions, terms-like distinct-value groups,
count/numeric metrics, and entity fetching across mapped relationships. HAVING,
histogram grouping, user-facing group pagination, sorting/projection expressions,
computed arithmetic metrics, joins between separately stored indexes, and automatic
fallback between databases are not included. These require explicit semantics and
backend capability checks rather than silently approximate behavior.
