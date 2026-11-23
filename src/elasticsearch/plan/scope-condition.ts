import type { Condition } from '../../condition/condition.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';

/**
 * Extract predicates that constrain contributors in one nested scope. AND can
 * safely combine independent scopes. A mixed-scope OR/NOT has no unambiguous
 * local projection, so it is rejected rather than silently changing its meaning.
 * The full condition is always retained separately for document qualification.
 */
export function scopeCondition(
  condition: Condition | undefined,
  scope: string,
  mapping: ElasticsearchMapping,
): Condition | undefined {
  if (!condition || !scope) {
    return undefined;
  }

  if (condition.kind === 'logical') {
    const children = condition.conditions.map((child) =>
      scopeCondition(child, scope, mapping),
    );
    const relevant = children.filter(
      (child): child is Condition => child !== undefined,
    );

    if (
      condition.op === 'or' &&
      relevant.length &&
      relevant.length !== children.length
    ) {
      throw new Error(
        'Analytics OR conditions crossing collection scopes require separate queries',
      );
    }

    return relevant.length ? { ...condition, conditions: relevant } : undefined;
  }

  if (condition.kind === 'not') {
    const child = scopeCondition(condition.condition, scope, mapping);

    if (child && containsOtherScope(condition.condition, scope, mapping)) {
      throw new Error(
        'Analytics NOT conditions crossing collection scopes require separate queries',
      );
    }

    return child ? { kind: 'not', condition: child } : undefined;
  }

  if (condition.kind === 'collection') {
    const path = mapping.relationship(condition.collection).path;

    if (path === scope) {
      return condition.condition;
    }

    if (scope.startsWith(`${path}.`)) {
      return scopeCondition(condition.condition, scope, mapping);
    }

    return path.startsWith(`${scope}.`) ? condition : undefined;
  }

  const path = mapping.scopes(condition.field).at(-1) ?? '';

  return path === scope || path.startsWith(`${scope}.`) ? condition : undefined;
}

function containsOtherScope(
  condition: Condition,
  scope: string,
  mapping: ElasticsearchMapping,
): boolean {
  if (condition.kind === 'logical') {
    return condition.conditions.some((child) =>
      containsOtherScope(child, scope, mapping),
    );
  }

  if (condition.kind === 'not') {
    return containsOtherScope(condition.condition, scope, mapping);
  }

  if (condition.kind === 'collection') {
    return mapping.relationship(condition.collection).path !== scope;
  }

  return (mapping.scopes(condition.field).at(-1) ?? '') !== scope;
}
