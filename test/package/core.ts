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

// This file is compiled, never executed.
// @ts-expect-error package declarations must reject an incompatible operand
eq(model.price, 'ten');
