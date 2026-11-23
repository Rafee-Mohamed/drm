import type { Condition } from '../../condition/condition.js';
import type { FetchTarget } from '../../query/target.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import { readPath, record } from '../transformer/read.js';
import type { Binding } from './bindings.js';
import type { SourceSelection } from './plan.js';
import { scopeCondition } from './scope-condition.js';
import { SourceEvaluator, type SourceFrame } from './source-evaluator.js';

/** Select fetch targets along a route, preserving ancestor and sibling constraints. */
export class SourceSelector {
  private readonly evaluator: SourceEvaluator;

  constructor(
    private readonly mapping: ElasticsearchMapping,
    private readonly condition: Condition | undefined,
    private readonly target: FetchTarget,
  ) {
    this.evaluator = new SourceEvaluator(mapping);

    for (const scope of mapping.scopes(target)) {
      scopeCondition(condition, scope, mapping);
    }
  }

  select(
    source: unknown,
    bindings: readonly Binding[],
  ): readonly SourceSelection[] {
    let frames: readonly SourceFrame[] = [
      { source: record(source, '_source'), prefix: '' },
    ];

    for (const scope of this.mapping.scopes(this.target)) {
      frames = frames
        .flatMap((frame) => this.evaluator.children(scope, frame))
        .filter((frame) => this.accept(frame, bindings));
    }

    const path = this.mapping.path(this.target);

    return frames.flatMap((frame) => {
      const value =
        path === frame.prefix
          ? frame.source
          : readPath(frame.source, path, frame.prefix);

      return value === null || value === undefined
        ? []
        : [{ source: value, prefix: path }];
    });
  }

  private accept(frame: SourceFrame, bindings: readonly Binding[]): boolean {
    const condition = scopeCondition(
      this.condition,
      frame.prefix,
      this.mapping,
    );

    if (condition && !this.evaluator.matches(condition, frame)) {
      return false;
    }

    const children = new Set<string>();

    for (const binding of bindings) {
      const scopes = this.mapping.scopes(binding.field);
      const position = scopes.indexOf(frame.prefix) + 1;

      if (!position) {
        continue;
      }

      const next = scopes[position];

      if (next) {
        children.add(next);
      } else if (!this.evaluator.bound(binding.field, binding.value, frame)) {
        return false;
      }
    }

    for (const path of children) {
      if (
        !this.evaluator
          .children(path, frame)
          .some((child) => this.accept(child, bindings))
      ) {
        return false;
      }
    }

    return true;
  }
}
