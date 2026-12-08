import { useEffect, useRef, type ReactNode } from 'react';

export type SpotlightAccent = 'emerald' | 'amber' | 'sky' | 'violet' | 'rose';

const ACCENT_RGBA: Record<SpotlightAccent, string> = {
  emerald: 'rgba(16, 185, 129, 0.16)',
  amber: 'rgba(245, 158, 11, 0.18)',
  sky: 'rgba(56, 189, 248, 0.16)',
  violet: 'rgba(139, 92, 246, 0.16)',
  rose: 'rgba(244, 63, 94, 0.16)',
};

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  accent?: SpotlightAccent;
  tilt?: boolean;
  maxTiltDeg?: number;
}

/**
 * Pointer-reactive spotlight + optional subtle 3D tilt card.
 * Uses cached ResizeObserver dimensions and rAF CSS-variable updates
 * so hover motion runs off the React render loop and respects reduced motion.
 */
export function SpotlightCard({
  children,
  className = '',
  accent = 'emerald',
  tilt = true,
  maxTiltDeg = 3.2,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const targetRef = useRef({ nx: 0, ny: 0, px: 50, py: 50, active: false });

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const updateRect = () => {
      const r = el.getBoundingClientRect();
      rectRef.current = { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    updateRect();

    const ro = new ResizeObserver(updateRect);
    ro.observe(el);
    window.addEventListener('scroll', updateRect, { passive: true });
    window.addEventListener('resize', updateRect, { passive: true });

    return () => {
      ro.disconnect();
      window.removeEventListener('scroll', updateRect);
      window.removeEventListener('resize', updateRect);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const commitVars = () => {
    rafRef.current = null;
    const el = cardRef.current;
    if (!el) return;
    const { nx, ny, px, py, active } = targetRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    el.style.setProperty('--spot-x', `${px.toFixed(1)}%`);
    el.style.setProperty('--spot-y', `${py.toFixed(1)}%`);
    el.style.setProperty('--spot-opacity', active ? '1' : '0');

    if (tilt && !reduced) {
      const rx = active ? (-ny * maxTiltDeg).toFixed(2) : '0';
      const ry = active ? (nx * maxTiltDeg).toFixed(2) : '0';
      el.style.setProperty('--tilt-x', `${rx}deg`);
      el.style.setProperty('--tilt-y', `${ry}deg`);
    }
  };

  const scheduleCommit = () => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(commitVars);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = rectRef.current ?? el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const relY = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);

    targetRef.current = {
      nx: relX * 2 - 1,
      ny: relY * 2 - 1,
      px: relX * 100,
      py: relY * 100,
      active: true,
    };
    scheduleCommit();
  };

  const handlePointerLeave = () => {
    targetRef.current = { nx: 0, ny: 0, px: 50, py: 50, active: false };
    scheduleCommit();
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        {
          '--spot-color': ACCENT_RGBA[accent],
        } as React.CSSProperties
      }
      className={`spotlight-card ${tilt ? 'spotlight-tilt' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
