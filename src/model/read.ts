import type { Json, JsonObject } from './types';

/** Small, defensive readers for JSON of unknown shape. */

export function obj(v: Json | undefined): JsonObject | undefined {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : undefined;
}

export function arr(v: Json | undefined): Json[] {
  return Array.isArray(v) ? v : [];
}

export function str(v: Json | undefined): string | undefined {
  if (typeof v === 'string') return v.trim() === '' ? undefined : v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return undefined;
}

export function num(v: Json | undefined): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return undefined;
}

export function strs(v: Json | undefined): string[] {
  return arr(v)
    .map((x) => str(x))
    .filter((x): x is string => x !== undefined);
}

/** Escapes one reference token of a JSON Pointer (RFC 6901). */
export function ptrToken(t: string | number): string {
  return String(t).replace(/~/g, '~0').replace(/\//g, '~1');
}

export function ptrJoin(base: string, ...tokens: (string | number)[]): string {
  return base + tokens.map((t) => '/' + ptrToken(t)).join('');
}
