import {
  and,
  avg,
  count,
  eq,
  gte,
  isFalse,
  lte,
  or,
  QueryBuilder,
  within,
} from 'drm';
import { qm } from './schema.js';
import { propertyIds } from './variables.js';

// The property ID selects an application-defined variable, such as branch.
// Each OR branch describes one qualifying line, including its rating condition.
const ratingBuilder = new QueryBuilder()
  .where(
    and(
      eq(qm.order.storeId, 1),
      isFalse(qm.order.cancelled),
      eq(qm.order.properties.propertyId, propertyIds.region),
      or(
        within(
          qm.order.lines,
          and(
            eq(qm.order.lines.category, 'books'),
            gte(qm.order.lines.rating, 4),
          ),
        ),
        within(
          qm.order.lines,
          and(
            eq(qm.order.lines.category, 'home'),
            lte(qm.order.lines.rating, 2),
          ),
        ),
      ),
    ),
  )
  .groupBy(qm.order.properties.value, qm.order.lines.rating)
  .select(count(qm.order.lines.rating), avg(qm.order.lines.price))
  .fetch(qm.order)
  .limit(10);

// The completed query is passed to a compiler for database execution.
export const ratingsByRegion = ratingBuilder.build();
