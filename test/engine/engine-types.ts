import { expectTypeOf } from 'vitest';
import {
  createQueryEngine,
  QueryBuilder,
  type Compiler,
  type Executor,
  type Transformer,
  type QueryResult,
  type QueryEngine,
} from '../../src/index.js';
import { qm, type Order } from '../../examples/retail-analytics/schema.js';
import {
  compiler,
  executor,
  transformer,
  type Request,
  type Response,
  type Context,
} from './fixtures.js';

// Compiled by tsc, not run. Each negative assertion must remain a type error.
export function checkEngineTypes(): void {
  const engine = createQueryEngine({ compiler, executor, transformer });

  expectTypeOf(engine).toEqualTypeOf<QueryEngine<Request, Response, Context>>();
  const query = new QueryBuilder()
    .groupBy(qm.order.lines.category, qm.order.lines.rating)
    .count(qm.order.lines)
    .avg(qm.order.lines.price)
    .fetch(qm.order)
    .build();

  expectTypeOf(engine.execute(query)).toEqualTypeOf<
    Promise<QueryResult<typeof query>>
  >();
  type Row = QueryResult<typeof query>['rows'][number];
  expectTypeOf<Row['groups'][0]['value']>().toEqualTypeOf<string>();
  expectTypeOf<Row['groups'][1]['value']>().toEqualTypeOf<number | null>();
  expectTypeOf<Row['aggregates'][0]['value']>().toEqualTypeOf<number>();
  expectTypeOf<Row['aggregates'][1]['value']>().toEqualTypeOf<number | null>();
  expectTypeOf<Row['fetch']['records'][number]>().toEqualTypeOf<Order>();
  expectTypeOf<Row['groups'][0]['expression']['field']>().toEqualTypeOf<
    typeof qm.order.lines.category
  >();

  const other = new QueryBuilder().count(qm.line).build();

  expectTypeOf(engine.execute(other)).toEqualTypeOf<
    Promise<QueryResult<typeof other>>
  >();
  type OtherRow = QueryResult<typeof other>['rows'][number];
  expectTypeOf<OtherRow['groups']>().toEqualTypeOf<readonly []>();
  expectTypeOf<OtherRow['fetch']>().toEqualTypeOf<undefined>();
  // @ts-expect-error intermediate builders are not completed queries
  engine.execute(new QueryBuilder().fetch(qm.order));

  const narrowerExecutor: Executor<Request & { routing: string }, Response> = {
    execute: async () => ({ values: [] }),
  };

  // @ts-expect-error compiler does not produce the executor's required routing field
  createQueryEngine({ compiler, executor: narrowerExecutor, transformer });

  const wrongRequest: Executor<{ statement: string }, Response> = {
    execute: async () => ({ values: [] }),
  };

  // @ts-expect-error executor cannot accept the compiler's request
  createQueryEngine({ compiler, executor: wrongRequest, transformer });

  const wrongResponse: Executor<Request, { rows: string[] }> = {
    execute: async () => ({ rows: [] }),
  };

  // @ts-expect-error transformer cannot accept the executor's response
  createQueryEngine({ compiler, executor: wrongResponse, transformer });

  const wrongContext: Compiler<Request, { source: string }> = {
    compile: (input) => ({
      query: input,
      request: { index: 'test' },
      context: { source: 'test' },
    }),
  };

  // @ts-expect-error compiler context is incompatible with the transformer
  createQueryEngine({ compiler: wrongContext, executor, transformer });

  const narrowerTransformer: Transformer<
    Request,
    Response & { total: number },
    Context
  > = {
    transform: (compiled) => ({ query: compiled.query, rows: [] }),
  };

  // @ts-expect-error transformer requires response information not supplied by executor
  createQueryEngine({ compiler, executor, transformer: narrowerTransformer });

  const fixedQueryCompiler: Compiler<Request, Context> = {
    compile: () => ({
      // @ts-expect-error a compiler must preserve each caller's Q
      query: other,
      request: { index: 'test' },
      context: { paths: [] },
    }),
  };

  void fixedQueryCompiler;
  const fixedQueryTransformer: Transformer<Request, Response, Context> = {
    // @ts-expect-error a transformer must return the result for its own input query
    transform: () => ({ query: other, rows: [] }),
  };

  void fixedQueryTransformer;

  // Safe substitution: a component accepting a broader input can be composed.
  const generalExecutor: Executor<unknown, Response> = executorForUnknown();

  createQueryEngine({ compiler, executor: generalExecutor, transformer });
}

function executorForUnknown(): Executor<unknown, Response> {
  return { execute: async () => ({ values: [] }) };
}
