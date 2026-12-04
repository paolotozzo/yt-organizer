import { describe, expect, it } from '@jest/globals';

import { parseIsVerticalOrSquare } from './videoShape';

describe('parseIsVerticalOrSquare', () => {
  it('tells vertical and square embeds from horizontal ones', () => {
    expect(parseIsVerticalOrSquare({ embedWidth: '113', embedHeight: '200' })).toBe(true);
    expect(parseIsVerticalOrSquare({ embedWidth: 200, embedHeight: 200 })).toBe(true);
    expect(parseIsVerticalOrSquare({ embedWidth: '200', embedHeight: '113' })).toBe(false);
  });

  it('returns null when YouTube leaves the size out', () => {
    expect(parseIsVerticalOrSquare(undefined)).toBeNull();
    expect(parseIsVerticalOrSquare({ embedWidth: '200' })).toBeNull();
    expect(parseIsVerticalOrSquare({ embedWidth: '0', embedHeight: '0' })).toBeNull();
  });
});
