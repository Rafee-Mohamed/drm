import type { Query } from '../query/query.js';
import type { QueryResult } from '../result/query-result.js';
import type { Compiler } from './compiler.js';
import type { Executor } from './executor.js';
import type { Transformer } from './transformer.js';
import type { QueryEngine } from './engine.js';

/**
 * Compose an engine. NoInfer makes downstream components check the types already
 * supplied upstream, rather than widening them to accommodate a mismatch:
 * compiler determines Request/Context, and executor determines RawResponse.
 * Component references are captured once; execution data stays local to each call.
 */
export function createQueryEngine<Request, RawResponse, Context>(components: {
  readonly compiler: Compiler<Request, Context>;
  readonly executor: Executor<NoInfer<Request>, RawResponse>;
  readonly transformer: Transformer<
    NoInfer<Request>,
    NoInfer<RawResponse>,
    NoInfer<Context>
  >;
}): QueryEngine<Request, RawResponse, Context> {
  const { compiler, executor, transformer } = components;

  return Object.freeze({
    compiler,
    executor,
    transformer,
    async execute<Q extends Query>(query: Q): Promise<QueryResult<Q>> {
      const compiled = compiler.compile(query);
      const response = await executor.execute(compiled.request);

      return transformer.transform(compiled, response);
    },
  });
}
