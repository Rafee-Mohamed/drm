import type { Client } from '@elastic/elasticsearch';
import { expectTypeOf } from 'vitest';
import {
  createQueryEngine,
  QueryBuilder,
  type QueryEngine,
  type QueryResult,
} from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchTransformer,
  type ElasticsearchContext,
  type ElasticsearchClient,
  type ElasticsearchRequest,
  type ElasticsearchResponse,
} from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { qm, type Order } from '../../examples/retail-analytics/schema.js';

/** Compile-only checks: the engine retains the official client's boundary types. */
export function checkElasticsearchTypes(client: Client): void {
  expectTypeOf<Client>().toMatchTypeOf<ElasticsearchClient>();
  const mapping = ordersMapping('orders');
  const engine = createQueryEngine({
    compiler: new ElasticsearchCompiler(mapping),
    executor: new ElasticsearchExecutor(client),
    transformer: new ElasticsearchTransformer(mapping),
  });

  expectTypeOf(engine).toEqualTypeOf<
    QueryEngine<
      ElasticsearchRequest,
      ElasticsearchResponse,
      ElasticsearchContext
    >
  >();
  const query = new QueryBuilder()
    .groupBy(qm.order.storeId)
    .count(qm.order)
    .fetch(qm.order)
    .limit(10)
    .build();

  expectTypeOf(engine.execute(query)).toEqualTypeOf<
    Promise<QueryResult<typeof query>>
  >();
  type Row = QueryResult<typeof query>['rows'][number];
  expectTypeOf<Row['fetch']['records'][number]>().toEqualTypeOf<Order>();
  expectTypeOf<Row['groups'][0]['value']>().toEqualTypeOf<number>();
}
