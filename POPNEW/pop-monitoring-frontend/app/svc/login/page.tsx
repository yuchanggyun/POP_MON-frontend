'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function SvcLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get('next') || '/svc';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/svc';
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, password }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(j.error || '로그인 실패'); setBusy(false); return;
      }
      router.replace(next);
    } catch { setError('네트워크 오류'); setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-lg font-bold tracking-tight text-zinc-900">서비스 관리</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">(A/S · 서비스)</p>
        <div className="mt-6 space-y-3">
          <input aria-label="아이디" autoFocus value={userId} onChange={(e) => setUserId(e.target.value)}
            placeholder="아이디" autoComplete="username"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900" />
          <input aria-label="비밀번호" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호" autoComplete="current-password"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900" />
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || !userId || !password}
          className="mt-5 w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50">
          {busy ? '확인 중…' : '로그인'}
        </button>
        <p className="mt-4 text-center text-[11px] text-zinc-400">현대에버다임 · KSYSTEM 계정</p>
      </form>
    </div>
  );
}

function Fallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-lg font-bold tracking-tight text-zinc-900">서비스 관리</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">(A/S · 서비스)</p>
        <div className="mt-6 space-y-3">
          <div className="h-[42px] w-full animate-pulse rounded-lg border border-zinc-200 bg-zinc-50" />
          <div className="h-[42px] w-full animate-pulse rounded-lg border border-zinc-200 bg-zinc-50" />
        </div>
        <div className="mt-5 h-[42px] w-full animate-pulse rounded-lg bg-zinc-200" />
      </div>
    </div>
  );
}

export default function SvcLoginPage() {
  return <Suspense fallback={<Fallback />}><SvcLoginForm /></Suspense>;
}
