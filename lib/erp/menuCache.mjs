// K-System 메뉴 트리 TTL 캐시 (프로세스 내 메모리, next start 요청 간 상주).
// now(ms)는 호출부 주입 → 순수/테스트 가능. lazy 만료(접근 시 검사). 크기캡 없음(내부 사용자 소수).
const store = new Map();

function ttlMs() {
  const sec = Number(process.env.ERP_MENU_CACHE_TTL_SEC) || 300;
  return sec * 1000;
}

export function getMenuCached(key, now) {
  const e = store.get(key);
  if (e && e.expiresAt > now) return e.value;
  return null;
}

export function setMenuCached(key, value, now) {
  store.set(key, { value, expiresAt: now + ttlMs() });
}

export function _clearMenuCache() {
  store.clear();
}
