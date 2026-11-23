import { ElasticsearchMapping } from 'drm/elasticsearch';
import { qm } from './schema.js';

/** This storage layout renames properties while preserving the domain model. */
export function ordersMapping(index: string): ElasticsearchMapping {
  return new ElasticsearchMapping({
    index,
    document: qm.order,
    entryPoints: [
      { entity: qm.line, through: qm.order.lines },
      { entity: qm.adjustment, through: qm.order.lines.adjustments },
      { entity: qm.customer, through: qm.order.customer },
      { entity: qm.property, through: qm.order.properties },
      { entity: qm.customerProperty, through: qm.order.customer.properties },
    ],
    relationships: [
      { relationship: qm.order.customer, path: 'buyer', nested: false },
      {
        relationship: qm.order.customer.properties,
        path: 'buyer.properties',
        nested: true,
      },
      { relationship: qm.order.properties, path: 'attributes', nested: true },
      { relationship: qm.order.lines, path: 'items', nested: true },
      {
        relationship: qm.order.lines.adjustments,
        path: 'items.adjustments',
        nested: true,
      },
    ],
    fields: [
      { field: qm.order.id, path: 'order_id' },
      { field: qm.order.storeId, path: 'store_id' },
      { field: qm.order.placedAt, path: 'placed_at' },
      { field: qm.order.cancelled, path: 'cancelled' },
      { field: qm.order.tags, path: 'tags' },
      { field: qm.order.customer.id, path: 'buyer.customer_id' },
      { field: qm.order.customer.address.city, path: 'buyer.address.city' },
      {
        field: qm.order.customer.properties.name,
        path: 'buyer.properties.name',
      },
      {
        field: qm.order.customer.properties.value,
        path: 'buyer.properties.value',
      },
      { field: qm.order.properties.propertyId, path: 'attributes.id' },
      { field: qm.order.properties.value, path: 'attributes.value' },
      { field: qm.order.lines.productId, path: 'items.product_id' },
      { field: qm.order.lines.category, path: 'items.category' },
      { field: qm.order.lines.price, path: 'items.unit_price' },
      { field: qm.order.lines.quantity, path: 'items.quantity' },
      { field: qm.order.lines.rating, path: 'items.rating' },
      {
        field: qm.order.lines.note,
        path: 'items.note.keyword',
        sourcePath: 'items.note',
      },
      {
        field: qm.order.lines.adjustments.kind,
        path: 'items.adjustments.kind',
      },
      {
        field: qm.order.lines.adjustments.amount,
        path: 'items.adjustments.amount',
      },
    ],
  });
}
