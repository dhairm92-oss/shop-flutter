// Global test setup: browser APIs that jsdom does not provide, so recharts (ResizeObserver)
// and framer-motion / theme code (matchMedia) can mount in every test.
import '@testing-library/jest-dom/vitest';

class ResizeObserverMock {
  constructor(callback) {
    this.callback = callback;
  }

  observe() {}

  unobserve() {}

  disconnect() {}
}

function matchMediaMock(query) {
  return {
    matches: false,
    media: String(query),
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    }
  };
}

class IntersectionObserverMock {
  constructor(callback, options = {}) {
    this.callback = callback;
    this.root = options.root ?? null;
    this.rootMargin = options.rootMargin ?? '0px';
    this.thresholds = Array.isArray(options.threshold) ? options.threshold : [options.threshold ?? 0];
  }

  observe() {}

  unobserve() {}

  disconnect() {}

  takeRecords() {
    return [];
  }
}

function noop() {}

function install(target) {
  if (!target) return;
  if (typeof target.ResizeObserver === 'undefined') target.ResizeObserver = ResizeObserverMock;
  if (typeof target.IntersectionObserver === 'undefined') target.IntersectionObserver = IntersectionObserverMock;
  if (typeof target.matchMedia !== 'function') {
    Object.defineProperty(target, 'matchMedia', { writable: true, configurable: true, value: matchMediaMock });
  }
}

// jsdom logs "not implemented" errors for scrolling; page transitions and drawers call these.
function installScrollStubs(target) {
  if (!target) return;
  Object.defineProperty(target, 'scrollTo', { writable: true, configurable: true, value: noop });
}

install(globalThis);
if (typeof window !== 'undefined' && window !== globalThis) install(window);

if (typeof window !== 'undefined') {
  installScrollStubs(window);
  if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = noop;
  }
}
