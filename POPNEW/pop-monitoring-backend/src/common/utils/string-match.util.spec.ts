import { matchKeyword } from './string-match.util';

describe('matchKeyword', () => {
  it('matches regardless of whitespace and case', () => {
    expect(matchKeyword('Hello  World', 'hello world')).toBe(true);
    expect(matchKeyword('A  B   C', 'a b c')).toBe(true);
  });

  it('returns false when keyword is not present', () => {
    expect(matchKeyword('alpha beta', 'gamma')).toBe(false);
  });
});
