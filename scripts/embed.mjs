#!/usr/bin/env node
/**
 * Puts a CBOM inside a copy of the built viewer, so one HTML file opens
 * straight on that CBOM, offline, with nothing to load.
 *
 *   npm run build
 *   node scripts/embed.mjs <cbom.json> [out.html] [--viewer dist/index.html]
 *
 * The CBOM goes into <script type="application/json" id="cbom-data">, which the
 * browser never executes, as base64: nothing in it can close the element, and
 * the viewer gets the file's exact bytes back (line endings included), so
 * Download CBOM saves the file that was embedded, unchanged.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
let viewer = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'index.html');
const vi = args.indexOf('--viewer');
if (vi >= 0) {
  viewer = resolve(args[vi + 1] ?? '');
  args.splice(vi, 2);
}
const [input, outArg] = args;
if (!input) {
  console.error('Usage: node scripts/embed.mjs <cbom.json> [out.html] [--viewer dist/index.html]');
  process.exit(2);
}

let html;
try {
  html = readFileSync(viewer, 'utf8');
} catch {
  console.error(`No viewer at ${viewer}. Run "npm run build" first.`);
  process.exit(1);
}

const bytes = readFileSync(resolve(input));
try {
  JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
} catch (e) {
  console.error(`${input} is not valid JSON: ${e.message}`);
  process.exit(1);
}

const name = basename(input);
const attr = name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const tag = `<script type="application/json" id="cbom-data" data-name="${attr}" data-encoding="base64">${bytes.toString('base64')}</script>`;

if (html.includes('id="cbom-data"')) {
  console.error(`${viewer} already carries a CBOM. Embed into the plain build (dist/index.html).`);
  process.exit(1);
}
const at = html.lastIndexOf('</body>');
const out = at >= 0 ? html.slice(0, at) + tag + '\n' + html.slice(at) : html + tag;

const outPath = resolve(outArg ?? join(dirname(viewer), `${name.replace(/\.json$/i, '')}.html`));
writeFileSync(outPath, out);
console.log(`Wrote ${outPath} (${(out.length / 1024).toFixed(0)} KiB) with ${name} inside.`);
