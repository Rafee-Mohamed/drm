import { describe as suite, expect, it } from 'vitest';
import {
  buildQueryModel,
  describe,
  entity,
  field,
  FieldType,
  many,
  object,
  one,
  type EntityDefinition,
  type Field,
  type RelationshipDefinition,
  type Schema,
} from '../../src/index.js';

// TypeScript needs an explicit definition for a recursive schema. Ordinary
// non-recursive declarations, such as the orders example, remain inferred.
interface EmployeeFields extends Schema {
  name: Field<FieldType.STRING, {}, false>;
  manager: RelationshipDefinition<
    EntityDefinition<EmployeeFields>,
    'one',
    { optional: true }
  >;
  reports: RelationshipDefinition<EntityDefinition<EmployeeFields>, 'many', {}>;
}

const employee: EntityDefinition<EmployeeFields> = entity('employee', {
  name: field(FieldType.STRING),
  manager: one(() => employee).optional(),
  reports: many(() => employee),
});

suite('cyclic entity graphs', () => {
  it('builds finite routes through a self relationship', () => {
    const qm = buildQueryModel(employee);

    expect(describe(qm.manager.manager.name).id).toBe(
      'employee.manager.manager.name',
    );
    expect(describe(qm.reports.manager.reports.name).collections).toEqual([
      'employee.reports',
      'employee.reports.manager.reports',
    ]);
  });

  it('keeps relationships inside ordinary objects lazy too', () => {
    const team = buildQueryModel(
      entity('team', {
        leadership: object({ manager: one(employee) }),
      }),
    );

    expect(describe(team.leadership.manager.manager.name).entity).toBe(
      'employee',
    );
  });
});
