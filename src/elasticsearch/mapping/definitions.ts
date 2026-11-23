import type { FetchTarget } from '../../query/target.js';
import type { QueryField } from '../../schema/reference.js';

/** Map one domain field to its absolute indexed field path. */
export interface FieldMapping {
  readonly field: QueryField;
  /** Indexed field used for filters, grouping, and metrics. */
  readonly path: string;
  /**
   * Path in the returned document JSON. Defaults to path. For a text field
   * indexed as name.keyword, the original JSON value still lives at name.
   */
  readonly sourcePath?: string;
}

/**
 * Map a relationship to its absolute source path. many() relationships must be
 * stored as nested documents to preserve correlations between their properties.
 * one() relationships use ordinary objects. Paths belong to storage, not schema.
 */
export interface RelationshipMapping {
  readonly relationship: FetchTarget;
  readonly path: string;
  readonly nested: boolean;
}

/** Configuration for one document layout; the domain itself has no storage root. */
export interface MappingOptions {
  readonly index: string;
  readonly document: FetchTarget;
  readonly fields: readonly FieldMapping[];
  /** Give independent entity entry points a route through this storage layout. */
  readonly entryPoints?: readonly {
    readonly entity: FetchTarget;
    readonly through: FetchTarget;
  }[];
  readonly relationships?: readonly RelationshipMapping[];
}

/** Physical paths use plain property segments, also readable from _source. */
export function assertPath(path: string): void {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*$/.test(path)) {
    throw new Error(`Invalid Elasticsearch field path: ${path}`);
  }

  if (
    path
      .split('.')
      .some((key) => ['__proto__', 'constructor', 'prototype'].includes(key))
  ) {
    throw new Error(`Reserved Elasticsearch field path: ${path}`);
  }
}
