/**
 * Windway site motion engine.
 *
 * One small, dependency-free system drives every scroll effect on the landing page:
 *   [data-reveal]        gains `.is-in` once it scrolls into view (CSS handles the animation).
 *   [data-count]         counts up from 0 to its value when revealed.
 *   [data-parallax]      receives `--p` (0 → 1) while it travels through the viewport.
 *   [data-pin]           tall section with a sticky stage: receives `--p` and `data-step`.
 *   [data-tilt]          follows the pointer with `--rx` / `--ry`.
 *   [data-magnetic]      drifts toward the pointer with `--mx` / `--my`.
 * The root also gets `--scroll` (page progress) and the header gets `data-hidden` / `data-solid`.
 *
 * Everything is transform/opacity driven, batched in one rAF, and fully disabled for reduced motion.
 */
export interface SiteMotionOptions {
  reducedMotion?: boolean;
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function findScroller(root: HTMLElement): HTMLElement | Window {
  let node: HTMLElement | null = root.parentElement;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY)) return node;
    node = node.parentElement;
  }
  return window;
}

function countUp(el: HTMLElement, instant: boolean) {
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  const decimals = Number(el.dataset.decimals ?? 0);
  const pad = Number(el.dataset.pad ?? 0);
  const prefix = el.dataset.prefix ?? '';
  const format = (value: number) => prefix + value.toFixed(decimals).padStart(pad + (decimals ? decimals + 1 : 0), '0');
  if (instant) { el.textContent = format(target); return; }
  const duration = 1400;
  const start = performance.now();
  const step = (now: number) => {
    const t = clamp((now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 4);
    el.textContent = format(target * eased);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function installSiteMotion(root: HTMLElement, { reducedMotion = false }: SiteMotionOptions = {}) {
  const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const calm = reducedMotion || systemReduced;
  const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
  const scroller = findScroller(root);
  const header = root.querySelector<HTMLElement>('[data-header]');
  const progressBar = root.querySelector<HTMLElement>('[data-progress-bar]');
  const cleanups: (() => void)[] = [];

  root.classList.add('motion-ready');
  root.classList.toggle('motion-calm', calm);

  // ── Reveal + counters ───────────────────────────────────────────
  const revealTargets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal], [data-count]'));
  const reveal = (el: HTMLElement) => {
    if (el.classList.contains('is-in')) return;
    el.classList.add('is-in');
    if (el.dataset.count !== undefined) countUp(el, calm);
  };
  if (calm || !('IntersectionObserver' in window)) {
    revealTargets.forEach(reveal);
  } else {
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        reveal(entry.target as HTMLElement);
        io.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    revealTargets.forEach((el) => io.observe(el));
    cleanups.push(() => io.disconnect());
  }

  // ── Scroll-linked values ────────────────────────────────────────
  const parallax = Array.from(root.querySelectorAll<HTMLElement>('[data-parallax]'));
  const pins = Array.from(root.querySelectorAll<HTMLElement>('[data-pin]'));
  let lastY = 0;
  let frame = 0;

  const viewport = () => (scroller instanceof Window ? window.innerHeight : scroller.clientHeight);
  const scrollTop = () => (scroller instanceof Window ? window.scrollY : scroller.scrollTop);
  const scrollMax = () => (scroller instanceof Window
    ? document.documentElement.scrollHeight - window.innerHeight
    : scroller.scrollHeight - scroller.clientHeight);

  const update = () => {
    frame = 0;
    const vh = viewport();
    const y = scrollTop();
    const pageProgress = clamp(y / Math.max(1, scrollMax()));
    root.style.setProperty('--scroll', pageProgress.toFixed(4));
    if (progressBar) progressBar.style.transform = `scaleX(${pageProgress.toFixed(4)})`;

    if (header) {
      const goingDown = y > lastY + 4;
      const goingUp = y < lastY - 4;
      if (y < 120) header.dataset.hidden = 'false';
      else if (goingDown) header.dataset.hidden = 'true';
      else if (goingUp) header.dataset.hidden = 'false';
      header.dataset.solid = y > 40 ? 'true' : 'false';
    }
    lastY = y;
    if (calm) return;

    for (const el of parallax) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -vh || rect.top > vh * 2) continue;
      const p = clamp((vh - rect.top) / (vh + rect.height));
      el.style.setProperty('--p', p.toFixed(4));
    }
    for (const el of pins) {
      const rect = el.getBoundingClientRect();
      const travel = Math.max(1, rect.height - vh);
      const p = clamp(-rect.top / travel);
      el.style.setProperty('--p', p.toFixed(4));
      const steps = Number(el.dataset.steps ?? 0);
      if (steps > 0) el.dataset.step = String(Math.min(steps - 1, Math.floor(p * steps)));
    }
  };
  const requestUpdate = () => { if (!frame) frame = requestAnimationFrame(update); };
  scroller.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
  cleanups.push(() => {
    scroller.removeEventListener('scroll', requestUpdate);
    window.removeEventListener('resize', requestUpdate);
    if (frame) cancelAnimationFrame(frame);
  });
  update();

  // ── Smooth in-page anchors inside the custom scroller ───────────
  const onAnchor = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || !root.contains(link)) return;
    const target = root.querySelector<HTMLElement>(link.getAttribute('href')!);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  };
  root.addEventListener('click', onAnchor);
  cleanups.push(() => root.removeEventListener('click', onAnchor));

  // ── Pointer effects (desktop only) ──────────────────────────────
  if (!calm && finePointer) {
    const tilts = Array.from(root.querySelectorAll<HTMLElement>('[data-tilt]'));
    const magnets = Array.from(root.querySelectorAll<HTMLElement>('[data-magnetic]'));
    const hero = root.querySelector<HTMLElement>('[data-hero]');
    const onMove = (event: PointerEvent) => {
      const target = event.currentTarget as HTMLElement;
      const rect = target.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      if (target.hasAttribute('data-magnetic')) {
        target.style.setProperty('--mx', `${(x * 14).toFixed(2)}px`);
        target.style.setProperty('--my', `${(y * 10).toFixed(2)}px`);
      } else {
        target.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
        target.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
        target.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
        target.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
      }
    };
    const onLeave = (event: PointerEvent) => {
      const target = event.currentTarget as HTMLElement;
      ['--rx', '--ry', '--mx', '--my'].forEach((prop) => target.style.removeProperty(prop));
    };
    for (const el of [...tilts, ...magnets]) {
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
    }
    const onHeroMove = (event: PointerEvent) => {
      if (!hero) return;
      const x = event.clientX / window.innerWidth - 0.5;
      const y = event.clientY / window.innerHeight - 0.5;
      hero.style.setProperty('--hx', x.toFixed(3));
      hero.style.setProperty('--hy', y.toFixed(3));
    };
    hero?.addEventListener('pointermove', onHeroMove);
    cleanups.push(() => {
      for (const el of [...tilts, ...magnets]) {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
      }
      hero?.removeEventListener('pointermove', onHeroMove);
    });
  }

  return () => {
    cleanups.forEach((cleanup) => cleanup());
    root.classList.remove('motion-ready', 'motion-calm');
  };
}
