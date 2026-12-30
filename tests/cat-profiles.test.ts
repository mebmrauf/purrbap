import { describe, expect, it } from 'vitest';
import { BREED_LIST, CAT_BREEDS, CAT_PERSONAS, PERSONA_LIST, buildCatSvg } from '../src/shared/cat-profiles';

describe('PurrBap cat profiles and SVG builder', () => {
  it('renders valid SVG markup for every breed and persona combination', () => {
    for (const breed of BREED_LIST) {
      for (const persona of PERSONA_LIST) {
        const svg = buildCatSvg(breed, persona);
        expect(svg).toContain(`data-breed="${breed}"`);
        expect(svg).toContain(`data-persona="${persona}"`);
        expect(svg).toContain('<svg');
        expect(svg).toContain('</svg>');
        expect(svg).toContain('pb-paw-swat');
        expect(svg).toContain('pb-paw-stare');
      }
    }
  });

  it('includes Persian, Deshi, Calico, Tuxedo, and Orange with distinct vibes', () => {
    expect(BREED_LIST).toEqual(['calico', 'persian', 'deshi', 'tuxedo', 'orange']);
    expect(CAT_BREEDS.persian.fluffy).toBe(true);
    expect(CAT_BREEDS.deshi.tabby).toBe(true);
    expect(CAT_PERSONAS.female.caughtLine).not.toBe(CAT_PERSONAS.male.caughtLine);
  });
});
