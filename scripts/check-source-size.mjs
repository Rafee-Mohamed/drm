/**
 * Enforce the 200-line limit for TypeScript files in src/, examples/, and test/.
 * Report oversized files and fail the structure check.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const maximumLines = 200;

async function checkDirectory(directory) {
  let valid = true;

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      valid = (await checkDirectory(path)) && valid;
      continue;
    }

    if (!entry.name.endsWith('.ts')) {
      continue;
    }

    const content = await readFile(path, 'utf8');
    const lines = content.trimEnd().split('\n').length;

    if (lines > maximumLines) {
      console.error(`${path}: ${lines} lines; maximum ${maximumLines}`);
      valid = false;
    }
  }

  return valid;
}

const checks = await Promise.all(
  ['src', 'examples', 'test'].map(checkDirectory),
);

if (checks.some((valid) => !valid)) {
  process.exitCode = 1;
}
