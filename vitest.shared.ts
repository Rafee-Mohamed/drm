import { fileURLToPath } from 'node:url';

// Examples use the public package API. During development both tests and examples
// resolve to the same source modules, including their private metadata symbols.
export const resolve = {
  alias: [
    {
      find: /^drm\/elasticsearch$/,
      replacement: fileURLToPath(
        new URL('./src/elasticsearch/index.ts', import.meta.url),
      ),
    },
    {
      find: /^drm$/,
      replacement: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    },
  ],
};
