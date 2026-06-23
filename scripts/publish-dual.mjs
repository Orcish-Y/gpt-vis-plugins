#!/usr/bin/env node

/**
 * Dual-name publish script.
 *
 * For each package under packages/*, publishes the build output under BOTH
 * the new name (e.g. markdown-it-gpt-vis) and the legacy name
 * (e.g. @gpt-vis-plugin/markdown-it), so existing users are not broken.
 *
 * Usage:
 *   node scripts/publish-dual.mjs                 # all 3 packages
 *   node scripts/publish-dual.mjs markdown-it      # single package (dir name)
 *   pnpm publish:dual                             # via npm script
 *
 * Requires: packages already built (pnpm build).
 */

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const PACKAGES_DIR = resolve(ROOT, 'packages');

/** Mapping from current package directory name → old npm name */
const OLD_NAMES = {
  'markdown-it': '@gpt-vis-plugin/markdown-it',
  marked: '@gpt-vis-plugin/marked',
  rehype: '@gpt-vis-plugin/rehype',
};

function log(msg) {
  console.log(`\x1b[36m[dual-publish]\x1b[0m ${msg}`);
}

function error(msg) {
  console.error(`\x1b[31m[dual-publish]\x1b[0m ${msg}`);
}

/**
 * Read and parse a package.json, returning [parsed, raw].
 */
function readPkg(dir) {
  const path = resolve(dir, 'package.json');
  const raw = readFileSync(path, 'utf8');
  return [JSON.parse(raw), path, raw];
}

function writePkg(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}

function publish(dir, access = 'public') {
  log(`Publishing ${basename(dir)}...`);
  execSync('npm publish --access public', {
    cwd: dir,
    stdio: 'inherit',
  });
}

// ---- main ----------------------------------------------------------------

const filter = process.argv[2] ? [process.argv[2]] : Object.keys(OLD_NAMES);

for (const pkgDirName of filter) {
  if (!OLD_NAMES[pkgDirName]) {
    error(`Unknown package: ${pkgDirName}. Must be one of: ${Object.keys(OLD_NAMES).join(', ')}`);
    process.exit(1);
  }

  const dir = resolve(PACKAGES_DIR, pkgDirName);
  const [pkg, pjPath, raw] = readPkg(dir);
  const oldName = OLD_NAMES[pkgDirName];

  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  log(`Package: ${pkg.name} → ${oldName}  (v${pkg.version})`);

  // 1. Publish with the new name (current package.json name)
  publish(dir);

  // 2. Switch to old name and publish again
  pkg.name = oldName;
  writePkg(pjPath, pkg);
  try {
    publish(dir);
  } finally {
    // 3. Always restore the original package.json
    log(`Restoring package.json (${OLD_NAMES[pkgDirName]} → ${JSON.parse(raw).name})`);
    writeFileSync(pjPath, raw);
  }
}

log('Done.');
