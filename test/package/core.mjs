import assert from 'node:assert/strict';
import {
  entity,
  field,
  FieldType,
  buildQueryModel,
  QueryBuilder,
  eq,
} from 'drm';

const item = entity('item', {
  price: field(FieldType.INT),
});

export const model = buildQueryModel(item);
export const query = new QueryBuilder()
  .where(eq(model.price, 10))
  .count(model)
  .build();

assert.equal(query.aggregates[0].operation, 'count');
assert.equal(Object.isFrozen(query), true);
