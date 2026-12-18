import type { JsonObject } from './types';

export type LoadResult =
  | { ok: true; json: JsonObject; notices: string[] }
  | { ok: false; title: string; message: string };

/** The CycloneDX versions this viewer is built for. Cryptographic assets arrived in 1.6. */
export const OLDEST_SUPPORTED = [1, 6] as const;
export const NEWEST_KNOWN = [1, 7] as const;

function versionParts(v: string): [number, number] | null {
  const m = /^(\d+)\.(\d+)/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function cmp(a: readonly [number, number], b: readonly [number, number]): number {
  return a[0] - b[0] || a[1] - b[1];
}

/**
 * Reads the text of a file and decides whether the viewer can show it. The
 * messages say what is wrong and what to do, for the import error state.
 */
export function parseCbomText(input: string): LoadResult {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const head = text.trimStart();
  if (head.startsWith('<')) {
    return {
      ok: false,
      title: 'This file is XML, not JSON',
      message:
        'The viewer reads CycloneDX JSON. Convert the file with the CycloneDX CLI (cyclonedx convert --output-format json) and open the result.',
    };
  }
  if (head.length === 0) {
    return { ok: false, title: 'This file is empty', message: 'Open a CycloneDX JSON file with at least a bomFormat and a specVersion.' };
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return { ok: false, title: 'This file is not valid JSON', message: `The JSON parser stopped with: ${detail}` };
  }
  if (json === null || typeof json !== 'object' || Array.isArray(json)) {
    return { ok: false, title: 'This is not a CycloneDX BOM', message: 'A CycloneDX document is a JSON object; this file holds a JSON value of another kind.' };
  }
  const doc = json as JsonObject;
  const notices: string[] = [];

  if ('spdxVersion' in doc) {
    return { ok: false, title: 'This is an SPDX document', message: 'The viewer reads CycloneDX CBOMs. SPDX has no cryptographic assets.' };
  }
  const bomFormat = doc.bomFormat;
  if (bomFormat !== 'CycloneDX') {
    if (bomFormat === undefined && typeof doc.specVersion === 'string') {
      notices.push('The document has no bomFormat; it is read as CycloneDX because it has a specVersion.');
    } else {
      return {
        ok: false,
        title: 'This is not a CycloneDX BOM',
        message:
          bomFormat === undefined
            ? 'The document has neither bomFormat nor specVersion, which every CycloneDX BOM states.'
            : `Its bomFormat is “${String(bomFormat)}”; a CycloneDX BOM states “CycloneDX”.`,
      };
    }
  }

  const spec = typeof doc.specVersion === 'string' ? doc.specVersion : undefined;
  const parts = spec ? versionParts(spec) : null;
  if (!spec || !parts) {
    return {
      ok: false,
      title: 'The CycloneDX version is missing',
      message: spec ? `Its specVersion, “${spec}”, is not a version number.` : 'The document has no specVersion, so the viewer cannot tell which fields to read.',
    };
  }
  if (cmp(parts, OLDEST_SUPPORTED) < 0) {
    return {
      ok: false,
      title: `CycloneDX ${spec} has no cryptographic assets`,
      message: 'Cryptographic assets arrived in CycloneDX 1.6. This viewer reads CycloneDX 1.6 and later.',
    };
  }
  if (cmp(parts, [1, 6]) === 0) {
    notices.push(
      'CycloneDX 1.6: read with the 1.6 field names (curve, algorithmRef, cryptoRefArray, signatureAlgorithmRef, subjectPublicKeyRef). A 1.6 document has no citations.',
    );
  }
  if (cmp(parts, NEWEST_KNOWN) > 0) {
    notices.push(`CycloneDX ${spec} is newer than this viewer knows (1.7). It is read as 1.7; fields added since are shown raw where they appear.`);
  }
  return { ok: true, json: doc, notices };
}
