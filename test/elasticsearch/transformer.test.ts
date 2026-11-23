import { describe, expect, it } from 'vitest';
import { QueryBuilder } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchTransformer,
  type SearchResponse,
  type ElasticsearchResponse,
} from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { qm } from '../../examples/retail-analytics/schema.js';

const mapping = ordersMapping('orders');
const compiler = new ElasticsearchCompiler(mapping);
const transformer = new ElasticsearchTransformer(mapping);
const compiled = compiler.compile(new QueryBuilder().count(qm.order).build());

function response(): SearchResponse {
  return {
    took: 1,
    timed_out: false,
    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
    hits: { hits: [], total: { value: 3, relation: 'eq' }, max_score: null },
    aggregations: { value: { doc_count: 3 } },
  };
}

function wrap(raw: SearchResponse): ElasticsearchResponse {
  return { rows: [{ bindings: [], metrics: [raw], fetchPages: [] }] };
}

describe('Elasticsearch response validation', () => {
  it('retains original expressions and native values', () => {
    const result = transformer.transform(compiled, wrap(response()));

    expect(result.query).toBe(compiled.query);
    expect(result.rows[0]!.aggregates[0].expression).toBe(
      compiled.query.aggregates[0],
    );
    expect(result.rows[0]!.aggregates[0].value).toBe(3);
  });

  it.each(['timeout', 'failed shard', 'early termination'])(
    'rejects %s responses',
    (failure) => {
      const raw = response();

      if (failure === 'timeout') {
        raw.timed_out = true;
      }

      if (failure === 'failed shard') {
        raw._shards.failed = 1;
      }

      if (failure === 'early termination') {
        raw.terminated_early = true;
      }

      expect(() => transformer.transform(compiled, wrap(raw))).toThrow(
        'incomplete',
      );
    },
  );

  it('rejects missing and invalid count values', () => {
    const raw = response();

    raw.aggregations = {};

    expect(() => transformer.transform(compiled, wrap(raw))).toThrow();

    for (const value of [-1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      raw.aggregations = { value: { doc_count: value } };

      expect(() => transformer.transform(compiled, wrap(raw))).toThrow();
    }
  });

  it('requires matching context, mapping, and row shape', () => {
    const raw = wrap(response());
    const other = new ElasticsearchTransformer(ordersMapping('other'));

    expect(() => other.transform(compiled, raw)).toThrow('storage mapping');
    expect(() =>
      transformer.transform(
        { ...compiled, context: { ...compiled.context, metricPaths: [] } },
        raw,
      ),
    ).toThrow('context');
    expect(() =>
      transformer.transform(compiled, {
        rows: [{ bindings: [], metrics: [], fetchPages: [] }],
      }),
    ).toThrow('row');
  });

  it('rejects a binding for a different field even when its value type matches', () => {
    const grouped = compiler.compile(
      new QueryBuilder().groupBy(qm.order.storeId).build(),
    );

    expect(() =>
      transformer.transform(grouped, {
        rows: [
          {
            bindings: [{ field: qm.line.quantity, value: 1 }],
            metrics: [],
            fetchPages: [],
          },
        ],
      }),
    ).toThrow('group expression');
  });
});
