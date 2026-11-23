import type { ElasticsearchMapping } from '../mapping/mapping.js';

export type {
  ElasticsearchRequest,
  ElasticsearchResponse,
  SearchRequest,
  SearchResponse,
} from '../plan/plan.js';

/** Interpretation metadata is per compilation; it is never mutable engine state. */
export interface ElasticsearchContext {
  readonly mapping: ElasticsearchMapping;
  readonly metricPaths: readonly (readonly string[])[];
}
