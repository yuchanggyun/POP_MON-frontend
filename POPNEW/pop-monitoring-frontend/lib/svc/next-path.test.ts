import { describe, it, expect } from 'vitest';
import { resolveGate } from './next-path';

describe('resolveGate', () => {
  it('세션 없이 /svc 접근 → /svc/login으로', () => {
    expect(resolveGate('/svc', false)).toEqual({ redirect: '/svc/login?next=%2Fsvc' });
  });
  it('세션 있고 /svc/login 접근 → /svc로', () => {
    expect(resolveGate('/svc/login', true)).toEqual({ redirect: '/svc' });
  });
  it('세션 있고 /svc 접근 → 통과', () => {
    expect(resolveGate('/svc', true)).toEqual({ next: true });
  });
  it('세션 없이 /login(기존) 접근 → 통과(기존 동작 보존)', () => {
    expect(resolveGate('/login', false)).toEqual({ next: true });
  });
  it('세션 없이 /svc/reception 딥링크 → next 인코딩 보존', () => {
    expect(resolveGate('/svc/reception', false)).toEqual({ redirect: '/svc/login?next=%2Fsvc%2Freception' });
  });
  it('세션 없이 /svc/login 접근 → 통과(로그인 루프 방지)', () => {
    expect(resolveGate('/svc/login', false)).toEqual({ next: true });
  });
});
