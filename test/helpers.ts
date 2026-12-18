import { readFileSync } from 'node:fs';
import { parseCbomText } from '../src/model/load';
import { buildModel } from '../src/model/build';
import { computePostures } from '../src/posture/posture';
import type { Model } from '../src/model/types';

/** The reference date the tests evaluate postures at, unless a test says otherwise. */
export const REF = '2026-12-18';

type J = Record<string, unknown>;

export function bom(components: J[], extra: J = {}, specVersion = '1.7'): J {
  return { bomFormat: 'CycloneDX', specVersion, version: 1, components, ...extra };
}

/** An algorithm asset. cp adds to cryptoProperties (oid); extra to the component. */
export function alg(ref: string, name: string, algorithmProperties: J = {}, cp: J = {}, extra: J = {}): J {
  return { type: 'cryptographic-asset', 'bom-ref': ref, name, cryptoProperties: { assetType: 'algorithm', algorithmProperties, ...cp }, ...extra };
}

export function material(ref: string, name: string, props: J, related: J[] = []): J {
  return {
    type: 'cryptographic-asset',
    'bom-ref': ref,
    name,
    cryptoProperties: { assetType: 'related-crypto-material', relatedCryptoMaterialProperties: { ...props, ...(related.length ? { relatedCryptographicAssets: related } : {}) } },
  };
}

export function cert(ref: string, name: string, props: J, related: J[] = []): J {
  return {
    type: 'cryptographic-asset',
    'bom-ref': ref,
    name,
    cryptoProperties: { assetType: 'certificate', certificateProperties: { ...props, ...(related.length ? { relatedCryptographicAssets: related } : {}) } },
  };
}

export function protocol(ref: string, name: string, props: J, related: J[] = []): J {
  return {
    type: 'cryptographic-asset',
    'bom-ref': ref,
    name,
    cryptoProperties: { assetType: 'protocol', protocolProperties: { ...props, ...(related.length ? { relatedCryptographicAssets: related } : {}) } },
  };
}

export function open(json: J, refDate = REF) {
  const r = parseCbomText(JSON.stringify(json));
  if (!r.ok) throw new Error(`${r.title}: ${r.message}`);
  const model = buildModel(r.json, r.notices);
  return { model, postures: computePostures(model, refDate) };
}

export function openFile(path: string, refDate = REF) {
  const text = readFileSync(path, 'utf8');
  const r = parseCbomText(text);
  if (!r.ok) throw new Error(`${path}: ${r.title}: ${r.message}`);
  const model = buildModel(r.json, r.notices, text.length);
  return { model, postures: computePostures(model, refDate) };
}

/** Posture of the asset with this bom-ref. */
export function postureOfRef(m: { model: Model; postures: ReturnType<typeof computePostures> }, ref: string) {
  const key = m.model.byRef.get(ref);
  if (!key) throw new Error(`no asset ${ref}`);
  const r = m.postures.get(key);
  if (!r) throw new Error(`no posture for ${ref}`);
  return r;
}

/** Classifies one algorithm, alone in a BOM. */
export function classify(name: string, algorithmProperties: J = {}, refDate = REF) {
  return postureOfRef(open(bom([alg('a', name, algorithmProperties)]), refDate), 'a');
}
