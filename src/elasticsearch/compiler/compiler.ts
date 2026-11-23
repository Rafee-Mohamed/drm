import type { estypes } from '@elastic/elasticsearch';
import type { Compiler } from '../../engine/compiler.js';
import type { CompiledQuery } from '../../engine/compiled-query.js';
import {
  snapshotAggregate,
  type AggregateExpression,
} from '../../query/aggregate.js';
import type { Query } from '../../query/query.js';
import { FieldType } from '../../schema/field-type.js';
import type { Binding } from '../plan/bindings.js';
import { describe, type QueryField } from '../../schema/reference.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import { ScopedSearch } from '../plan/scoped-search.js';
import { SourceSelector } from '../plan/source-selector.js';
import type { FetchOperation, SearchOperation } from '../plan/plan.js';
import type { ElasticsearchContext, ElasticsearchRequest } from './context.js';

export interface CompilerOptions {
  /** Internal page size, not a limit on the number of returned groups or records. */
  readonly pageSize?: number;
}

/**
 * Compile exact aggregation/fetch templates. Reapplying all group bindings to
 * each later operation preserves earlier selections when a query crosses scopes.
 */
export class ElasticsearchCompiler
  implements Compiler<ElasticsearchRequest, ElasticsearchContext>
{
  private readonly pageSize: number;

  constructor(
    private readonly mapping: ElasticsearchMapping,
    options: CompilerOptions = {},
  ) {
    this.pageSize = options.pageSize ?? 500;

    if (!Number.isSafeInteger(this.pageSize) || this.pageSize < 1) {
      throw new Error('pageSize must be a positive safe integer');
    }
  }

  compile<Q extends Query>(
    query: Q,
  ): CompiledQuery<Q, ElasticsearchRequest, ElasticsearchContext> {
    if (!query.groups.length && !query.aggregates.length && !query.fetch) {
      throw new Error(
        'A query must request groups, aggregates, or fetched records',
      );
    }

    const scoped = new ScopedSearch(this.mapping, query.condition);
    const groups = query.groups.map(({ field }) => this.group(scoped, field));
    const metrics = query.aggregates.map((expression) =>
      this.metric(scoped, snapshotAggregate(expression)),
    );
    const fetch = this.fetch(scoped, query);
    const request: ElasticsearchRequest = Object.freeze({
      index: this.mapping.index,
      groupFields: Object.freeze(query.groups.map((group) => group.field)),
      groups: Object.freeze(groups),
      metrics: Object.freeze(metrics),
      fetch,
    });
    const context = Object.freeze({
      mapping: this.mapping,
      metricPaths: Object.freeze(metrics.map((metric) => metric.path)),
    });

    return Object.freeze({ query, request, context });
  }

  private group(scoped: ScopedSearch, field: QueryField): SearchOperation {
    const path = this.mapping.field(field);

    return scoped.operation(field, (after) => ({
      composite: {
        size: this.pageSize,
        sources: [
          {
            value: {
              terms: {
                field: path,
                missing_bucket: true,
                missing_order: 'first',
              },
            },
          },
        ],
        ...(after ? { after } : {}),
      },
    }));
  }

  private metric(
    scoped: ScopedSearch,
    expression: AggregateExpression,
  ): SearchOperation {
    if (describe(expression.target).kind === 'field') {
      const target = expression.target as QueryField;
      const info = describe(target);
      const field = this.mapping.field(target);

      // Keyword doc values discard repeated array entries. Counting those values
      // would undercount domain elements, so this adapter rejects that operation.
      if (
        expression.operation === 'count' &&
        info.array &&
        [FieldType.STRING, FieldType.TXT].includes(info.type)
      ) {
        throw new Error(
          'String-array counts are unsupported because keyword indexing discards repeated values',
        );
      }

      return scoped.operation(expression.target, () =>
        expression.operation === 'count'
          ? { value_count: { field } }
          : { stats: { field } },
      );
    }

    const target =
      expression.target as import('../../query/target.js').FetchTarget;
    const path = this.mapping.path(target);
    const nested = this.mapping.scopes(target).at(-1);
    const fields =
      path && path !== nested ? this.mapping.presenceFields(target) : [];

    if (path && path !== nested && !fields.length) {
      throw new Error(
        'Counting an object entity requires a required, non-null scalar presence field in its index mapping',
      );
    }

    const presence: estypes.QueryDslQueryContainer = fields.length
      ? {
          bool: {
            should: fields.map((field) => ({ exists: { field } })),
            minimum_should_match: 1,
          },
        }
      : { match_all: {} };

    return scoped.operation(target, () => ({ filter: presence }));
  }

  private fetch(
    scoped: ScopedSearch,
    query: Query,
  ): FetchOperation | undefined {
    if (!query.fetch) {
      return undefined;
    }

    const { target, limit } = query.fetch;
    const selector = new SourceSelector(this.mapping, query.condition, target);

    return Object.freeze({
      limit,
      search: (bindings: readonly Binding[], after?: estypes.SortResults) => ({
        index: this.mapping.index,
        size:
          limit === undefined
            ? this.pageSize
            : Math.min(this.pageSize, Math.max(1, limit)),
        sort: ['_shard_doc'],
        query: scoped.root(bindings),
        ...(after ? { search_after: after } : {}),
      }),
      select: (source: unknown, bindings: readonly Binding[]) =>
        selector.select(source, bindings),
    });
  }
}
