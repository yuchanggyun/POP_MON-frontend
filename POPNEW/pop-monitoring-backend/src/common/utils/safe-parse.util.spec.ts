import {
  toSafeBooleanOrNull,
  toSafeIsoDateOrNull,
  toSafeNumberOrNull,
  toSafeString,
} from './safe-parse.util';

describe('safe-parse utils', () => {
  describe('toSafeString', () => {
    it('returns fallback for nullish', () => {
      expect(toSafeString(null)).toBe('');
      expect(toSafeString(undefined, 'fallback')).toBe('fallback');
    });

    it('returns string as-is', () => {
      expect(toSafeString('hello')).toBe('hello');
    });

    it('stringifies number/boolean/bigint', () => {
      expect(toSafeString(123)).toBe('123');
      expect(toSafeString(true)).toBe('true');
      expect(toSafeString(10n)).toBe('10');
    });

    it('returns ISO string for Date', () => {
      const date = new Date('2026-01-20T01:30:43.776Z');
      expect(toSafeString(date)).toBe(date.toISOString());
    });

    it('returns fallback for objects', () => {
      expect(toSafeString({ a: 1 }, 'x')).toBe('x');
    });
  });

  describe('toSafeIsoDateOrNull', () => {
    it('returns null for nullish', () => {
      expect(toSafeIsoDateOrNull(null)).toBeNull();
      expect(toSafeIsoDateOrNull(undefined)).toBeNull();
    });

    it('returns ISO string for Date', () => {
      const date = new Date('2026-01-20T01:30:43.776Z');
      expect(toSafeIsoDateOrNull(date)).toBe(date.toISOString());
    });

    it('returns string as-is', () => {
      expect(toSafeIsoDateOrNull('2026-01-20')).toBe('2026-01-20');
    });

    it('returns null for non-string values', () => {
      expect(toSafeIsoDateOrNull(123)).toBeNull();
    });
  });

  describe('toSafeNumberOrNull', () => {
    it('returns null for nullish', () => {
      expect(toSafeNumberOrNull(null)).toBeNull();
      expect(toSafeNumberOrNull(undefined)).toBeNull();
    });

    it('returns number when finite', () => {
      expect(toSafeNumberOrNull(12)).toBe(12);
      expect(toSafeNumberOrNull(-3.5)).toBe(-3.5);
    });

    it('returns null for NaN', () => {
      expect(toSafeNumberOrNull(Number.NaN)).toBeNull();
    });

    it('parses numeric strings', () => {
      expect(toSafeNumberOrNull('42')).toBe(42);
      expect(toSafeNumberOrNull('3.14')).toBe(3.14);
    });

    it('returns null for invalid strings', () => {
      expect(toSafeNumberOrNull('x')).toBeNull();
    });
  });

  describe('toSafeBooleanOrNull', () => {
    it('returns null for nullish', () => {
      expect(toSafeBooleanOrNull(null)).toBeNull();
      expect(toSafeBooleanOrNull(undefined)).toBeNull();
    });

    it('returns boolean as-is', () => {
      expect(toSafeBooleanOrNull(true)).toBe(true);
      expect(toSafeBooleanOrNull(false)).toBe(false);
    });

    it('converts numbers', () => {
      expect(toSafeBooleanOrNull(0)).toBe(false);
      expect(toSafeBooleanOrNull(1)).toBe(true);
      expect(toSafeBooleanOrNull(-1)).toBe(true);
    });

    it('parses common string values', () => {
      expect(toSafeBooleanOrNull('true')).toBe(true);
      expect(toSafeBooleanOrNull('false')).toBe(false);
      expect(toSafeBooleanOrNull('1')).toBe(true);
      expect(toSafeBooleanOrNull('0')).toBe(false);
    });

    it('returns null for other strings', () => {
      expect(toSafeBooleanOrNull('yes')).toBeNull();
    });
  });
});
