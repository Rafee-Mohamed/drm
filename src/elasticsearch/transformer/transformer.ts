import type { CompiledQuery } from '../../engine/compiled-query.js';
import type { Transformer } from '../../engine/transformer.js';
import type { Query } from '../../query/query.js';
import type { QueryResult } from '../../result/query-result.js';
import type {
  ElasticsearchContext,
  ElasticsearchRequest,
  ElasticsearchResponse,
} from '../compiler/context.js';
import { aggregation, validateResponse } from '../executor/response.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import type { ExecutionRow } from '../plan/plan.js';
import { SourceDecoder } from './source.js';
import { aggregateValue, groupValue } from './values.js';

/** Reconstruct typed expression/value rows from the plan's native responses. */
export class ElasticsearchTransformer
  implements
    Transformer<
      ElasticsearchRequest,
      ElasticsearchResponse,
      ElasticsearchContext
    >
{
  private readonly source: SourceDecoder;

  constructor(private readonly mapping: ElasticsearchMapping) {
    this.source = new SourceDecoder(mapping);
  }

  readonly transform = <Q extends Query>(
    compiled: CompiledQuery<Q, ElasticsearchRequest, ElasticsearchContext>,
    response: ElasticsearchResponse,
  ): QueryResult<Q> => {
    if (compiled.context.mapping !== this.mapping) {
      throw new Error(
        'Compiler and transformer must share their storage mapping',
      );
    }

    if (
      compiled.context.metricPaths.length !== compiled.query.aggregates.length
    ) {
      throw new Error('Compilation context does not match the query');
    }

    const rows = response.rows.map((row) => this.row(compiled, row));

    // Recursive execution produces arrays. Runtime validation establishes the
    // tuple positions and values required by the query-dependent public type.
    return Object.freeze({
      query: compiled.query,
      rows: Object.freeze(rows),
    }) as QueryResult<Q>;
  };

  private row(
    compiled: CompiledQuery<Query, ElasticsearchRequest, ElasticsearchContext>,
    row: ExecutionRow,
  ): object {
    const { query, context } = compiled;

    if (
      row.bindings.length !== query.groups.length ||
      row.metrics.length !== query.aggregates.length
    ) {
      throw new Error('Execution row does not match the query');
    }

    const groups = query.groups.map((expression, index) => {
      const binding = row.bindings[index]!;

      if (binding.field !== expression.field) {
        throw new Error(
          'Execution binding does not match its group expression',
        );
      }

      return Object.freeze({
        expression,
        value: groupValue(expression.field, binding.value),
      });
    });
    const aggregates = query.aggregates.map((expression, index) =>
      Object.freeze({
        expression,
        value: aggregateValue(
          expression,
          aggregation(row.metrics[index]!, context.metricPaths[index]!),
        ),
      }),
    );
    const fetch = query.fetch
      ? Object.freeze({
          target: query.fetch.target,
          records: Object.freeze(this.records(compiled, row)),
        })
      : undefined;

    return Object.freeze({
      groups: Object.freeze(groups),
      aggregates: Object.freeze(aggregates),
      fetch,
    });
  }

  private records(
    compiled: CompiledQuery<Query, ElasticsearchRequest, ElasticsearchContext>,
    row: ExecutionRow,
  ): readonly Record<string, unknown>[] {
    const operation = compiled.request.fetch;
    const target = compiled.query.fetch?.target;

    if (!operation || !target) {
      return [];
    }

    const result: Record<string, unknown>[] = [];

    for (const page of row.fetchPages) {
      validateResponse(page);

      for (const hit of page.hits.hits) {
        for (const selection of operation.select(hit._source, row.bindings)) {
          if (
            operation.limit !== undefined &&
            result.length >= operation.limit
          ) {
            return result;
          }

          result.push(
            this.source.decodeAt(target, selection.source, selection.prefix),
          );
        }
      }
    }

    return result;
  }
}
