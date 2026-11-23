# Retail order analytics

This example follows a retailer operating several stores. Orders carry a customer,
purchased lines, application-defined order properties, and recorded line-level
adjustments. It demonstrates domain modelling, storage mapping, filtering related
records, cross-collection analytics, and fetching entities at different depths.

Everything here belongs to the application example. The framework has no built-in
concept of a store, category, rating, region, or loyalty tier.

## Domain

```mermaid
flowchart TD
  Order -->|customer: one| Customer
  Order -->|lines: many| Line
  Order -->|properties: many| OrderProperty
  Customer -->|properties: many| CustomerProperty
  Customer -->|address: object| Address
  Line -->|adjustments: many| Adjustment
```

| Concept           | Meaning                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Order             | A recorded purchase with store, date, cancellation state, and tags                          |
| Customer          | The person associated with the order, including address and custom properties               |
| Line              | One purchased product entry: category, unit price, quantity, optional note, nullable rating |
| Adjustment        | A signed amount recorded against a line; discount amounts are negative, fees positive       |
| Order property    | An application-defined variable captured with the order                                     |
| Customer property | A named customer attribute, such as loyalty tier                                            |
| Address           | A contained structured value; it is not an independently declared entity                    |

Line `productId` identifies the product; the line instance itself is an array
occurrence. Counting lines counts those entries, not distinct products. Counting
orders after grouping lines counts qualifying enclosing orders once each.

A quantity of two is still one line. `avg(line.price)` averages recorded unit-price
values across lines; it is not a quantity-weighted average or revenue calculation.
Adjustments in this example are amounts per line, rather than per unit.

See [schema.ts](schema.ts). `one(customer)` and `many(line)` express relationships;
`object({ city })` expresses the address value. `array(STRING)` declares primitive
tags. A rating can be `number | null`; a note may be absent (`note?: string`).

The registry exposes Order, Line, Adjustment, Customer, and property entities as
entry points. `qm.line.price` and `qm.order.lines.price` reach the same kind of
entity through different routes. The adapter explicitly resolves the direct Line
entry point through the stored Order layout.

## Custom variables

[variables.ts](variables.ts) assigns application meanings to ordinary values:

| Reference                           | Value  | Meaning               |
| ----------------------------------- | ------ | --------------------- |
| `propertyIds.region`                | `30`   | Captured order region |
| `propertyIds.checkoutChannel`       | `31`   | Checkout channel      |
| `customerPropertyNames.loyaltyTier` | `tier` | Customer loyalty tier |

A region is an OrderProperty record with ID 30. It is not a hardcoded Order field.
Queries filter the property identifier before grouping its value. Otherwise the
checkout-channel value `web` could become an unintended extra group.

## Storage

[elasticsearch.ts](elasticsearch.ts) maps domain references to indexed paths.
[index-mapping.ts](index-mapping.ts) defines the actual Elasticsearch index.

| Domain route              | Storage route                                                  |
| ------------------------- | -------------------------------------------------------------- |
| `order.id`                | `order_id`                                                     |
| `order.storeId`           | `store_id`                                                     |
| `order.customer`          | `buyer` object                                                 |
| `order.properties`        | `attributes` nested documents                                  |
| `order.lines`             | `items` nested documents                                       |
| `order.lines.price`       | `items.unit_price`                                             |
| `order.lines.adjustments` | `items.adjustments` nested documents                           |
| `order.lines.note`        | query field: `items.note.keyword`; returned JSON: `items.note` |

Elasticsearch-specific names and nesting live here, not in the domain descriptors.
`entryPoints` connect direct entity entry points to their stored relationship routes.
The framework does not automatically infer a storage join from an entity name.

