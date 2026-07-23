import { describe, it, expect } from 'vitest';
import { parseMenuResponse } from './menu-fetch';

describe('parseMenuResponse', () => {
  it('data.items에서 route 집합 추출', () => {
    const res = parseMenuResponse({
      data: {
        items: [
          { route: 'shipment', pgmSeq: 111, secu: '1' },
          { route: 'reception', pgmSeq: 222, secu: '2' },
        ],
      },
    });
    expect(res.routes).toEqual(new Set(['shipment', 'reception']));
    expect(res.secu.get('reception')).toBe('2');
  });
  it('빈/이상 응답 → 빈 집합(안전)', () => {
    expect(parseMenuResponse({}).routes.size).toBe(0);
  });
});
