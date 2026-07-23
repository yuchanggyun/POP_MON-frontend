const base = process.env.NEXT_PUBLIC_API_URL ?? '';
export async function fetchRows(params: Record<string, string> = {}): Promise<{ total: number; rows: Record<string, unknown>[] }> {
  const qs = new URLSearchParams(params).toString();
  const r = await fetch(`${base}/api/svc/repair-result-inquiry${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`조회 실패 (${r.status})`);
  const j = await r.json();
  return j.data ?? { total: 0, rows: [] };
}
