import type { ElasticsearchClient } from './client.js';
import type { SearchRequest, SearchResponse } from '../plan/plan.js';
import { validateResponse } from './response.js';

export interface ExecutorOptions {
  readonly maxRequests?: number;
  readonly maxRows?: number;
  readonly maxRecords?: number;
}

/** One execution owns its PIT and counters; engine instances hold no query state. */
export class SearchSession {
  readonly maxRows: number;
  readonly maxRecords: number;
  private readonly maxRequests: number;
  private requests = 0;
  private id: string | undefined;

  constructor(
    private readonly client: ElasticsearchClient,
    options: ExecutorOptions,
  ) {
    this.maxRequests = this.limit(options.maxRequests ?? 10000);
    this.maxRows = this.limit(options.maxRows ?? 10000);
    this.maxRecords = this.limit(options.maxRecords ?? 100000);
  }

  async open(index: string): Promise<void> {
    const opened = await this.client.openPointInTime({
      index,
      keep_alive: '1m',
      allow_partial_search_results: false,
    });

    this.id = opened.id;

    if (opened._shards?.failed) {
      throw new Error('Elasticsearch opened an incomplete snapshot');
    }
  }

  async search(request: SearchRequest): Promise<SearchResponse> {
    this.requests += 1;

    if (this.requests > this.maxRequests) {
      throw new Error(
        'Query exceeds maxRequests; increase the executor budget',
      );
    }

    if (!this.id) {
      throw new Error('Search session is not open');
    }

    // PIT fixes a consistent index view across group pages, metrics, and fetches.
    const { index: _index, ...body } = request;
    const response = await this.client.search({
      ...body,
      allow_partial_search_results: false,
      pit: { id: this.id, keep_alive: '1m' },
    });

    this.id = response.pit_id ?? this.id;
    validateResponse(response);

    return response;
  }

  async close(): Promise<void> {
    if (this.id) {
      await this.client.closePointInTime({ id: this.id });
      this.id = undefined;
    }
  }

  private limit(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Error('Executor budgets must be positive safe integers');
    }

    return value;
  }
}
