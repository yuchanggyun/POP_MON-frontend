import { normalizeRoute } from './monitor.util';

describe('normalizeRoute', () => {
  it('쿼리스트링 제거', () => {
    expect(normalizeRoute('/api/parts/item-category-items?page=1')).toBe('/api/parts/item-category-items');
  });
  it('숫자 세그먼트를 :id로', () => {
    expect(normalizeRoute('/api/parts/item-categories/5')).toBe('/api/parts/item-categories/:id');
  });
  it('이미 패턴이면 유지', () => {
    expect(normalizeRoute('/api/parts/item-categories/:categorySeq')).toBe('/api/parts/item-categories/:categorySeq');
  });
  it('빈 문자열/슬래시 방어', () => {
    expect(normalizeRoute('')).toBe('');
    expect(normalizeRoute('/')).toBe('/');
  });
});
