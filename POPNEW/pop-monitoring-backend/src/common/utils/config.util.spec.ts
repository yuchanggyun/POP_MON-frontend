import type { ConfigService } from '@nestjs/config';
import {
  getRequiredBoolean,
  getRequiredEnum,
  getRequiredNumber,
  getRequiredString,
} from './config.util';

const makeConfig = (value: unknown): ConfigService =>
  ({
    getOrThrow: jest.fn().mockReturnValue(value),
  }) as unknown as ConfigService;

describe('config utils', () => {
  describe('getRequiredNumber', () => {
    it('parses numbers from strings', () => {
      const config = makeConfig('42');
      expect(getRequiredNumber(config, 'PORT')).toBe(42);
    });

    it('returns numeric values directly', () => {
      const config = makeConfig(7);
      expect(getRequiredNumber(config, 'PORT')).toBe(7);
    });

    it('throws on non-numeric input', () => {
      const config = makeConfig('abc');
      expect(() => getRequiredNumber(config, 'PORT')).toThrow(
        'Invalid number for PORT',
      );
    });
  });

  describe('getRequiredBoolean', () => {
    it('returns boolean values directly', () => {
      const config = makeConfig(true);
      expect(getRequiredBoolean(config, 'FLAG')).toBe(true);
    });

    it('parses boolean strings', () => {
      const configTrue = makeConfig('TRUE');
      const configFalse = makeConfig('false');
      expect(getRequiredBoolean(configTrue, 'FLAG')).toBe(true);
      expect(getRequiredBoolean(configFalse, 'FLAG')).toBe(false);
    });

    it('throws on invalid boolean strings', () => {
      const config = makeConfig('yes');
      expect(() => getRequiredBoolean(config, 'FLAG')).toThrow(
        'Invalid boolean for FLAG',
      );
    });
  });

  describe('getRequiredString', () => {
    it('trims and returns strings', () => {
      const config = makeConfig('  value  ');
      expect(getRequiredString(config, 'NAME')).toBe('value');
    });

    it('throws on empty strings', () => {
      const config = makeConfig('   ');
      expect(() => getRequiredString(config, 'NAME')).toThrow(
        'Invalid string for NAME',
      );
    });

    it('throws when value is not a string', () => {
      const config = makeConfig(123);
      expect(() => getRequiredString(config, 'NAME')).toThrow(
        'Invalid string for NAME',
      );
    });
  });

  describe('getRequiredEnum', () => {
    it('accepts allowed values', () => {
      const config = makeConfig('alpha');
      expect(getRequiredEnum(config, 'MODE', ['alpha', 'beta'])).toBe('alpha');
    });

    it('throws when value is not allowed', () => {
      const config = makeConfig('gamma');
      expect(() => getRequiredEnum(config, 'MODE', ['alpha', 'beta'])).toThrow(
        'Invalid value for MODE. Expected one of: alpha, beta',
      );
    });
  });
});
