import { crc32, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { memoryFile, type GivenFile } from '../src/model/files';
import { zipFiles } from '../src/model/zip';

/** Reads a zip from its central directory with node's own inflate and CRC, and checks each local header against it. */
async function unzip(blob: Blob) {
  const b = Buffer.from(await blob.arrayBuffer());
  const end = b.length - 22;
  expect(b.readUInt32LE(end)).toBe(0x06054b50);
  const out: { name: string; method: number; date: number; time: number; bytes: Buffer }[] = [];
  let at = b.readUInt32LE(end + 16);
  expect(at + b.readUInt32LE(end + 12)).toBe(end);
  for (let i = 0; i < b.readUInt16LE(end + 10); i++) {
    expect(b.readUInt32LE(at)).toBe(0x02014b50);
    const n = b.readUInt16LE(at + 28);
    const local = b.readUInt32LE(at + 42);
    expect(b.readUInt32LE(local)).toBe(0x04034b50);
    expect(b.subarray(local + 4, local + 30)).toEqual(b.subarray(at + 6, at + 32));
    const name = b.subarray(at + 46, at + 46 + n);
    expect(b.subarray(local + 30, local + 30 + n)).toEqual(name);
    const data = b.subarray(local + 30 + n, local + 30 + n + b.readUInt32LE(at + 20));
    const method = b.readUInt16LE(at + 10);
    const bytes = method === 8 ? inflateRawSync(data) : data;
    expect(bytes.length).toBe(b.readUInt32LE(at + 24));
    expect(crc32(bytes)).toBe(b.readUInt32LE(at + 16));
    out.push({ name: name.toString('utf8'), method, time: b.readUInt16LE(at + 12), date: b.readUInt16LE(at + 14), bytes });
    at += 46 + n;
  }
  return out;
}

describe('a folder saved as a zip', () => {
  it('holds each file’s exact bytes, inside the folder', async () => {
    const binary = Uint8Array.from({ length: 256 }, (_, i) => i);
    const got = await unzip(await zipFiles([memoryFile('report.md', 'a'.repeat(5000)), memoryFile('evidence/sumă.bin', binary), memoryFile('empty', '')], 'v1 & two'));
    expect(got.map((f) => [f.name, f.method])).toEqual([
      ['v1 & two/empty', 0],
      ['v1 & two/evidence/sumă.bin', 0],
      ['v1 & two/report.md', 8],
    ]);
    expect(new Uint8Array(got[1].bytes)).toEqual(binary);
    expect(got[2].bytes.toString()).toBe('a'.repeat(5000));
  });

  it('keeps a file’s date, and has no folder when none was opened', async () => {
    const when = new Date(2026, 11, 16, 23, 11, 42).getTime();
    const [f] = await unzip(await zipFiles([{ ...memoryFile('cbom.cdx.json', '{}'), modified: when }]));
    expect(f.name).toBe('cbom.cdx.json');
    expect([f.date >> 9, (f.date >> 5) & 15, f.date & 31]).toEqual([46, 12, 16]);
    expect([f.time >> 11, (f.time >> 5) & 63, (f.time & 31) * 2]).toEqual([23, 11, 42]);
  });

  it('names the file that can no longer be read', async () => {
    const fails = (e: Error): GivenFile => ({ path: 'scope.yaml', bytes: () => Promise.reject(e) });
    await expect(zipFiles([fails(new DOMException('permission problems', 'NotReadableError'))], 'v1')).rejects.toThrow(/^scope\.yaml can no longer be read.*open the folder again/);
    await expect(zipFiles([fails(new Error('damaged'))], 'v1')).rejects.toThrow('scope.yaml could not be read: damaged');
  });
});
