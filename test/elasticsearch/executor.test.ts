import { describe, expect, it } from 'vitest';
import { QueryBuilder } from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
} from '../../src/elasticsearch/index.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import { documents } from '../../examples/retail-analytics/data.js';
import { nativeResponse, stubClient } from './executor-fixture.js';

const compiler = new ElasticsearchCompiler(ordersMapping('test'));
const count = compiler.compile(
  new QueryBuilder().count(qm.order).build(),
).request;

describe('Elasticsearch execution resources', () => {
  it('uses a PIT, omits index on PIT requests, and closes the latest identifier', async () => {
    const stub = stubClient();
    const result = await new ElasticsearchExecutor(stub.client).execute(count);

    expect(stub.openPointInTime).toHaveBeenCalledExactlyOnceWith({
      index: 'test',
      keep_alive: '1m',
      allow_partial_search_results: false,
    });
    expect(stub.search.mock.calls[0]![0].pit).toEqual({
      id: 'initial',
      keep_alive: '1m',
    });
    expect(stub.search.mock.calls[0]![0]).not.toHaveProperty('index');
    expect(stub.closePointInTime).toHaveBeenCalledExactlyOnceWith({
      id: 'latest',
    });
    expect(result.rows).toHaveLength(1);
  });

  it('closes a PIT on search failure and preserves the original error', async () => {
    const original = new Error('search failed');
    const stub = stubClient(async () => {
      throw original;
    });

    stub.closePointInTime.mockRejectedValueOnce(new Error('close failed'));

    await expect(
      new ElasticsearchExecutor(stub.client).execute(count),
    ).rejects.toBe(original);
    expect(stub.closePointInTime).toHaveBeenCalledOnce();
  });

  it('rejects an incomplete snapshot and releases it before any search', async () => {
    const stub = stubClient();

    stub.openPointInTime.mockResolvedValueOnce({
      id: 'partial',
      _shards: { total: 2, successful: 1, skipped: 0, failed: 1 },
    });

    await expect(
      new ElasticsearchExecutor(stub.client).execute(count),
    ).rejects.toThrow('incomplete snapshot');
    expect(stub.search).not.toHaveBeenCalled();
    expect(stub.closePointInTime).toHaveBeenCalledExactlyOnceWith({
      id: 'partial',
    });
  });

  it('propagates cleanup failure when execution otherwise succeeded', async () => {
    const stub = stubClient();
    const error = new Error('close failed');

    stub.closePointInTime.mockRejectedValueOnce(error);

    await expect(
      new ElasticsearchExecutor(stub.client).execute(count),
    ).rejects.toBe(error);
  });

  it('rejects partial responses and still closes their latest PIT', async () => {
    const response = nativeResponse();

    response.timed_out = true;
    const stub = stubClient(async () => response);

    await expect(
      new ElasticsearchExecutor(stub.client).execute(count),
    ).rejects.toThrow('incomplete');
    expect(stub.closePointInTime).toHaveBeenCalledExactlyOnceWith({
      id: 'latest',
    });
  });

  it('enforces a request budget without returning partial results', async () => {
    const plan = compiler.compile(
      new QueryBuilder().count(qm.order).count(qm.order.id).build(),
    ).request;
    const stub = stubClient();

    await expect(
      new ElasticsearchExecutor(stub.client, { maxRequests: 1 }).execute(plan),
    ).rejects.toThrow('maxRequests');
    expect(stub.search).toHaveBeenCalledTimes(1);
    expect(stub.closePointInTime).toHaveBeenCalledOnce();
  });

  it('enforces final-row and fetched-record budgets', async () => {
    const grouped = compiler.compile(
      new QueryBuilder().groupBy(qm.order.storeId).build(),
    ).request;
    const buckets = nativeResponse();

    buckets.aggregations = {
      value: {
        buckets: [
          { key: { value: 1 }, doc_count: 1 },
          { key: { value: 2 }, doc_count: 1 },
        ],
      },
    };
    const groupStub = stubClient(async () => buckets);

    await expect(
      new ElasticsearchExecutor(groupStub.client, { maxRows: 1 }).execute(
        grouped,
      ),
    ).rejects.toThrow('maxRows');

    const fetched = compiler.compile(
      new QueryBuilder().fetch(qm.order).build(),
    ).request;
    const hits = nativeResponse();

    hits.hits.hits = documents.slice(0, 2).map((source, index) => ({
      _index: 'test',
      _source: source,
      sort: [index],
    }));
    const fetchStub = stubClient(async () => hits);

    await expect(
      new ElasticsearchExecutor(fetchStub.client, { maxRecords: 1 }).execute(
        fetched,
      ),
    ).rejects.toThrow('maxRecords');
  });

  it('rejects repeated group cursors instead of looping indefinitely', async () => {
    const plan = compiler.compile(
      new QueryBuilder().groupBy(qm.order.storeId).build(),
    ).request;
    const response = nativeResponse();

    response.aggregations = {
      value: {
        buckets: [{ key: { value: 1 }, doc_count: 1 }],
        after_key: { value: 1 },
      },
    };
    const stub = stubClient(async () => response);

    await expect(
      new ElasticsearchExecutor(stub.client).execute(plan),
    ).rejects.toThrow('repeated');
    expect(stub.closePointInTime).toHaveBeenCalledOnce();
  });
});
