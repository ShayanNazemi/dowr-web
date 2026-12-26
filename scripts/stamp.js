// Adds ?v=<version> to every script, style, icon and word-list address in a folder,
// and writes the version into the page so update.js can compare it.
// Browsers keep files for a while; without this, a new page could load old scripts.
// Runs when publishing: node scripts/stamp.js <folder> <version>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, version] = process.argv.slice(2);
if (!folder || !version) throw new Error('Usage: node scripts/stamp.js <folder> <version>');

function stamp(file, pattern, prefix = '?v=') {
  const path = join(folder, file);
  const before = readFileSync(path, 'utf8');
  const after = before.replace(pattern, `$1${prefix}${version}$2`);
  if (after === before) throw new Error(`Nothing to stamp in ${file}`);
  writeFileSync(path, after);
}

stamp('index.html', /((?:href|src)="(?:css|js|vendor|icon)[^"?]*)(")/g);
stamp('index.html', /(<meta name="version" content=")dev(")/g, '');
for (const file of readdirSync(join(folder, 'js'))) {
  if (/^import .* from '\.\//m.test(readFileSync(join(folder, 'js', file), 'utf8'))) {
    stamp(join('js', file), /^(import .* from '\.\/[^'?]+)(')/gm);
  }
}
stamp('js/app.js', /(fetch\(`words\.\$\{lang\}\.json)(`)/g);
