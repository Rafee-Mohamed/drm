/**
 * Check that local Markdown links in the README, development guide, docs, and
 * examples point to existing files. External URLs and anchors are not checked.
 */
import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

async function markdown(directory) {
  const result = [];

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      result.push(...(await markdown(path)));
    } else if (entry.name.endsWith('.md')) {
      result.push(path);
    }
  }

  return result;
}

const files = [
  'README.md',
  'DEVELOPMENT.md',
  ...(await markdown('docs')),
  ...(await markdown('examples')),
];

for (const file of files) {
  const content = (await readFile(file, 'utf8')).replace(/```[\s\S]*?```/g, '');

  for (const match of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = match[1].split('#')[0];

    if (!target || /^[a-z]+:/i.test(target)) {
      continue;
    }

    await access(resolve(dirname(file), target));
  }
}

console.log(`Verified local links in ${files.length} documentation files.`);
