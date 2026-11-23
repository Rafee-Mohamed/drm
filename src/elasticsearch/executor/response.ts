import type { SearchResponse } from '../plan/plan.js';
import { record } from '../transformer/read.js';

/** Never treat a partial response as a complete analytics answer. */
export function validateResponse(response: SearchResponse): void {
  if (
    response.timed_out ||
    response.terminated_early ||
    response._shards.failed > 0
  ) {
    throw new Error('Elasticsearch returned an incomplete response');
  }
}

export function aggregation(
  response: SearchResponse,
  path: readonly string[],
): Record<string, unknown> {
  validateResponse(response);
  let node = record(response.aggregations, 'aggregations');

  for (const name of path) {
    node = record(node[name], name);
  }

  return node;
}
