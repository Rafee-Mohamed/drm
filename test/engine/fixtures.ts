import type { Compiler, Executor, Transformer } from '../../src/index.js';

export interface Request {
  readonly index: string;
}

export interface Response {
  readonly values: readonly number[];
}

export interface Context {
  readonly paths: readonly string[];
}

// These components exercise orchestration only. They do not compile or interpret
// database queries; backend behavior belongs in its own integration tests.
export const compiler: Compiler<Request, Context> = {
  compile: (query) => ({
    query,
    request: { index: 'test' },
    context: { paths: [] },
  }),
};

export const executor: Executor<Request, Response> = {
  execute: async () => ({ values: [] }),
};

export const transformer: Transformer<Request, Response, Context> = {
  transform: (compiled) => ({ query: compiled.query, rows: [] }),
};
