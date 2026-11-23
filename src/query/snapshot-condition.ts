import type { Condition, LogicalCondition } from '../condition/condition.js';
import {
  describe,
  type DomainReference,
  type ManyReference,
} from '../schema/reference.js';
import { snapshotLeaf } from './condition-leaf.js';

// A within() child must follow the same traversal route as its collection.
// Matching only entity names would also accept an unrelated route to that entity.
function assertInside(reference: DomainReference, scope?: ManyReference): void {
  if (!scope) {
    return;
  }

  const parent = describe(scope);
  const child = describe(reference);
  const inside =
    parent.owner === child.owner &&
    parent.path.every((part, index) => child.path[index] === part);

  if (!inside) {
    throw new Error(`Condition inside ${parent.id} references another scope`);
  }
}

/**
 * Snapshot caller-owned nodes without changing parentheses or relationship
 * scope. A reused subtree is valid; only a cycle on the current path is invalid.
 */
class ConditionSnapshot {
  private readonly visiting = new Set<Condition>();

  visit(node: Condition, scope?: ManyReference): Condition {
    if (!node || typeof node !== 'object') {
      throw new Error('Expected a condition');
    }

    if (this.visiting.has(node)) {
      throw new Error('A condition tree cannot contain cycles');
    }

    this.visiting.add(node);
    const result = Object.freeze(this.copy(node, scope));

    this.visiting.delete(node);

    return result;
  }

  private logical(
    node: LogicalCondition,
    scope?: ManyReference,
  ): LogicalCondition {
    if (!['and', 'or'].includes(node.op)) {
      throw new Error(`Unknown condition operator: ${String(node.op)}`);
    }

    if (!Array.isArray(node.conditions)) {
      throw new Error('Logical conditions require a condition array');
    }

    return {
      kind: 'logical',
      op: node.op,
      conditions: Object.freeze(
        node.conditions.map((child) => this.visit(child, scope)),
      ),
    };
  }

  private copy(node: Condition, scope?: ManyReference): Condition {
    switch (node.kind) {
      case 'logical':
        return this.logical(node, scope);
      case 'not':
        return { kind: 'not', condition: this.visit(node.condition, scope) };
      case 'collection': {
        const info = describe(node.collection);

        if (info.kind !== 'entity' || info.cardinality !== 'many') {
          throw new Error(
            'A collection condition requires a many relationship',
          );
        }

        assertInside(node.collection, scope);

        return {
          kind: 'collection',
          collection: node.collection,
          condition: this.visit(node.condition, node.collection),
        };
      }

      case 'comparison':
      case 'membership':
      case 'presence':
        assertInside(node.field, scope);

        return snapshotLeaf(node);
      default:
        throw new Error('Unknown condition kind');
    }
  }
}

/**
 * Copy and validate the complete filter tree before attaching it to a query.
 * References are already immutable; condition nodes and operand arrays are copied
 * so callers can retain and modify their original objects safely.
 */
export function snapshotCondition(condition: Condition): Condition {
  return new ConditionSnapshot().visit(condition);
}
