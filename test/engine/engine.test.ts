import { describe, expect, it, vi } from 'vitest';
import {
  createQueryEngine,
  QueryBuilder,
  type Compiler,
  type Executor,
  type Transformer,
  type Query,
  type CompiledQuery,
} from '../../src/index.js';
import { qm } from '../../examples/retail-analytics/schema.js';
import {
  compiler,
  executor,
  transformer,
  type Request,
  type Response,
  type Context,
} from './fixtures.js';

const query = new QueryBuilder()
  .groupBy(qm.line.category)
  .count(qm.line)
  .build();

describe('query engine', () => {
  it('passes the original query, request, response, and context without replacement', async () => {
    const compiled = compiler.compile(query);
    const response = { values: [2, 4] };
    const result = { query, rows: [] };
    const compile = vi.fn((_query: Query) => compiled);
    const execute = vi.fn(async (_request: Request) => response);
    const transform = vi.fn(
      (
        _compiled: CompiledQuery<Query, Request, Context>,
        _response: Response,
      ) => result,
    );
    // The generic wrapper retains the caller's Q while observing actual arguments.
    const compiledQueries: CompiledQuery<Query, Request, Context>[] = [];
    const observedCompiler: Compiler<Request, Context> = {
      compile: (input) => {
        const output = { ...compile(input), query: input };

        compiledQueries.push(output);

        return output;
      },
    };
    const engine = createQueryEngine({
      compiler: observedCompiler,
      executor: { execute },
      transformer: {
        transform: (input, raw) => {
          transform(input, raw);

          return { ...result, query: input.query };
        },
      },
    });

    expect(await engine.execute(query)).toEqual(result);
    expect(compile).toHaveBeenCalledExactlyOnceWith(query);
    expect(execute).toHaveBeenCalledExactlyOnceWith(compiled.request);
    expect(transform.mock.calls[0]?.[0]).toBe(compiledQueries[0]);
    expect(transform.mock.calls[0]?.[0].context).toBe(compiled.context);
    expect(transform.mock.calls[0]?.[1]).toBe(response);
  });

  it('reuses one engine for different completed queries', async () => {
    const engine = createQueryEngine({ compiler, executor, transformer });
    const other = new QueryBuilder().groupBy(qm.order.storeId).build();

    expect((await engine.execute(query)).query).toBe(query);
    expect((await engine.execute(other)).query).toBe(other);
  });

  it('captures component references when composed', async () => {
    const components = { compiler, executor, transformer };
    const engine = createQueryEngine(components);

    components.executor = {
      execute: async () => {
        throw new Error('replaced');
      },
    };
    expect(Object.isFrozen(engine)).toBe(true);
    expect((await engine.execute(query)).query).toBe(query);
    expect(engine.executor).toBe(executor);
  });

  it('propagates compilation failures without executing or transforming', async () => {
    const error = new Error('invalid mapping');
    const execute = vi.fn(executor.execute);
    const transform = vi.fn();
    const failingCompiler: typeof compiler = {
      compile: () => {
        throw error;
      },
    };
    const engine = createQueryEngine({
      compiler: failingCompiler,
      executor: { execute },
      transformer: {
        transform: (compiled, response) => {
          transform(compiled, response);

          return transformer.transform(compiled, response);
        },
      },
    });

    await expect(engine.execute(query)).rejects.toBe(error);
    expect(execute).not.toHaveBeenCalled();
    expect(transform).not.toHaveBeenCalled();
  });

  it('propagates execution failures without transforming', async () => {
    const error = new Error('database unavailable');
    const transform = vi.fn();
    const engine = createQueryEngine({
      compiler,
      executor: {
        execute: async () => {
          throw error;
        },
      },
      transformer: {
        transform: (compiled, response) => {
          transform(compiled, response);

          return transformer.transform(compiled, response);
        },
      },
    });

    await expect(engine.execute(query)).rejects.toBe(error);
    expect(transform).not.toHaveBeenCalled();
  });

  it('propagates transformation failures', async () => {
    const error = new Error('missing aggregation');
    const engine = createQueryEngine({
      compiler,
      executor,
      transformer: {
        transform: () => {
          throw error;
        },
      },
    });

    await expect(engine.execute(query)).rejects.toBe(error);
  });

  it('keeps compilation context with its query when responses arrive out of order', async () => {
    let nextId = 0;
    const pending = new Map<number, (value: { id: number }) => void>();
    const observed: number[] = [];
    const concurrentCompiler: Compiler<{ id: number }, { id: number }> = {
      compile: (input) => {
        const id = ++nextId;

        return { query: input, request: { id }, context: { id } };
      },
    };
    const concurrentExecutor: Executor<{ id: number }, { id: number }> = {
      execute: ({ id }) => new Promise((resolve) => pending.set(id, resolve)),
    };
    const concurrentTransformer: Transformer<
      { id: number },
      { id: number },
      { id: number }
    > = {
      transform: (compiled, response) => {
        expect(compiled.context.id).toBe(response.id);
        observed.push(response.id);

        return { query: compiled.query, rows: [] };
      },
    };
    const engine = createQueryEngine({
      compiler: concurrentCompiler,
      executor: concurrentExecutor,
      transformer: concurrentTransformer,
    });
    const other = new QueryBuilder().groupBy(qm.line.rating).build();
    const first = engine.execute(query);
    const second = engine.execute(other);

    pending.get(2)!({ id: 2 });
    expect((await second).query).toBe(other);
    pending.get(1)!({ id: 1 });
    expect((await first).query).toBe(query);
    expect(observed).toEqual([2, 1]);
  });
});
