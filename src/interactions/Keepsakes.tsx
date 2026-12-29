import { useState } from 'react';
import { SnowGlobe } from './Globe';
import type { Effects } from './shared';
import { Sprig, Star, usePaintId, WinterFlake } from './shared';
import { greeting, templates, formatCopy } from '../scenes/copy';
const text = greeting.scenes;

// Line work drawn for this card, not a reproduction of commercial card art.
const guilloche = (
  w: number,
  h: number,
  amp: number,
  cycles: number,
  phase = 0
) => {
  const path: string[] = [];
  for (let i = 0; i <= 500; i++) {
    const a = (i / 500) * Math.PI * 2;
    const m = 1 + amp * Math.sin(cycles * a + phase);
    path.push(
      (i ? 'L' : 'M') +
        (w * Math.cos(a) * m).toFixed(2) +
        ' ' +
        (h * Math.sin(a) * m).toFixed(2)
    );
  }
  return path.join('') + 'Z';
};
const filigree = [0, Math.PI * 0.66, Math.PI * 1.33].map((p) =>
  guilloche(57, 57, 0.048, 24, p)
);
const wave = guilloche(64, 64, 0.026, 26);
type EditionProps = { serial: string; total: number };
export function EditionSeal({ serial, total }: EditionProps) {
  const id = usePaintId();
  return (
    <div
      className="gc-art gc-seal"
      role="img"
      aria-label={formatCopy(templates.scenes.edition.interaction.accessibleLabel,{serial,total})}
    >
      <svg viewBox="0 0 310 171" aria-hidden="true">
        <defs>
          <linearGradient id={id + 'plate'} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#97703d" />
            <stop offset=".18" stopColor="#e0c391" />
            <stop offset=".45" stopColor="#ad8e5c" />
            <stop offset=".7" stopColor="#e3c18a" />
            <stop offset="1" stopColor="#886035" />
          </linearGradient>
          <linearGradient id={id + 'rim'} x2=".95" y2=".6">
            <stop stopColor="#513c28" />
            <stop offset=".25" stopColor="#f4dbae" />
            <stop offset=".54" stopColor="#715637" />
            <stop offset=".82" stopColor="#edc98e" />
            <stop offset="1" stopColor="#785739" />
          </linearGradient>
          <linearGradient id={id + 'flash'}>
            <stop stopColor="#ffe5ab" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff5ce" stopOpacity=".4" />
            <stop offset="1" stopColor="#ffe5ab" stopOpacity="0" />
          </linearGradient>
          <clipPath id={id + 'face'}>
            <circle r="71" />
          </clipPath>
        </defs>
        <g transform="translate(155 85)">
          <path
            d="M-91 45Q-80 68 -45 72L-23 84l11-40ZM90 47Q80 66 44 73L25 84l-15-40Z"
            fill="#374238"
            stroke="#97805c"
            strokeWidth=".7"
          />
          <circle
            r="72.5"
            fill={`url(#${id}rim)`}
            stroke="#e0c39b"
            strokeWidth=".8"
          />
          <circle r="69.5" fill={`url(#${id}plate)`} stroke="#5d4831" />
          <circle
            r="67.3"
            fill="none"
            stroke="#705837"
            strokeDasharray=".75 2"
          />
          <g fill="none" stroke="#695437" strokeWidth=".59">
            {filigree.map((d, i) => (
              <path key={i} d={d} />
            ))}
            <path d={wave} />
          </g>
          <circle r="50" fill="none" stroke="#705837" strokeWidth=".55" />
          <g fill="#4a3722" textAnchor="middle" fontFamily="Georgia, serif">
            <text y="-29" fontSize="5.8" letterSpacing="2">
              {text.edition.interaction.stampLabel}
            </text>
            <text
              className="gc-seal__digits"
              y="12"
              fontSize="41"
              letterSpacing="-2.6"
            >
              {serial}
            </text>
            <path d="M-23 20h46" stroke="#755933" strokeWidth=".7" />
            <text y="33" fontSize="10" letterSpacing="2">
              / {total}
            </text>
          </g>
          <g color="#5e472b">
            <Star x={0} y={-45} r={3.5} />
            <Star x={-43} y={-1} r={2} />
            <Star x={43} y={-1} r={2} />
          </g>
          <g clipPath={`url(#${id}face)`}>
            <path
              className="gc-foil-glint"
              d="M-34 -85H-12L32 85H10Z"
              fill={`url(#${id}flash)`}
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

export function WinterDeck() {
  const id = usePaintId();
  const [turned, setTurned] = useState(false);
  return (
    <div className={'gc-art gc-deck' + (turned ? ' gc-deck--turned' : '')}>
      <button
        type="button"
        onClick={() => setTurned((p) => !p)}
        aria-label={text.deck.interaction.tiltLabel}
        aria-pressed={turned}
      >
        <svg viewBox="0 0 300 181" aria-hidden="true">
          <defs>
            <linearGradient id={id + 'case'} x2="1" y2="1">
              <stop stopColor="#602f32" />
              <stop offset=".4" stopColor="#54242a" />
              <stop offset=".7" stopColor="#722f32" />
              <stop offset="1" stopColor="#4a2024" />
            </linearGradient>
            <linearGradient id={id + 'foil'} x2="1" y2=".65">
              <stop stopColor="#9b7748" />
              <stop offset=".34" stopColor="#ead4a6" />
              <stop offset=".54" stopColor="#c5a16b" />
              <stop offset=".70" stopColor="#f7eac5" />
              <stop offset="1" stopColor="#9e794b" />
            </linearGradient>
          </defs>
          <ellipse
            cx="145"
            cy="167"
            rx="72"
            ry="5"
            fill="#0c0907"
            opacity=".39"
          />
          <g className="gc-deck__box">
            <path
              d="M105 20L121 12l92 2-17 8Z"
              fill="#d2b58d"
              stroke="#6b4c37"
              strokeWidth=".9"
            />
            {[0, 1, 2, 3, 4].map((i) => (
              <path
                key={i}
                d={`M${109 + i * 2.7} ${19 - i * 1.3}l90 1`}
                stroke="#927252"
                strokeWidth=".6"
              />
            ))}
            <path
              d="M196 22l17 -8v134l-17 13Z"
              fill="#392122"
              stroke="#c49d6e"
              strokeWidth=".7"
            />
            <path
              d="M105 20l91 2v139l-91 -1Z"
              fill={`url(#${id}case)`}
              stroke={`url(#${id}foil)`}
              strokeWidth="1.4"
            />
            <path
              d="M109 25l83 1v129l-83-1zM112 29l77 1v121l-77-1z"
              fill="none"
              stroke={`url(#${id}foil)`}
              strokeWidth=".72"
            />
            <g color="#dcca97">
              <WinterFlake x={151} y={90} r={18} />
              <Star x={151} y={42} r={3.3} />
              <Star x={150} y={135} r={3.1} />
            </g>
            <g fill="none" stroke={`url(#${id}foil)`} strokeWidth=".9">
              <path d="M128 88a23 26 0 1 1 46 0a23 26 0 1 1-46 0Z" />
              <path d="M124 90q-10 -25 17 -38m35 38q9 -26 -16 -37m12 50q-10 15 -21 20q-16 -7 -23 -21" />
              <path d="M117 36q1 14 9 17M185 36q-1 14 -9 17M117 144q1 -13 9 -17M185 144q-1 -13 -9 -17" />
            </g>
            <g color="#c6a575">
              <Sprig x={121} y={119} angle={-30} scale={0.45} />
              <Sprig x={181} y={120} angle={25} scale={-0.4} />
            </g>
            <path
              d="M166 15l13 .2 -12 7v14l-8-4 -5 3V21Z"
              fill="#c6a669"
              stroke="#7e603d"
              strokeWidth=".5"
            />
            <path d="M159 26l2-2 2 2-2 2z" fill="#795c3c" />
          </g>
        </svg>
      </button>
    </div>
  );
}

export function UniqueSeal({ serial, total, effect }: EditionProps & Effects) {
  return (
    <div className="gc-art gc-unique">
      <SnowGlobe revealed compact effect={effect} />
      <div
        className="gc-unique__border"
        role="img"
        aria-label={formatCopy(templates.scenes.unique.interaction.accessibleLabel,{serial,total})}
      >
        <span>✦</span>
        <div className="gc-unique__number">
          <i>
            {serial} / {total}
          </i>
          <b>
            1 <em>/</em> 1
          </b>
        </div>
        <small>{text.unique.interaction.caption}</small>
      </div>
    </div>
  );
}
