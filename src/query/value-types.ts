import type { FieldValue, referenceMetadata } from '../schema/reference.js';
import type { AggregateExpression } from './aggregate.js';
import type { GroupExpression } from './group.js';

/** Infer the value carried by one group from its field reference. */
export type GroupValue<G extends GroupExpression> =
  | FieldValue<G['field']>
  | (G['field'][typeof referenceMetadata]['optional'] extends true
      ? null
      : never)
  | (G['field'][typeof referenceMetadata]['array'] extends true ? null : never);

/** Empty counts/sums are zero; average/minimum/maximum have no value when empty. */
export type AggregateValue<A extends AggregateExpression> =
  A['operation'] extends 'count' | 'sum' ? number : number | null;
