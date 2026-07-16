'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get('next') || '/';
  // 오픈 리다이렉트 방지: '/'로 시작하고 '//'(프로토콜상대 URL)가 아닌 내부 경로만 허용
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, password }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        setError(j.error || '로그인 실패');
        setBusy(false);
        return;
      }
      router.replace(next);
    } catch {
      setError('네트워크 오류');
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-lg font-bold tracking-tight text-zinc-900">POP NEW APP</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">(POP / 모니터링)</p>
        <div className="mt-6 space-y-3">
          <input
            aria-label="아이디" autoFocus value={userId} onChange={(e) => setUserId(e.target.value)}
            placeholder="아이디" autoComplete="username"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
          <input
            aria-label="비밀번호" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호" autoComplete="current-password"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-zinc-900"
          />
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button
          type="submit" disabled={busy || !userId || !password}
          className="mt-5 w-full rounded-lg bg-zinc-900 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
        >
          {busy ? '확인 중…' : '로그인'}
        </button>
        <p className="mt-4 text-center text-[11px] text-zinc-400">현대에버다임 · KSYSTEM 계정</p>
      </form>
    </div>
  );
}

// useSearchParams는 정적 렌더링 시 가장 가까운 Suspense 경계까지 클라이언트 렌더링으로
// 전환시킨다(Next.js 문서 권고). 경계가 없으면 `next build`가
// "Missing Suspense boundary with useSearchParams" 오류로 실패한다.
// 폴백은 실제 폼과 동일한 카드 골격을 보여줘 하이드레이션 시 레이아웃 흔들림이 없게 한다.
function LoginFormFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-100 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-lg font-bold tracking-tight text-zinc-900">POP NEW APP</h1>
        <p className="mt-1 text-center text-xs text-zinc-500">(POP / 모니터링)</p>
        <div className="mt-6 space-y-3">
          <div className="h-[42px] w-full animate-pulse rounded-lg border border-zinc-200 bg-zinc-50" />
          <div className="h-[42px] w-full animate-pulse rounded-lg border border-zinc-200 bg-zinc-50" />
        </div>
        <div className="mt-5 h-[42px] w-full animate-pulse rounded-lg bg-zinc-200" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFormFallback />}>
      <LoginForm />
    </Suspense>
  );
}
