/** 라우트 정규화: 쿼리 제거 + 숫자 세그먼트 → :id (집계 카디널리티 억제) */
export function normalizeRoute(path: string): string {
  const noQuery = path.split('?')[0] ?? path;
  if (noQuery === '' || noQuery === '/') return noQuery;
  return noQuery
    .split('/')
    .map((seg) => (/^\d+$/.test(seg) ? ':id' : seg))
    .join('/');
}
