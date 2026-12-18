import type { Node, Occurrence } from './types';

/**
 * Occurrences grouped by origin (the files of the system, each archive or
 * binary package), then file, then line: never a flat list, since one asset
 * can have hundreds.
 */
export interface FileGroup {
  path: string;
  occurrences: Occurrence[];
}

export interface OriginGroup {
  id: string;
  label: string;
  kind: 'files' | 'archive' | 'url';
  files: FileGroup[];
  count: number;
}

const ARCHIVE =
  /\.(tar\.gz|tgz|tar\.xz|txz|tar\.bz2|tbz2?|tar\.zst|tar|zip|jar|war|ear|aar|apk|ipa|whl|egg|nupkg|deb|rpm|dmg|pkg|msi|msix|appx|7z|rar|gem|crate|iso|img|squashfs|oci|docker)$/i;

export function splitLocation(location: string): { origin: string; kind: OriginGroup['kind']; path: string } {
  const url = /^([a-z][a-z0-9+.-]*:\/\/[^/]*)(\/.*)?$/i.exec(location);
  if (url) return { origin: url[1], kind: 'url', path: url[2] ?? '/' };
  const segs = location.split('/');
  for (let i = 0; i < segs.length - 1; i++) {
    if (ARCHIVE.test(segs[i])) return { origin: segs.slice(0, i + 1).join('/'), kind: 'archive', path: segs.slice(i + 1).join('/') };
  }
  return { origin: '', kind: 'files', path: location };
}

export function groupOccurrences(occurrences: Occurrence[]): OriginGroup[] {
  const origins = new Map<string, OriginGroup>();
  const files = new Map<string, FileGroup>();
  for (const o of occurrences) {
    const s = splitLocation(o.location);
    const id = `${s.kind}:${s.origin}`;
    let g = origins.get(id);
    if (!g) {
      g = { id, label: s.kind === 'files' ? 'Files' : s.origin, kind: s.kind, files: [], count: 0 };
      origins.set(id, g);
    }
    const fid = `${id}\u0000${s.path}`;
    let f = files.get(fid);
    if (!f) {
      f = { path: s.path, occurrences: [] };
      files.set(fid, f);
      g.files.push(f);
    }
    f.occurrences.push(o);
    g.count++;
  }
  const list = [...origins.values()];
  for (const g of list) {
    g.files.sort((a, b) => a.path.localeCompare(b.path));
    for (const f of g.files) f.occurrences.sort((a, b) => (a.line ?? -1) - (b.line ?? -1) || (a.offset ?? -1) - (b.offset ?? -1));
  }
  const rank = { files: 0, url: 1, archive: 2 } as const;
  return list.sort((a, b) => rank[a.kind] - rank[b.kind] || a.label.localeCompare(b.label));
}

export interface EvidenceSummary {
  occurrences: number;
  /** Distinct locations. */
  places: number;
  withLine: number;
}

export function summarize(node: Node): EvidenceSummary {
  const places = new Set(node.occurrences.map((o) => o.location));
  return { occurrences: node.occurrences.length, places: places.size, withLine: node.occurrences.filter((o) => o.line !== undefined).length };
}

/** The location with the most occurrences. */
export function mainLocation(node: Node): string | undefined {
  const c = new Map<string, number>();
  for (const o of node.occurrences) c.set(o.location, (c.get(o.location) ?? 0) + 1);
  let best: string | undefined;
  let n = 0;
  for (const [loc, k] of c) if (k > n) [best, n] = [loc, k];
  return best;
}
