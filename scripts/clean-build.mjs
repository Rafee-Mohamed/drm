/**
 * Remove the previous dist/ output before compilation so renamed or deleted
 * source files cannot leave obsolete modules in the package.
 */
import { rm } from 'node:fs/promises';

await rm(new URL('../dist/', import.meta.url), {
  recursive: true,
  force: true,
});
