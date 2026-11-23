import type { ElasticsearchClient } from '../../src/elasticsearch/index.js';
import { vi } from 'vitest';
import type {
  SearchRequest,
  SearchResponse,
} from '../../src/elasticsearch/index.js';

export function nativeResponse(): SearchResponse {
  return {
    took: 1,
    timed_out: false,
    _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
    hits: { hits: [], total: { value: 0, relation: 'eq' }, max_score: null },
    aggregations: { value: { doc_count: 0 } },
    pit_id: 'latest',
  };
}

export function stubClient(
  search: (request: SearchRequest) => Promise<SearchResponse> = async () =>
    nativeResponse(),
) {
  const stub = {
    openPointInTime: vi.fn(async () => ({
      id: 'initial',
      _shards: { total: 1, successful: 1, skipped: 0, failed: 0 },
    })),
    closePointInTime: vi.fn(async () => ({ succeeded: true, num_freed: 1 })),
    search: vi.fn(search),
  } satisfies ElasticsearchClient;

  return { ...stub, client: stub };
}
