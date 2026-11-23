# Development

Use the Node version in `.nvmrc` and install dependencies:

```sh
npm ci
npm run check
```

`check` runs types, lint, unit tests, build, structure, documentation links, and
formatting. No database is required.

## Full verification

```sh
docker compose up -d --wait
npm run verify
```

`verify` adds real Elasticsearch tests, package-consumer checks, and the runnable
example. Use an existing server by setting `ELASTICSEARCH_URL`; the default is
`http://127.0.0.1:9200`. For another local port, set `ELASTICSEARCH_PORT` for compose
and update `ELASTICSEARCH_URL` accordingly. Package checks may need registry access.

## Tests

| Command                    | Coverage                                                                    |
| -------------------------- | --------------------------------------------------------------------------- |
| `npm run type-check`       | Inferred types and expected compile-time errors                             |
| `npm test`                 | Query behavior, validation, compilation, transformation, execution failures |
| `npm run test:integration` | Elasticsearch 8.17 answers, scope traversal, paging, snapshots              |
| `npm run check:package`    | Packed exports, runtime imports, declarations, optional client              |
| `npm run check:example`    | Seed/run scripts, overwrite refusal, unchanged sample data                  |

Type assertions live alongside runtime tests; Vitest alone does not check them.
Integration tests compare results with hand-calculated retail fixture answers and
create and remove their own indexes. Add a regression case with expected values
when fixing behavior, especially where unrelated records could inflate a result.

## Formatting and build

Run `npm run format` for Prettier and `npm run lint` for ESLint. Their checked-in
configurations define the style. TypeScript files are limited to 200 lines; keep
related concepts together and explain public contracts and non-obvious algorithms.

`npm run build` cleans and regenerates `dist/`. Keep generated files, tarballs, and
scratch output out of source control. Architecture and component contracts are in
[docs/architecture.md](docs/architecture.md) and [docs/extending.md](docs/extending.md).
