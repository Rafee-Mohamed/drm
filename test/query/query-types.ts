import { expectTypeOf } from 'vitest';
import {
  avg,
  count,
  eq,
  group,
  QueryBuilder,
  type FetchedEntity,
  type GroupInput,
  type GroupValue,
  type AggregateValue,
  type Query,
} from '../../src/index.js';
import {
  qm,
  type Order,
  type Line,
} from '../../examples/retail-analytics/schema.js';

// This file is compiled, not executed. Positive assertions check that builder
// state and target types survive chaining; negative cases must fail to compile.
export function checkQueryTypes(): void {
  const plan = new QueryBuilder()
    .where(eq(qm.order.storeId, 1))
    .groupBy(qm.order.properties.value)
    .groupBy(qm.order.lines.rating)
    .count(qm.order.lines.rating)
    .avg(qm.order.lines.price)
    .fetch(qm.order)
    .limit(10)
    .build();

  expectTypeOf(plan.groups[0].field).toEqualTypeOf<
    typeof qm.order.properties.value
  >();
  expectTypeOf(plan.groups[1].field).toEqualTypeOf<
    typeof qm.order.lines.rating
  >();
  expectTypeOf(plan.aggregates[0].operation).toEqualTypeOf<'count'>();
  expectTypeOf(plan.aggregates[1].operation).toEqualTypeOf<'avg'>();
  expectTypeOf(plan.fetch.target).toEqualTypeOf<typeof qm.order>();
  expectTypeOf<GroupValue<(typeof plan.groups)[0]>>().toEqualTypeOf<string>();
  expectTypeOf<GroupValue<(typeof plan.groups)[1]>>().toEqualTypeOf<
    number | null
  >();
  expectTypeOf<
    AggregateValue<(typeof plan.aggregates)[0]>
  >().toEqualTypeOf<number>();
  expectTypeOf<AggregateValue<(typeof plan.aggregates)[1]>>().toEqualTypeOf<
    number | null
  >();
  expectTypeOf<
    FetchedEntity<typeof plan.fetch.target>
  >().toEqualTypeOf<Order>();

  const lineFetch = new QueryBuilder().fetch(qm.order.lines).build();

  expectTypeOf<
    FetchedEntity<typeof lineFetch.fetch.target>
  >().toEqualTypeOf<Line>();
  const aggregate = new QueryBuilder()
    .select(count(qm.line), avg(qm.line.price))
    .build();

  expectTypeOf(aggregate.fetch).toEqualTypeOf<undefined>();
  expectTypeOf(aggregate.aggregates[0].target).toEqualTypeOf<typeof qm.line>();

  const optionalGroup = new QueryBuilder().groupBy(qm.line.note).build();
  const arrayGroup = new QueryBuilder().groupBy(qm.order.tags).build();

  expectTypeOf<GroupValue<(typeof optionalGroup.groups)[0]>>().toEqualTypeOf<
    string | null
  >();
  expectTypeOf<GroupValue<(typeof arrayGroup.groups)[0]>>().toEqualTypeOf<
    string | null
  >();

  const groups: GroupInput[] = [qm.line.category, group(qm.line.rating)];

  new QueryBuilder()
    .groupBy(...groups)
    .count(qm.line)
    .build();

  expectTypeOf(plan).toMatchTypeOf<Query>();
  // @ts-expect-error a completed query has no builder methods
  plan.where(eq(qm.order.storeId, 1));
  // @ts-expect-error a completed query cannot be built again
  plan.build();

  // @ts-expect-error advanced generic states cannot be fabricated by callers
  new QueryBuilder<true>();
  // @ts-expect-error internal runtime state is not a public constructor argument
  new QueryBuilder({ groups: [], aggregates: [] });

  // @ts-expect-error where cannot be called twice
  new QueryBuilder().where(eq(qm.line.price, 1)).where(eq(qm.line.price, 2));
  // @ts-expect-error limits require fetch, not just aggregation
  new QueryBuilder().count(qm.line).limit(10);
  // @ts-expect-error there is no implicit primary entity to count
  new QueryBuilder().count();
  // @ts-expect-error entities cannot be used as scalar grouping fields
  new QueryBuilder().groupBy(qm.line);
  // @ts-expect-error a second fetch target is not permitted
  new QueryBuilder().fetch(qm.order).fetch(qm.line);
  // @ts-expect-error strings cannot be summed
  new QueryBuilder().sum(qm.line.category);
  // @ts-expect-error dates cannot be averaged
  new QueryBuilder().avg(qm.order.placedAt);
  // @ts-expect-error booleans cannot be minimized by numeric aggregates
  new QueryBuilder().min(qm.order.cancelled);
  // @ts-expect-error entities cannot be maximized
  new QueryBuilder().max(qm.line);
  // @ts-expect-error primitive arrays are fields, not fetchable entities
  new QueryBuilder().fetch(qm.order.tags);
  // @ts-expect-error select expects calculations rather than raw field projection
  new QueryBuilder().select(qm.line.price);
  // @ts-expect-error immutable plan cannot replace group expressions
  plan.groups[0] = group(qm.order.storeId);
  // @ts-expect-error a fetched Order is not an unrelated Line
  const wrong: FetchedEntity<typeof plan.fetch.target> = {} as Line;

  void wrong;
}
