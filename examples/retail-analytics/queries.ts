import { QueryBuilder, and, eq, isFalse, within } from 'drm';
import { qm } from './schema.js';
import { customerPropertyNames, propertyIds } from './variables.js';
export { ratingsByRegion } from './query.js';

/** Active order/line counts and unit demand by category and store. */
export const activeDemand = new QueryBuilder()
  .where(isFalse(qm.order.cancelled))
  .groupBy(qm.line.category, qm.order.storeId)
  .count(qm.order)
  .count(qm.line)
  .sum(qm.line.quantity)
  .avg(qm.line.price)
  .build();

/** Audit recorded adjustments and inspect the lines to which they apply. */
export const adjustmentAudit = new QueryBuilder()
  .groupBy(qm.adjustment.kind, qm.line.category)
  .count(qm.order)
  .sum(qm.line.price)
  .sum(qm.adjustment.amount)
  .fetch(qm.line)
  .limit(5)
  .build();

/** Sum units for each application-defined region, excluding other variables. */
export const unitsByRegion = new QueryBuilder()
  .where(eq(qm.order.properties.propertyId, propertyIds.region))
  .groupBy(qm.order.properties.value)
  .count(qm.order)
  .sum(qm.line.quantity)
  .build();

/** Plain entity fetch, entered directly at Line rather than through Order. */
export const bookLines = new QueryBuilder()
  .where(eq(qm.line.category, 'books'))
  .fetch(qm.line)
  .build();

/** Fetch full orders for customers carrying the gold loyalty-tier property. */
export const goldCustomerOrders = new QueryBuilder()
  .where(
    within(
      qm.order.customer.properties,
      and(
        eq(
          qm.order.customer.properties.name,
          customerPropertyNames.loyaltyTier,
        ),
        eq(qm.order.customer.properties.value, 'gold'),
      ),
    ),
  )
  .fetch(qm.order)
  .build();
