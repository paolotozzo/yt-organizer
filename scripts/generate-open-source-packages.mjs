/**
 * Lists the open-source packages the app is built from, for the Open-source licenses screen.
 * Reads package-lock.json, keeps every package that is not dev-only, and writes their name,
 * version, license and project page to src/features/settings/openSourcePackages.json.
 *
 * Run after adding, removing or upgrading dependencies: `npm run licenses:generate`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PROJECT_ROOT = new URL('..', import.meta.url).pathname;
const OUTPUT_PATH = join(PROJECT_ROOT, 'src/features/settings/openSourcePackages.json');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isShippedWithApp(lockEntry) {
  return !lockEntry.dev && !lockEntry.devOptional;
}

/** The package name, from its path in node_modules, e.g. "node_modules/a/node_modules/@b/c". */
function packageNameFromLockPath(lockPath) {
  return lockPath.slice(lockPath.lastIndexOf('node_modules/') + 'node_modules/'.length);
}

/** Turns the many shapes of a package.json "repository" into a web page, when possible. */
function toProjectPageUrl(repository) {
  const rawUrl = typeof repository === 'string' ? repository : repository?.url;

  if (!rawUrl) {
    return null;
  }

  const gitHubShorthand = rawUrl.match(/^(?:github:)?([\w.-]+\/[\w.-]+)$/);

  if (gitHubShorthand) {
    return `https://github.com/${gitHubShorthand[1]}`;
  }

  return rawUrl
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/(?:git@)?/, 'https://')
    .replace(/^http:\/\//, 'https://')
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/\.git$/, '');
}

function readProjectPageUrl(lockPath) {
  try {
    const manifest = readJson(join(PROJECT_ROOT, lockPath, 'package.json'));
    return toProjectPageUrl(manifest.repository) ?? manifest.homepage ?? null;
  } catch {
    return null;
  }
}

function listOpenSourcePackages() {
  const lockfile = readJson(join(PROJECT_ROOT, 'package-lock.json'));
  const packagesByNameAndVersion = new Map();

  for (const [lockPath, lockEntry] of Object.entries(lockfile.packages)) {
    if (lockPath === '' || !isShippedWithApp(lockEntry)) {
      continue;
    }

    const name = packageNameFromLockPath(lockPath);
    const key = `${name}@${lockEntry.version}`;

    if (!packagesByNameAndVersion.has(key)) {
      packagesByNameAndVersion.set(key, {
        name,
        version: lockEntry.version,
        license: lockEntry.license ?? 'Unknown',
        url: readProjectPageUrl(lockPath),
      });
    }
  }

  return [...packagesByNameAndVersion.values()].sort(
    (first, second) =>
      first.name.localeCompare(second.name) || first.version.localeCompare(second.version),
  );
}

const openSourcePackages = listOpenSourcePackages();
writeFileSync(OUTPUT_PATH, `${JSON.stringify(openSourcePackages, null, 2)}\n`);
console.log(`Listed ${openSourcePackages.length} packages in ${OUTPUT_PATH}`);
