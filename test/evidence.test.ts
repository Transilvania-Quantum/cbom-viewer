import { describe, expect, it } from 'vitest';
import { groupOccurrences, splitLocation } from '../src/model/evidence';
import type { Occurrence } from '../src/model/types';

const occ = (location: string, line?: number): Occurrence => ({ location, line, ptr: '' }) as Occurrence;

describe('splitLocation', () => {
  it('keeps plain paths among the files of the system', () => {
    expect(splitLocation('src/random.cpp')).toEqual({ origin: '', kind: 'files', path: 'src/random.cpp' });
  });
  it('splits a path inside an archive at the archive', () => {
    expect(splitLocation('dist/app-1.0-linux.tar.gz/app/bin/app')).toEqual({ origin: 'dist/app-1.0-linux.tar.gz', kind: 'archive', path: 'app/bin/app' });
  });
  it('splits a URL at its origin', () => {
    expect(splitLocation('https://example.org/a/b.js')).toEqual({ origin: 'https://example.org', kind: 'url', path: '/a/b.js' });
  });
});

describe('groupOccurrences', () => {
  it('groups by origin, then file, then line, files first', () => {
    const g = groupOccurrences([
      occ('pkg.zip/bin/tool'),
      occ('src/b.c', 30),
      occ('src/a.c', 12),
      occ('src/b.c', 3),
      occ('pkg.zip/bin/tool'),
    ]);
    expect(g.map((o) => o.label)).toEqual(['Files', 'pkg.zip']);
    expect(g[0].files.map((f) => f.path)).toEqual(['src/a.c', 'src/b.c']);
    expect(g[0].files[1].occurrences.map((o) => o.line)).toEqual([3, 30]);
    expect(g[1].count).toBe(2);
    expect(g[1].files).toHaveLength(1);
  });

  it('handles many occurrences quickly', () => {
    const many = Array.from({ length: 50_000 }, (_, i) => occ(`src/f${i % 5000}.c`, i));
    const t = performance.now();
    const g = groupOccurrences(many);
    expect(g[0].files).toHaveLength(5000);
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