The note is stored as a string such as `"gift wrap"`. Elasticsearch also indexes
it as a whole-string keyword field for exact filters and grouping. That indexed
field is named `items.note.keyword`, while the returned document JSON still holds
the value at `items.note`. The mapping uses `path` for the former and `sourcePath`
for the latter. See [indexed fields and returned JSON](../../docs/architecture.md#indexed-fields-and-returned-json).

## Data

[data.ts](data.ts) contains three orders:

| Order | Store | State     | Region | Lines                                                                                 |
| ----- | ----- | --------- | ------ | ------------------------------------------------------------------------------------- |
| one   | 1     | active    | north  | a: books, price 10, quantity 2, rating 5; b: home, price 20, quantity 1, rating 2     |
| two   | 1     | cancelled | south  | c: books, price 30, quantity 1, null rating; d: books, price 40, quantity 1, rating 4 |
| three | 2     | active    | north  | e: home, price 50, quantity 1, rating 1                                               |

Order one also has checkout channel `web`, and its customer has tier `gold`.
Line a has discount −1. Line d has fee +2 and note `gift wrap`. Other line notes are
absent. These details deliberately distinguish nulls, missing values, independent
related matches, and unrelated properties.

## Run

From the repository root:

```sh
npm ci
docker compose up -d --wait
npm run example:seed
npm run example
```

If Elasticsearch is already running, use it instead of starting compose. Set
`ELASTICSEARCH_URL` for another endpoint. The default example index is
`drm-retail-example`; use `ELASTICSEARCH_INDEX` to choose another. The seeder refuses
to overwrite an existing index. `ELASTICSEARCH_API_KEY` is optional.

The scripts create an official client, build the mapping, compose one engine, run
all example queries, and close the client. [run.ts](run.ts) prints group values,
metric values, and fetched-record counts. The library returns complete typed
results; printing is only an example concern.

## Queries and expected answers

[queries.ts](queries.ts) exports completed queries built with the public API.
The following tables use positional metric order from each query. Their answers
are checked against the real database by the integration suite.

### Active demand

Question: for non-cancelled orders, how many orders, lines, and units belong to each
category/store combination, and what is the average line unit price?

```ts
new QueryBuilder()
  .where(isFalse(qm.order.cancelled))
  .groupBy(qm.line.category, qm.order.storeId)
  .count(qm.order)
  .count(qm.line)
  .sum(qm.line.quantity)
  .avg(qm.line.price)
  .build();
```

| Category | Store | Orders | Lines | Units | Average unit price |
| -------- | ----- | ------ | ----- | ----- | ------------------ |
| books    | 1     | 1      | 1     | 2     | 10                 |
| home     | 1     | 1      | 1     | 1     | 20                 |
| home     | 2     | 1      | 1     | 1     | 50                 |

This crosses from line grouping to an order field and back to line metrics. Earlier
category constraints must remain in force during that traversal.

### Ratings by captured region

Question: for active store-1 orders, inspect highly rated books (rating ≥4) or
poorly rated home items (rating ≤2), grouped by captured region and rating.

The full [query.ts](query.ts) uses an OR of two `within(lines, ...)` conditions.
Each branch requires one line to satisfy both category and rating predicates.
The region property ID is also filtered, preventing channel values from entering
the grouping. Metrics are rating-value count and average line unit price; matching
full orders are fetched per group.

| Region | Rating | Rating count | Average price | Fetched order |
| ------ | ------ | ------------ | ------------- | ------------- |
| north  | 2      | 1            | 20            | one           |
| north  | 5      | 1            | 10            | one           |

The cancelled order and store-2 order do not qualify. The selected order's full
entity is returned, not a source object with its unrelated properties removed.

### Units by region

Question: across recorded orders, how many orders and units belong to each region?
This query includes cancelled orders because it audits captured data.

```ts
new QueryBuilder()
  .where(eq(qm.order.properties.propertyId, propertyIds.region))
  .groupBy(qm.order.properties.value)
  .count(qm.order)
  .sum(qm.line.quantity)
  .build();
```

| Region | Orders | Units |
| ------ | ------ | ----- |
| north  | 2      | 4     |
| south  | 1      | 2     |

`unitsByRegion` groups OrderProperty values and calculates a metric over the sibling
Line collection. The `web` property does not appear as a region.

### Adjustment audit

Question: which recorded adjustments exist, what parent categories do they affect,
and which lines should an auditor inspect? This audit includes cancelled orders.

```ts
new QueryBuilder()
  .groupBy(qm.adjustment.kind, qm.line.category)
  .count(qm.order)
  .sum(qm.line.price)
  .sum(qm.adjustment.amount)
  .fetch(qm.line)
  .limit(5)
  .build();
```

| Kind     | Category | Orders | Sum of line prices | Adjustment amount | Lines |
| -------- | -------- | ------ | ------------------ | ----------------- | ----- |
| discount | books    | 1      | 10                 | −1                | a     |
| fee      | books    | 1      | 40                 | 2                 | d     |

This starts two collections deep and returns to the parent Line for both a metric
and fetch. The unrelated lines on each order must not inflate the sum.

### Entity inspection

`bookLines` directly fetches Line entities where category is `books`: a, c, and d.
No explicit limit is specified, so internal paging retrieves all matches within
executor budgets. Fetch order should not be treated as a business sort order.

```ts
new QueryBuilder().where(eq(qm.line.category, 'books')).fetch(qm.line).build();
```

`goldCustomerOrders` filters one customer-property element whose name is `tier`
and value is `gold`, then fetches full Order entities. The answer is order one.

### Null completeness

Try grouping `qm.line.rating` and counting `qm.line`. It produces a null bucket
for line c, followed by ratings 1, 2, 4, and 5. Counting `qm.line.rating` instead
would give zero populated ratings in the null bucket.

Grouping the optional note produces a null bucket containing four lines and a
`gift wrap` bucket containing one. Indexed keyword paths and source paths differ,
but the returned note remains the original domain string.

## Read the result

For `activeDemand`, each row contains two group entries and four metric entries.
Each entry retains its original expression and typed value. For `adjustmentAudit`,
`row.fetch.records` is an array of Line data, including its adjustment arrays.

Use those expressions and values in whatever client consumes the result. Aliases
are optional conveniences; store/category/region names do not become mandatory
keys in DRM's common response.

For the rules behind qualification, contributor filtering, missing values, and
Boolean-scope restrictions, read [query semantics](../../docs/queries.md). For the
compiled execution plan and snapshot lifecycle, read
[architecture](../../docs/architecture.md).
