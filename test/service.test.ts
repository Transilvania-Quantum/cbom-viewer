import { describe, expect, it } from 'vitest';
import { serviceUrl } from '../src/ui/service';

const SITE = 'https://example.test';
const url = (referrer: string, path: string | undefined = '/cbom/#start') => serviceUrl(path, referrer, SITE);

describe('the link back to the service', () => {
  it('is absent from a build that names no page', () => {
    expect(serviceUrl(undefined, `${SITE}/cbom/`, SITE)).toBeUndefined();
    expect(serviceUrl('', `${SITE}/ro/cbom/`, SITE)).toBeUndefined();
    expect(import.meta.env.VITE_SERVICE_URL).toBeUndefined();
  });

  it('leads to the Romanian page for those who came from one', () => {
    expect(url(`${SITE}/ro/`)).toBe('/ro/cbom/#start');
    expect(url(`${SITE}/ro/cbom/bitcoin-core/`)).toBe('/ro/cbom/#start');
  });

  it('leads to the English page otherwise', () => {
    for (const from of ['', 'not an address', `${SITE}/`, `${SITE}/cbom/`, `${SITE}/roadmap/`, 'https://other.test/ro/']) expect(url(from)).toBe('/cbom/#start');
  });
});
