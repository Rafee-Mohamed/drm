import type { estypes } from '@elastic/elasticsearch';
import type { Binding } from './bindings.js';

/** Native client types remain intact at every database call. */
export type SearchRequest = estypes.SearchRequest;
export type SearchResponse = estypes.SearchResponse<unknown>;
export type AfterKey = Record<string, estypes.FieldValue>;

/** A scoped aggregation template whose bindings are supplied during execution. */
export interface SearchOperation {
  readonly path: readonly string[];
  readonly search: (
    bindings: readonly Binding[],
    after?: AfterKey,
  ) => SearchRequest;
}

export interface SourceSelection {
  readonly source: unknown;
  readonly prefix: string;
}

export interface FetchOperation {
  readonly limit: number | undefined;
  readonly search: (
    bindings: readonly Binding[],
    after?: estypes.SortResults,
  ) => SearchRequest;
  readonly select: (
    source: unknown,
    bindings: readonly Binding[],
  ) => readonly SourceSelection[];
}

/**
 * A compiled program of parameterized native searches. Later bucket values are
 * unknown at compile time; templates bind them without rebuilding the domain DSL.
 */
export interface ElasticsearchRequest {
  readonly index: string;
  readonly groupFields: readonly Binding['field'][];
  readonly groups: readonly SearchOperation[];
  readonly metrics: readonly SearchOperation[];
  readonly fetch: FetchOperation | undefined;
}

/** Native responses are retained for validation and metric interpretation. */
export interface ExecutionRow {
  readonly bindings: readonly Binding[];
  readonly metrics: readonly SearchResponse[];
  readonly fetchPages: readonly SearchResponse[];
}

export interface ElasticsearchResponse {
  readonly rows: readonly ExecutionRow[];
}
