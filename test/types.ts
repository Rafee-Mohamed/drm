import {
  array,
  many,
  one,
  entity,
  eq,
  field,
  FieldType,
  gt,
  isFalse,
  isIn,
  type Model,
} from '../src/index.js';
import { order } from '../examples/retail-analytics/schema.js';

const child = entity('child', { id: field(FieldType.INT) });

const sample = entity('sample', {
  id: field(FieldType.INT),
  tags: array(FieldType.STRING),
  score: field(FieldType.FLOAT).nullable(),
  note: field(FieldType.STRING).optional(),
  children: many(child),
  owner: one(child).optional().nullable(),
});

// Compiled by tsc, not executed. Each expected error guards the public contract.
export function checkTypes(): void {
  const data: Model<typeof sample> = {
    id: 1,
    tags: ['gift'],
    score: null,
    children: [{ id: 2 }],
  };

  data.owner = { id: 2 };
  data.owner = null;
  void data;
  eq(order.storeId, 1);
  eq(order.lines.rating, null);
  isIn(order.tags, ['gift']);
  gt(order.placedAt, new Date());

  // @ts-expect-error field type must not widen to accommodate its operand
  eq(order.storeId, '1');
  // @ts-expect-error array membership uses the element type
  isIn(order.tags, [1]);
  // @ts-expect-error equality on arrays also uses the element type
  eq(order.tags, ['gift']);
  // @ts-expect-error boolean checks reject numeric fields
  isFalse(order.storeId);
  // @ts-expect-error ordered comparisons reject string fields
  gt(order.lines.category, 'books');
  // @ts-expect-error date comparisons reject strings
  gt(order.placedAt, '2025-01-01');
  // @ts-expect-error ordered comparisons reject null
  gt(order.lines.rating, null);
  // @ts-expect-error non-nullable fields reject null
  eq(order.storeId, null);
  // @ts-expect-error missing schema properties are not queryable
  eq(order.missing, 1);
  // @ts-expect-error primitive arrays remain arrays in entity data
  const invalid: Model<typeof sample> = { ...data, tags: 'gift' };
  // @ts-expect-error nullable does not make the field optional
  const missing: Model<typeof sample> = { id: 1, tags: [], children: [] };
  // @ts-expect-error an optional string is not implicitly nullable
  const wrongNull: Model<typeof sample> = { ...data, note: null };

  // @ts-expect-error single relationships are not arrays
  data.owner = [{ id: 2 }];
  // @ts-expect-error entity relationships retain the target's field types
  data.children = [{ id: 'wrong' }];
  void [invalid, missing, wrongNull];
}
