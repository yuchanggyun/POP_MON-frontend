import { escapeXml } from './xml.util';

describe('escapeXml', () => {
  it('escapes XML special characters', () => {
    const input = `Tom & Jerry <tag> "quote" 'single'`;
    expect(escapeXml(input)).toBe(
      'Tom &amp; Jerry &lt;tag&gt; &quot;quote&quot; &apos;single&apos;',
    );
  });

  it('returns empty string for nullish input', () => {
    expect(escapeXml(null)).toBe('');
    expect(escapeXml(undefined)).toBe('');
  });

  it('stringifies non-string values', () => {
    expect(escapeXml(123)).toBe('123');
  });
});
