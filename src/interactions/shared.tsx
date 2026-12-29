import { useId, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

export type Effects = { effect?: (id: string) => void };
export type GateProps = Effects & {
  initiallyReady?: boolean;
  onReady?: () => void;
};
export const vars = (v: Record<string, string | number>) => v as CSSProperties;
export const usePaintId = () => 'p' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

const reduced = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const watchReduced = (change: () => void) => {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener('change', change);
  return () => mq.removeEventListener('change', change);
};
export const useReducedMotion = () =>
  useSyncExternalStore(watchReduced, reduced, () => false);

export function Star({ x, y, r = 4 }: { x: number; y: number; r?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${r})`}
      d="M0 -1Q.12 -.13 1 0Q.12 .13 0 1Q-.12 .13 -1 0Q-.12 -.13 0 -1Z"
      fill="currentColor"
    />
  );
}

export function Sprig({
  x,
  y,
  angle = 0,
  scale = 1,
}: {
  x: number;
  y: number;
  angle?: number;
  scale?: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      <path d="M0 0Q10 -17 23 -41" strokeWidth="1.1" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M${3 + i * 3.1} ${-5 - i * 5.4}q-8 -1 -11 -8q8 1 11 8q-1 -8 3 -14`}
          strokeWidth=".8"
        />
      ))}
    </g>
  );
}

export function WinterFlake({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${r})`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth=".05"
    >
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <path
          key={a}
          transform={`rotate(${a})`}
          d="M0 0V-1M0 -.48L-.24 -.72M0 -.48L.24 -.72M0 -.74L-.16 -.9M0 -.74L.16 -.9"
        />
      ))}
    </g>
  );
}
