import {
  array,
  buildQueryModel,
  entity,
  field,
  FieldType,
  many,
  object,
  one,
  type Model,
} from 'drm';

export const adjustmentSchema = entity('adjustment', {
  kind: field(FieldType.STRING),
  amount: field(FieldType.FLOAT),
});

export const lineSchema = entity('line', {
  productId: field(FieldType.STRING),
  category: field(FieldType.STRING),
  price: field(FieldType.FLOAT),
  quantity: field(FieldType.INT),
  rating: field(FieldType.INT).nullable(),
  note: field(FieldType.TXT).optional(),
  adjustments: many(adjustmentSchema),
});

export const propertySchema = entity('property', {
  propertyId: field(FieldType.INT),
  value: field(FieldType.STRING),
});

export const customerPropertySchema = entity('customerProperty', {
  name: field(FieldType.STRING),
  value: field(FieldType.STRING),
});

export const customerSchema = entity('customer', {
  id: field(FieldType.STRING),
  address: object({ city: field(FieldType.STRING) }),
  properties: many(customerPropertySchema),
});

// These relationships describe the domain, not an Elasticsearch document.
export const orderSchema = entity('order', {
  id: field(FieldType.STRING),
  storeId: field(FieldType.INT),
  placedAt: field(FieldType.DATE),
  cancelled: field(FieldType.BOOL),
  tags: array(FieldType.STRING),
  customer: one(customerSchema),
  properties: many(propertySchema),
  lines: many(lineSchema),
});

export type Order = Model<typeof orderSchema>;
export type Line = Model<typeof lineSchema>;

// Every registered entity is an entry point. No entity is designated primary.
export const qm = buildQueryModel({
  order: orderSchema,
  line: lineSchema,
  adjustment: adjustmentSchema,
  customer: customerSchema,
  property: propertySchema,
  customerProperty: customerPropertySchema,
});

export const order = qm.order;
