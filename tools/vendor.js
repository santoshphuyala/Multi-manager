import { copyFileSync, readFileSync } from 'node:fs';
const files = {
  'xlsx.full.min.js': '@e965/xlsx/dist/xlsx.full.min.js',
  'xlsx.LICENSE': '@e965/xlsx/LICENSE',
  'papaparse.min.js': 'papaparse/papaparse.min.js',
  'papaparse.LICENSE': 'papaparse/LICENSE',
};
for (const [name, source] of Object.entries(files)) {
  const original = `node_modules/${source}`,
    destination = `vendor/${name}`;
  if (!process.argv.includes('--check')) copyFileSync(original, destination);
  else if (!readFileSync(original).equals(readFileSync(destination)))
    throw new Error(`Run npm run vendor to update ${destination}`);
}
