import { useLayoutEffect, useRef } from 'react';

// Smoothly animates items to their new positions when the list reorders (auto-scroll, R8).
export function useFlip(containerRef, deps) {
  const last = useRef(new Map());
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const items = el.querySelectorAll('[data-flip]');
    const next = new Map();
    items.forEach((node) => {
      const key = node.getAttribute('data-flip');
      const box = node.getBoundingClientRect();
      next.set(key, box.top);
      const prev = last.current.get(key);
      if (prev !== undefined && Math.abs(prev - box.top) > 1) {
        node.animate(
          [{ transform: `translateY(${prev - box.top}px)` }, { transform: 'translateY(0)' }],
          { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
      } else if (prev === undefined && last.current.size) {
        node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      }
    });
    last.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
