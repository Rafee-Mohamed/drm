import type { estypes } from '@elastic/elasticsearch';
import type { Condition } from '../../condition/condition.js';
import type { DomainReference } from '../../schema/reference.js';
import { ConditionCompiler } from '../compiler/condition.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import { BindingFilters, conjunction, type Binding } from './bindings.js';
import type { AfterKey, SearchOperation } from './plan.js';
import { scopeCondition } from './scope-condition.js';

/** Build root qualification and nested contributor filters from the same bindings. */
export class ScopedSearch {
  private readonly conditions: ConditionCompiler;
  private readonly bindings: BindingFilters;

  constructor(
    private readonly mapping: ElasticsearchMapping,
    private readonly condition: Condition | undefined,
  ) {
    this.conditions = new ConditionCompiler(mapping);
    this.bindings = new BindingFilters(mapping, (scope) => {
      const local = scopeCondition(condition, scope, mapping);

      return local ? this.conditions.compile(local, scope) : { match_all: {} };
    });
  }

  root(bindings: readonly Binding[]): estypes.QueryDslQueryContainer {
    return conjunction([
      this.condition
        ? this.conditions.compile(this.condition)
        : { match_all: {} },
      this.bindings.at('', bindings),
    ]);
  }

  operation(
    reference: DomainReference,
    aggregate: (after?: AfterKey) => estypes.AggregationsAggregationContainer,
  ): SearchOperation {
    const scopes = this.mapping.scopes(reference);

    // Validate scope projection now, not halfway through executing the query.
    for (const scope of scopes) {
      scopeCondition(this.condition, scope, this.mapping);
    }

    const path = scopes.flatMap((_, index) => [
      `scope_${index}`,
      `selection_${index}`,
    ]);

    return Object.freeze({
      path: Object.freeze([...path, 'value']),
      search: (bindings: readonly Binding[], after?: AfterKey) => {
        let aggs: Record<string, estypes.AggregationsAggregationContainer> = {
          value: aggregate(after),
        };

        for (let index = scopes.length - 1; index >= 0; index--) {
          const scope = scopes[index]!;

          aggs = {
            [`scope_${index}`]: {
              nested: { path: scope },
              aggs: {
                [`selection_${index}`]: {
                  filter: this.bindings.at(scope, bindings),
                  aggs,
                },
              },
            },
          };
        }

        return {
          index: this.mapping.index,
          size: 0,
          track_total_hits: true,
          query: this.root(bindings),
          aggs,
        };
      },
    });
  }
}
