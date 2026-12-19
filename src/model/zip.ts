/**
 * Writes a zip: how a browser can save a folder. Entries are the files' exact
 * bytes, deflated by the browser where that makes them smaller.
 */
import type { GivenFile } from './files';

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A zip's local date and time: two 16-bit numbers, from 1980, to two seconds. */
function dosTime(ms: number): [time: number, date: number] {
  const d = new Date(ms);
  if (d.getFullYear() < 1980) return [0, (1 << 5) | 1];
  return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
}

/** Little-endian fields, as [size in bytes, value]. */
function record(...fields: [2 | 4, number][]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return out;
}

/** The files in a zip, inside `folder` when it is given. Files whose date is not known get `now`. */
export async function zipFiles(files: GivenFile[], folder?: string, now = Date.now()): Promise<Blob> {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const bytes = await f.bytes().catch((e: unknown) => {
      // A browser stops giving a file that changed on disk since it was picked, and blames permissions.
      if (e instanceof DOMException && (e.name === 'NotReadableError' || e.name === 'NotFoundError'))
        throw new Error(`${f.path} can no longer be read. It was probably changed or moved after the folder was opened: open the folder again.`);
      throw new Error(`${f.path} could not be read: ${e instanceof Error ? e.message : String(e)}`);
    });
    const name = new TextEncoder().encode(folder ? `${folder}/${f.path}` : f.path);
    const small = await deflate(bytes);
    const deflated = small.length < bytes.length;
    const data = deflated ? small : bytes;
    const [time, date] = dosTime(f.modified ?? now);
    // Version 2.0, UTF-8 names, the method, then what both headers repeat.
    const common: [2 | 4, number][] = [[2, 20], [2, 0x0800], [2, deflated ? 8 : 0], [2, time], [2, date], [4, crc32(bytes)], [4, data.length], [4, bytes.length], [2, name.length], [2, 0]];
    const local = record([4, 0x04034b50], ...common);
    parts.push(local, name, data);
    central.push(record([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name);
    offset += local.length + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  if (files.length > 0xffff || offset + size > 0xffffffff) throw new Error('The folder is too large for a zip: more than 65,535 files or 4 GiB.');
  const end = record([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
