import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Star, usePaintId, useReducedMotion, vars } from './shared';
import type { GateProps } from './shared';
import { greeting } from '../scenes/copy';
const text = greeting.scenes.ring.interaction;

export function LevitatingRing({
  floating = false,
  initiallyReady = false,
  onReady,
  effect,
}: GateProps & { floating?: boolean }) {
  const [up, setUp] = useState(floating || initiallyReady);
  const started = useRef(false);
  const ready = useRef(onReady);
  useLayoutEffect(() => {
    ready.current = onReady;
  }, [onReady]);
  const reduced = useReducedMotion();
  const id = usePaintId();
  useEffect(() => {
    if (!started.current || !up) return;
    const t = window.setTimeout(() => ready.current?.(), reduced ? 40 : 1080);
    return () => window.clearTimeout(t);
  }, [up, reduced]);
  const lift = () => {
    if (started.current || up) return;
    started.current = true;
    setUp(true);
    effect?.('magic');
  };
  return (
    <div
      className={
        'gc-art gc-ring' +
        (up ? ' gc-ring--up' : '') +
        (floating || initiallyReady ? ' gc-ring--settled' : '')
      }
    >
      <svg
        viewBox="0 0 340 177"
        className="gc-ring__drawing"
        role="img"
        aria-label={
          up
            ? text.floatingLabel
            : text.restLabel
        }
      >
        <defs>
          <linearGradient
            id={id + 'metal'}
            x1=".1"
            y1=".1"
            x2=".95"
            y2=".88"
            gradientUnits="objectBoundingBox"
          >
            <stop stopColor="#64482a" />
            <stop offset=".14" stopColor="#faebc9" />
            <stop offset=".23" stopColor="#9a7341" />
            <stop offset=".40" stopColor="#fbe7b4" />
            <stop offset=".52" stopColor="#fffdfa" />
            <stop offset=".63" stopColor="#997445" />
            <stop offset=".76" stopColor="#e9c58f" />
            <stop offset=".9" stopColor="#75502f" />
            <stop offset="1" stopColor="#ecd4a4" />
          </linearGradient>
          <linearGradient id={id + 'inner'} x1="0%" y1="0%" x2="95%" y2="100%">
            <stop stopColor="#352b29" />
            <stop offset=".35" stopColor="#bc9667" />
            <stop offset=".62" stopColor="#6b5037" />
            <stop offset=".86" stopColor="#f2dcb2" />
            <stop offset="1" stopColor="#302624" />
          </linearGradient>
          <radialGradient id={id + 'shadow'}>
            <stop stopColor="#090807" stopOpacity=".75" />
            <stop offset=".45" stopColor="#160e09" stopOpacity=".38" />
            <stop offset="1" stopColor="#140b07" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id + 'surface'}>
            <stop stopColor="#a27542" stopOpacity=".3" />
            <stop offset="1" stopColor="#704526" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse
          cx="169"
          cy="145"
          rx="150"
          ry="27"
          fill={`url(#${id}surface)`}
        />
        <g fill="none" stroke="#ba8a50" strokeWidth=".65" opacity=".27">
          <path d="M33 145q58 -4 96 0t115 -2m-196 10q56 -3 77 -1m61 1 81 -3M78 136l61 -2m79 2 44 -1" />
        </g>
        <ellipse
          className="gc-ring__shadow"
          cx="170"
          cy="143"
          rx="70"
          ry="8"
          fill={`url(#${id}shadow)`}
        />
        <g className="gc-ring__rise">
          <g className="gc-ring__hover">
            <g className="gc-ring__tilt">
              <ellipse
                cx="170"
                cy="122"
                rx="53"
                ry="24"
                transform="rotate(-16 170 122)"
                fill="none"
                stroke="#4e3929"
                strokeWidth="13"
              />
              <ellipse
                cx="170"
                cy="120"
                rx="53"
                ry="24"
                transform="rotate(-16 170 120)"
                fill="none"
                stroke={`url(#${id}metal)`}
                strokeWidth="12"
              />
              <ellipse
                cx="170"
                cy="120"
                rx="48.4"
                ry="19.6"
                transform="rotate(-16 170 120)"
                fill="none"
                stroke={`url(#${id}inner)`}
                strokeWidth="3.3"
              />
              <path
                d="M118 127c-.9 -11 17 -24 42 -31"
                fill="none"
                stroke="#fff4d5"
                strokeWidth="1.5"
                opacity=".95"
              />
              <path
                d="M186 142q17 -6 25 -15"
                fill="none"
                stroke="#efcf98"
                strokeWidth="1.7"
                opacity=".85"
              />
              <g className="gc-ring__glint" color="#ffefc5">
                <Star x={128} y={109} r={5} />
              </g>
            </g>
          </g>
        </g>
        {[
          [106, 85],
          [137, 59],
          [213, 55],
          [232, 106],
          [155, 44],
        ].map(([x, y], i) => (
          <g
            key={i}
            className="gc-ring__mote"
            style={vars({ '--delay': i * 0.37 + 's' })}
            color="#f0d69b"
          >
            <Star x={x} y={y} r={i % 2 ? 1.8 : 2.4} />
          </g>
        ))}
      </svg>
      {!floating && !up && (
        <button className="gc-art__button" type="button" onClick={lift}>
          {text.liftAction} <span aria-hidden="true">✧</span>
        </button>
      )}
    </div>
  );
}
