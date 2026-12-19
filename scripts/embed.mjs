#!/usr/bin/env node
/**
 * Puts a CBOM inside a copy of the built viewer, so one HTML file opens
 * straight on that CBOM, offline, with nothing to load. Given a folder, it
 * puts in the whole folder: the CBOM and the deliverables beside it.
 *
 *   npm run build
 *   node scripts/embed.mjs <cbom.json> [out.html] [--viewer dist/index.html]
 *   node scripts/embed.mjs <folder> [out.html] [--cbom cbom.cdx.json] [--exclude builds/] [--viewer dist/index.html]
 *
 * The CBOM goes into <script type="application/json" id="cbom-data">, which the
 * browser never executes, as base64: nothing in it can close the element, and
 * the viewer gets the file's exact bytes back (line endings included), so
 * Download CBOM saves the file that was embedded, unchanged.
 *
 * In a folder, every other file goes into its own
 * <script type="application/octet-stream" class="cbom-file" data-path="...">,
 * and all of them, the CBOM included, are gzipped before base64: a folder of
 * JSON and YAML shrinks about tenfold. Files and folders whose names start
 * with a dot are left out, and so is anything under an --exclude prefix.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const USAGE = 'Usage: node scripts/embed.mjs <cbom.json | folder> [out.html] [--cbom <path in folder>] [--exclude <path prefix>]... [--viewer dist/index.html]';

/** A file larger than this is left out of a folder, with a warning: the page would be too heavy to open. */
const MAX_FILE = 64 * 1024 * 1024;

const args = process.argv.slice(2);
const take = (flag) => {
  const at = args.indexOf(flag);
  if (at < 0) return undefined;
  const v = args[at + 1];
  args.splice(at, 2);
  if (v === undefined) {
    console.error(`${flag} needs a value.\n${USAGE}`);
    process.exit(2);
  }
  return v;
};
let viewer = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'index.html');
const viewerArg = take('--viewer');
if (viewerArg) viewer = resolve(viewerArg);
const cbomArg = take('--cbom');
const excludes = [];
for (let x; (x = take('--exclude')) !== undefined; ) excludes.push(x.replace(/\\/g, '/').replace(/^\.\//, ''));

const [input, outArg] = args;
if (!input) {
  console.error(USAGE);
  process.exit(2);
}

let html;
try {
  html = readFileSync(viewer, 'utf8');
} catch {
  console.error(`No viewer at ${viewer}. Run "npm run build" first.`);
  process.exit(1);
}
// An HTML parser reads U+0000 in an inline script as U+FFFD, which breaks the YAML reader (vite.config.ts, escapeNul).
if (html.includes('\0')) {
  console.error(`${viewer} has a raw NUL character in its script, which a browser would change. Rebuild it with "npm run build".`);
  process.exit(1);
}
if (html.includes('id="cbom-data"')) {
  console.error(`${viewer} already carries a CBOM. Embed into the plain build (dist/index.html).`);
  process.exit(1);
}

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function mustBeJson(bytes, name) {
  try {
    JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    console.error(`${name} is not valid JSON: ${e.message}`);
    process.exit(1);
  }
}

/** The files of a folder, as paths relative to it with forward slashes, sorted, dot-files left out. */
function walk(root, rel = '') {
  const out = [];
  for (const e of readdirSync(join(root, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (e.name.startsWith('.')) continue;
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(root, p));
    else if (e.isFile()) out.push(p);
  }
  return out;
}

/** The CBOM of a folder, as the viewer chooses it: the usual names at the top first, then a lone top-level CycloneDX file. */
function chooseCbom(paths) {
  const top = paths.filter((p) => !p.includes('/'));
  for (const n of ['cbom.cdx.json', 'bom.cdx.json', 'bom.json']) {
    const hit = top.find((p) => p.toLowerCase() === n);
    if (hit) return hit;
  }
  const cdx = top.filter((p) => /\.cdx\.json$/i.test(p) && !/1\.6/.test(p));
  if (cdx.length === 1) return cdx[0];
  const json = top.filter((p) => /\.json$/i.test(p));
  if (json.length === 1) return json[0];
  return undefined;
}

const inputPath = resolve(input);
const isFolder = statSync(inputPath, { throwIfNoEntry: false })?.isDirectory();
let tags;
let name;
let summary;

if (!isFolder) {
  const bytes = readFileSync(inputPath);
  mustBeJson(bytes, input);
  name = basename(input);
  tags = `<script type="application/json" id="cbom-data" data-name="${attr(name)}" data-encoding="base64">${bytes.toString('base64')}</script>`;
  summary = `with ${name} inside`;
} else {
  const folder = basename(inputPath);
  const excluded = (p) => excludes.some((x) => (x.endsWith('/') ? p.startsWith(x) : p === x || p.startsWith(x + '/')));
  const paths = walk(inputPath).filter((p) => !excluded(p));
  const cbomPath = cbomArg ? cbomArg.replace(/\\/g, '/').replace(/^\.\//, '') : chooseCbom(paths);
  if (!cbomPath) {
    console.error(`No CBOM found at the top of ${input}: name it with --cbom <path in the folder>.`);
    process.exit(1);
  }
  if (!paths.includes(cbomPath)) {
    console.error(`${cbomPath} is not a file of ${input}${excluded(cbomPath) ? ' (it is excluded)' : ''}.`);
    process.exit(1);
  }
  const parts = [];
  const skipped = [];
  let raw = 0;
  for (const p of [cbomPath, ...paths.filter((p) => p !== cbomPath)]) {
    const bytes = readFileSync(join(inputPath, p));
    if (p === cbomPath) mustBeJson(bytes, p);
    else if (bytes.length > MAX_FILE) {
      skipped.push(p);
      continue;
    }
    raw += bytes.length;
    const data = gzipSync(bytes, { level: 9 }).toString('base64');
    parts.push(
      p === cbomPath
        ? `<script type="application/json" id="cbom-data" data-path="${attr(p)}" data-folder="${attr(folder)}" data-encoding="gzip-base64" data-size="${bytes.length}">${data}</script>`
        : `<script type="application/octet-stream" class="cbom-file" data-path="${attr(p)}" data-encoding="gzip-base64" data-size="${bytes.length}">${data}</script>`,
    );
  }
  for (const p of skipped) console.warn(`Left out ${p}: larger than ${MAX_FILE / 1024 / 1024} MiB.`);
  tags = parts.join('\n');
  name = folder;
  summary = `with the folder ${folder} inside: ${parts.length} files (${(raw / 1024 / 1024).toFixed(1)} MiB before compression), the CBOM ${cbomPath}`;
}

const at = html.lastIndexOf('</body>');
const out = at >= 0 ? html.slice(0, at) + tags + '\n' + html.slice(at) : html + tags;

const outPath = resolve(outArg ?? join(dirname(viewer), `${name.replace(/\.json$/i, '')}.html`));
writeFileSync(outPath, out);
console.log(`Wrote ${outPath} (${(out.length / 1024).toFixed(0)} KiB) ${summary}.`);
