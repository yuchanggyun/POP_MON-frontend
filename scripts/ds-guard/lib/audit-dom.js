/* eslint-disable */
/**
 * KSDS ds-guard — 라이브 DOM 대비 전수 스캔 (브라우저에서 실행)
 *
 * ★ 이 스캔이 존재하는 이유 — 2026-09-07 첫 적용에서 **이것만이 결함을 찾아냈다.**
 *   빌드·타입·테스트·postcss 파싱·하드코딩 hex 0건 — 이 다섯이 전부 통과한 상태에서
 *   드릴다운 칩 3개가 "글자 없는 회색 덩어리"(대비 1.00)로 나갔고 사용자가 신고했다.
 *   이 스캔이 5건을 찾았고 수정 후 0건을 확인했다.
 *
 * 사용:
 *   ① devtools 콘솔에 붙여넣기
 *   ② puppeteer/playwright 의 evaluate 로 주입
 *   결과: { url, checked, failures[], indeterminate[] }
 *
 * ⚠ 반드시 **배포본**(.193)에서 돌린다. 로컬 dev 는 CSS 가 다를 수 있다.
 */
(function ksdsAuditDom() {
  /**
   * ⛔ 가드 1 — 하이드레이션 전에 재면 "미달 0"이 나온다. 그것은 통과가 아니라 **미검사**다.
   *   실측(2026-09-08): Next.js dev 의 `<style data-next-hide-fouc>body{display:none}</style>` 가
   *   남아 있는 동안 전 요소의 rect 가 0×0 이라 checked=0 · failed=0 이 나왔다.
   *   이 가드가 없으면 스캔은 **깨진 페이지를 합격 처리한다.**
   */
  if (document.querySelector('[data-next-hide-fouc]')) {
    return { ERROR: 'FOUC_STILL_PRESENT', hint: '하이드레이션 미완 — 탭을 전면에 두고 다시 실행하라(숨은 탭은 타이머가 지연된다)' };
  }

  /**
   * ⛔ 가드 2 — <style>/<script>/<noscript> 는 소스 텍스트를 텍스트 노드로 갖는다.
   *   후보에서 빼지 않으면 "텍스트를 가진 요소" 집계가 오염된다(실측 41개 중 4개가 이것이었다).
   */
  const SKIP = new Set(['STYLE', 'SCRIPT', 'NOSCRIPT', 'TITLE', 'TEMPLATE', 'HEAD', 'META', 'LINK']);

  const L = (c) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => {
    const la = L(a), lb = L(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  /** 'rgb(a,b,c)' | 'rgba(a,b,c,d)' → [r,g,b,a] */
  const rgb = (s) => {
    const m = String(s).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  /** src 를 dst 위에 알파 합성 */
  const over = (src, dst) => {
    const a = src[3];
    return [0, 1, 2].map((i) => Math.round(src[i] * a + dst[i] * (1 - a))).concat(1);
  };

  /**
   * 유효 배경색 — 투명이면 조상으로 올라가며 찾고, 반투명은 누적 합성한다.
   * 배경 이미지(그라디언트 포함)를 만나면 판정 불가로 표시한다.
   */
  function effectiveBg(el) {
    const stack = [];
    let cur = el;
    let hasImage = false;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') hasImage = true;
      const c = rgb(cs.backgroundColor);
      if (c && c[3] > 0) {
        stack.push(c);
        if (c[3] >= 1) break;
      }
      cur = cur.parentElement;
    }
    let base = [255, 255, 255, 1]; // 캔버스 기본 흰색
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return { color: base, hasImage, resolved: stack.length > 0 };
  }

  function isVisible(el) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  /** 요소 식별용 경로 */
  function pathOf(el) {
    const seg = [];
    let cur = el;
    for (let i = 0; cur && cur.nodeType === 1 && i < 4; i++) {
      let s = cur.tagName.toLowerCase();
      if (cur.id) { seg.unshift(s + '#' + cur.id); break; }
      const cls = (cur.className && typeof cur.className === 'string' ? cur.className : '')
        .trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      if (cls) s += '.' + cls;
      seg.unshift(s);
      cur = cur.parentElement;
    }
    return seg.join(' > ');
  }

  /** WCAG 1.4.3 — 대형 텍스트(24px 이상, 또는 18.66px 이상 bold)는 3:1 */
  function required(cs) {
    const px = parseFloat(cs.fontSize);
    const w = parseInt(cs.fontWeight, 10) || 400;
    return px >= 24 || (px >= 18.66 && w >= 700) ? 3.0 : 4.5;
  }

  const failures = [];
  const indeterminate = [];
  let checked = 0;

  for (const el of document.querySelectorAll('*')) {
    if (SKIP.has(el.tagName)) continue;
    // ★ 직접 텍스트 노드를 가진 요소만. 자식 있는 컨테이너를 빼면 .panelSubtitle 류를 놓친다.
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own.length) continue;
    if (!isVisible(el)) continue;

    const cs = getComputedStyle(el);
    const fg = rgb(cs.color);
    if (!fg) continue;
    const bg = effectiveBg(el);
    const fgc = fg[3] < 1 ? over(fg, bg.color) : fg;

    checked++;
    const r = ratio(fgc, bg.color);
    const need = required(cs);
    const rec = {
      path: pathOf(el),
      text: own.map((n) => n.textContent.trim()).join(' ').slice(0, 40),
      color: cs.color,
      bg: `rgb(${bg.color.slice(0, 3).join(',')})`,
      ratio: Math.round(r * 100) / 100,
      need,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
    };
    if (bg.hasImage) { indeterminate.push({ ...rec, why: 'background-image 있음 — 색만으로 판정 불가' }); continue; }
    if (r < need) failures.push(rec);
  }

  /**
   * ⛔ 가드 3 — 아무것도 검사하지 못했으면 그것은 실패다.
   *   "미달 0" 과 "검사 0" 은 절대 같은 결과로 보고하면 안 된다.
   *   참고 실측: 정상 화면은 19(빈 상태) ~ 3,849(데이터 있는 화면) 건이 잡힌다.
   */
  if (checked === 0) {
    return { ERROR: 'NOTHING_CHECKED', hint: '텍스트를 가진 가시 요소가 0개 — 렌더 실패이거나 뷰포트가 0×0 이다' };
  }

  failures.sort((a, b) => a.ratio - b.ratio);
  const out = {
    url: location.href,
    checked,
    failed: failures.length,
    // 대비 1.00 = 글자가 배경과 완전히 같다. 첫 적용에서 실제로 나간 유형이다.
    invisible: failures.filter((f) => f.ratio < 1.05).length,
    failures: failures.slice(0, 60),
    indeterminate: indeterminate.slice(0, 20),
  };
  if (typeof console !== 'undefined' && !globalThis.__KSDS_QUIET) {
    console.log(`[KSDS] ${out.url}\n  검사 ${checked} · 미달 ${out.failed} · 완전소실(≈1.00) ${out.invisible}`);
    if (out.failures.length) console.table(out.failures.slice(0, 25));
  }
  return out;
})();
