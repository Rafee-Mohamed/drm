import type {
  ComparisonCondition,
  MembershipCondition,
  PresenceCondition,
} from '../condition/condition.js';
import { FieldType } from '../schema/field-type.js';
import { assertField, describe } from '../schema/reference.js';
import { snapshotValue } from './condition-value.js';

/** Terminal conditions with operands, rather than nested Boolean expressions. */
type ConditionLeaf =
  | ComparisonCondition
  | MembershipCondition
  | PresenceCondition;

function assertOperator(op: string, allowed: readonly string[]): void {
  if (!allowed.includes(op)) {
    throw new Error(`Unknown condition operator: ${String(op)}`);
  }
}

function comparison(node: ComparisonCondition): ComparisonCondition {
  assertOperator(node.op, ['eq', 'not_eq', 'gt', 'gte', 'lt', 'lte']);
  const value = snapshotValue(node.field, node.value);

  if (node.op !== 'eq' && node.op !== 'not_eq') {
    const type = describe(node.field).type;

    if (
      value === null ||
      ![FieldType.INT, FieldType.FLOAT, FieldType.DATE].includes(type)
    ) {
      throw new Error(
        'Ordered comparisons require non-null numeric or date operands',
      );
    }
  }

  return { kind: 'comparison', op: node.op, field: node.field, value };
}

function membership(node: MembershipCondition): MembershipCondition {
  assertOperator(node.op, ['in', 'not_in']);
  assertField(node.field);

  if (!Array.isArray(node.values)) {
    throw new Error('Membership conditions require a value array');
  }

  return {
    kind: 'membership',
    op: node.op,
    field: node.field,
    values: Object.freeze(
      node.values.map((value) => snapshotValue(node.field, value)),
    ),
  };
}

/**
 * Validate a terminal node and copy its operands into builder-owned state.
 * Structural condition types also allow hand-built objects, so validation cannot
 * assume the node was created by one of the public condition helpers.
 */
export function snapshotLeaf(node: ConditionLeaf): ConditionLeaf {
  switch (node.kind) {
    case 'comparison':
      return comparison(node);
    case 'membership':
      return membership(node);
    case 'presence':
      assertOperator(node.op, ['is_null', 'is_not_null']);
      assertField(node.field);

      return { kind: 'presence', op: node.op, field: node.field };
  }
}
