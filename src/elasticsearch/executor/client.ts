import type { estypes } from '@elastic/elasticsearch';
import type { SearchRequest, SearchResponse } from '../plan/plan.js';

/**
 * Official-client operations used by the executor, returning response bodies.
 * Client satisfies this surface directly. Wrappers can instrument or rate-limit
 * native calls without reimplementing snapshot and plan execution behavior.
 */
export interface ElasticsearchClient {
  readonly search: (request: SearchRequest) => Promise<SearchResponse>;
  readonly openPointInTime: (
    request: estypes.OpenPointInTimeRequest,
  ) => Promise<estypes.OpenPointInTimeResponse>;
  readonly closePointInTime: (
    request: estypes.ClosePointInTimeRequest,
  ) => Promise<estypes.ClosePointInTimeResponse>;
}
