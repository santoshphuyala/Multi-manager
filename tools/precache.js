import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const manifest = JSON.parse(readFileSync('manifest.json'));
const files = [
  './',
  'index.html',
  'manifest.json',
  'css/styles.css',
  ...manifest.icons.map((i) => i.src),
  ...['js', 'vendor'].flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith('.js'))
      .sort()
      .map((f) => `${dir}/${f}`),
  ),
];
const hash = createHash('sha256');
for (const file of [...files.slice(1), 'sw.js']) hash.update(file).update(readFileSync(file));
for (const icon of manifest.icons) {
  const png = readFileSync(icon.src);
  assert.equal(icon.sizes, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
}
for (const [, file] of readFileSync('index.html', 'utf8').matchAll(/(?:src|href)="([^"#]+)"/g))
  assert(files.includes(file), `Not cached: ${file}`);
const contents = `self.precache = ${JSON.stringify({ version: hash.digest('hex').slice(0, 16), files }, null, 2)};\n`;
if (process.argv.includes('--check'))
  assert.equal(readFileSync('precache.js', 'utf8'), contents, 'Run npm run precache');
else writeFileSync('precache.js', contents);
