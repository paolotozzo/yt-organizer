/**
 * Builds the web app's icon font: only the Material Community Icons glyphs the app uses, out of
 * about 7,000. The full font is 1.3 MB, which every web visitor would download before the first
 * icon shows; the subset is a few kilobytes. Phones and TVs keep the full font, which ships
 * inside the app.
 *
 * It finds the icons by looking for every quoted string in src/ that is a glyph name, so an icon
 * named in code, in a map of names or in a conditional is found. A name assembled at runtime
 * (e.g. `${kind}-outline`) would not be: write icon names out in full.
 *
 * Runs before every web build and web dev server (see package.json), and writes:
 * - src/components/icons/webIconGlyphs.json: the glyph map of the used icons
 * - assets/fonts/web-icons.ttf: the font with only those glyphs
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import subsetFont from 'subset-font';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vectorIconsRoot = path.join(
  projectRoot,
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons',
);
const FULL_GLYPH_MAP_PATH = path.join(vectorIconsRoot, 'glyphmaps/MaterialCommunityIcons.json');
const FULL_FONT_PATH = path.join(vectorIconsRoot, 'Fonts/MaterialCommunityIcons.ttf');
const SOURCE_DIRECTORY = path.join(projectRoot, 'src');
const SUBSET_GLYPH_MAP_PATH = path.join(SOURCE_DIRECTORY, 'components/icons/webIconGlyphs.json');
const SUBSET_FONT_PATH = path.join(projectRoot, 'assets/fonts/web-icons.ttf');

const SOURCE_FILE_PATTERN = /\.(ts|tsx)$/;
const QUOTED_STRING_PATTERN = /['"]([a-z0-9-]+)['"]/g;

async function listSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile() && SOURCE_FILE_PATTERN.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

async function findUsedGlyphNames(fullGlyphMap) {
  const usedNames = new Set();

  for (const filePath of await listSourceFiles(SOURCE_DIRECTORY)) {
    const source = await readFile(filePath, 'utf8');

    for (const [, candidate] of source.matchAll(QUOTED_STRING_PATTERN)) {
      if (Object.hasOwn(fullGlyphMap, candidate)) {
        usedNames.add(candidate);
      }
    }
  }

  return [...usedNames].sort();
}

async function main() {
  const fullGlyphMap = JSON.parse(await readFile(FULL_GLYPH_MAP_PATH, 'utf8'));
  const usedNames = await findUsedGlyphNames(fullGlyphMap);
  const subsetGlyphMap = Object.fromEntries(usedNames.map((name) => [name, fullGlyphMap[name]]));
  const characters = usedNames.map((name) => String.fromCodePoint(fullGlyphMap[name])).join('');
  const subset = await subsetFont(await readFile(FULL_FONT_PATH), characters, {
    targetFormat: 'truetype',
  });

  await writeFile(SUBSET_GLYPH_MAP_PATH, `${JSON.stringify(subsetGlyphMap, null, 2)}\n`);
  await writeFile(SUBSET_FONT_PATH, subset);
  console.log(`Web icon font: ${usedNames.length} icons, ${Math.round(subset.length / 1024)} KB`);
}

await main();
