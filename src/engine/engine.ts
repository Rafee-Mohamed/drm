import type { Query } from '../query/query.js';
import type { QueryResult } from '../result/query-result.js';
import type { Compiler } from './compiler.js';
import type { Executor } from './executor.js';
import type { Transformer } from './transformer.js';

/**
 * Components sharing the same request, response, and compilation context types.
 * Function properties deliberately enforce strict parameter compatibility;
 * TypeScript's method syntax permits parameter bivariance and weaker checking.
 */
export interface EngineComponents<Request, RawResponse, Context> {
  readonly compiler: Compiler<Request, Context>;
  readonly executor: Executor<Request, RawResponse>;
  readonly transformer: Transformer<Request, RawResponse, Context>;
}

/**
 * Execute domain queries through a compatible set of backend components.
 *
 * @typeParam Request - Compiler output accepted by the executor.
 * @typeParam RawResponse - Executor output accepted by the transformer.
 * @typeParam Context - Per-compilation information shared by compiler/transformer.
 *
 * The query type is selected per execute() call, so one engine can be reused for
 * different queries while retaining their individual result types. Components
 * must support concurrent calls if the engine is shared across requests.
 */
export interface QueryEngine<Request, RawResponse, Context>
  extends EngineComponents<Request, RawResponse, Context> {
  readonly execute: <Q extends Query>(query: Q) => Promise<QueryResult<Q>>;
}
