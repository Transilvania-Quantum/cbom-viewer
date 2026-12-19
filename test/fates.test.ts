import { describe, expect, it } from 'vitest';
import { fatesSentence } from '../src/ui/parts/findings';

describe('what became of the findings, in a sentence', () => {
  it('names every fate that has findings', () => {
    expect(fatesSentence([['evidence', 8581], ['catch-all', 1612], ['false-positive', 496], ['unused', 184]])).toBe(
      '8,581 became evidence for an asset or library, 1,612 are broad matches counted toward one, 496 are not cryptography, and 184 are present but unused.',
    );
  });

  it('reads right for one finding, one fate, and fates without findings', () => {
    expect(fatesSentence([['evidence', 3], ['catch-all', 0], ['not-cited', 1]])).toBe('3 became evidence for an asset or library, and 1 is not accounted for.');
    expect(fatesSentence([['evidence', 1]])).toBe('1 became evidence for an asset or library.');
  });
});
