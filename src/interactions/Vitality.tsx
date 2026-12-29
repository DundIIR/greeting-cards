import { useEffect, useRef, useState } from "react";
import { usePaintId } from "./shared";
import type { Effects } from "./shared";
import { greeting, formatCopy } from "../scenes/copy";
import "./vitality.css";
const text = greeting.scenes.vitality.interaction;

const point = (r: number, degrees: number) => {
  const rad = (degrees * Math.PI) / 180;
  return [160 + r * Math.sin(rad), 91 - r * Math.cos(rad)];
};
const engravedMarks = Array.from({ length: 20 }, (_, i) => {
  const a = -139 + i * (278 / 19);
  const p = point(58, a),
    q = point(i % 5 === 4 ? 47 : 49, a);
  return { x1: p[0], y1: p[1], x2: q[0], y2: q[1] };
});

function HealthDial({
  hp,
  pulse,
  seq,
}: {
  hp: number;
  pulse: string;
  seq: number;
}) {
  const id = usePaintId();
  const paint = (key: string) => "url(#" + id + key + ")";
  return (
    <svg viewBox="0 0 320 198" className="gc-hp__artwork" aria-hidden="true">
      <defs>
        <linearGradient id={id + "brass"} x1=".2" y1="0" x2=".8" y2="1">
          <stop stopColor="#edd5a1" />
          <stop offset=".18" stopColor="#b48b50" />
          <stop offset=".37" stopColor="#714628" />
          <stop offset=".50" stopColor="#c9a477" />
          <stop offset=".66" stopColor="#7d5132" />
          <stop offset=".83" stopColor="#af793e" />
          <stop offset="1" stopColor="#43291a" />
        </linearGradient>
        <linearGradient id={id + "rim"} x1=".15" y1=".04" x2=".91" y2=".92">
          <stop stopColor="#fff0bd" />
          <stop offset=".09" stopColor="#b38e55" />
          <stop offset=".25" stopColor="#684529" />
          <stop offset=".43" stopColor="#c6a56c" />
          <stop offset=".54" stopColor="#977044" />
          <stop offset=".70" stopColor="#3b241b" />
          <stop offset=".86" stopColor="#a57542" />
          <stop offset="1" stopColor="#d2a56d" />
        </linearGradient>
        <linearGradient id={id + "wood"} x1=".2" y1="0" x2=".55" y2="1">
          <stop stopColor="#8f582d" />
          <stop offset=".25" stopColor="#52331f" />
          <stop offset=".7" stopColor="#322019" />
          <stop offset="1" stopColor="#1c1713" />
        </linearGradient>
        <linearGradient id={id + "base"} x2=".14" y2="1">
          <stop stopColor="#c0874e" />
          <stop offset=".18" stopColor="#6d462a" />
          <stop offset=".54" stopColor="#41271c" />
          <stop offset="1" stopColor="#251910" />
        </linearGradient>
        <radialGradient id={id + "dial"} cx=".39" cy=".29" r=".75">
          <stop stopColor="#383334" />
          <stop offset=".46" stopColor="#222427" />
          <stop offset=".83" stopColor="#151b1c" />
          <stop offset="1" stopColor="#0d1315" />
        </radialGradient>
        <radialGradient id={id + "shadow"}>
          <stop stopColor="#120a05" stopOpacity=".84" />
          <stop offset=".58" stopColor="#150d09" stopOpacity=".53" />
          <stop offset="1" stopColor="#140b04" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + "garnet"} cx=".18" cy=".2" r=".97">
          <stop stopColor="#f5a37b" />
          <stop offset=".23" stopColor="#8f221f" />
          <stop offset=".55" stopColor="#6f151e" />
          <stop offset=".82" stopColor="#a23b28" />
          <stop offset="1" stopColor="#350e1b" />
        </radialGradient>
        <radialGradient id={id + "hit"}>
          <stop stopColor="#a93830" stopOpacity=".48" />
          <stop offset="1" stopColor="#692b25" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + "heal"}>
          <stop stopColor="#8d9c53" stopOpacity=".52" />
          <stop offset="1" stopColor="#406749" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + "glass"} x1=".24" y1=".04" x2=".72" y2=".86">
          <stop stopColor="#fff8d5" stopOpacity=".13" />
          <stop offset=".38" stopColor="#f8e6ab" stopOpacity=".03" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern
          id={id + "grip"}
          width="5.1"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-13)"
        >
          <path d="M.8 0V8" stroke="#38271d" strokeWidth="1.3" />
          <path
            d="M2.4 0V8"
            stroke="#e1c18a"
            strokeOpacity=".33"
            strokeWidth=".8"
          />
        </pattern>
      </defs>
      {/* A broad shadow, solid oak stand, inset brass hardware. No environmental
          image is replaced; the assembly reads as one freestanding artifact. */}
      <ellipse cx="160" cy="183" rx="146" ry="15" fill={paint("shadow")} />
      <path
        d="M37 134Q62 122 95 120l20-15 90 0 20 15q33 2 58 14l12 29-8 17Q160 198 33 180l-8-17Z"
        fill="#211814"
        stroke="#362318"
        strokeWidth="1.8"
      />
      <path
        d="M35 131Q160 109 285 131l12 29q-137 21-274 0Z"
        fill={paint("wood")}
        stroke="#68412a"
        strokeWidth="1.2"
      />
      <path
        d="M23 161Q160 178 297 161l-9 12Q160 192 32 173Z"
        fill={paint("base")}
        stroke="#b4814859"
      />
      <path
        d="M32 173Q160 189 288 173"
        stroke="#d7a260"
        strokeOpacity=".43"
        fill="none"
        strokeWidth=".9"
      />
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M${35 + i * 2} ${136 + i * 5}q32 -7 67 -8q25 -1 46 1t62 -1q45 3 70 8`}
          stroke={i % 2 ? "#cc9454" : "#211611"}
          strokeOpacity=".26"
          strokeWidth=".85"
          fill="none"
        />
      ))}
      {[51, 269].map((x) => (
        <g key={x}>
          <ellipse
            cx={x}
            cy="148"
            rx="29"
            ry="23"
            fill="#18120d"
            opacity=".8"
          />
          <ellipse
            cx={x}
            cy="145"
            rx="27"
            ry="23"
            fill={paint("brass")}
            stroke="#ad8050"
          />
          <ellipse
            cx={x}
            cy="145"
            rx="22.5"
            ry="19.5"
            fill="#3c2a20"
            stroke="#311e14"
            strokeWidth="1.5"
          />
        </g>
      ))}
      {/* Stand behind the turned, blackened-metal wheel. */}
      <path
        d="M111 161v13q49 12 98 0v-13"
        fill={paint("brass")}
        stroke="#68452b"
      />
      <circle
        cx="160"
        cy="99"
        r="80"
        fill="#20150e"
        stroke="#5b3e28"
        strokeWidth="2"
      />
      <circle cx="160" cy="97" r="79.5" fill={paint("brass")} />
      <path
        d="M80.4 93h159.2v11Q160 251 80.4 104Z"
        fill={paint("grip")}
        opacity=".58"
      />
      <circle
        cx="160"
        cy="91"
        r="79.7"
        fill={paint("rim")}
        stroke="#c3a16d"
        strokeWidth=".8"
      />
      <circle
        cx="160"
        cy="91"
        r="76.5"
        fill="#4a2d20"
        stroke="#ecce88"
        strokeOpacity=".78"
        strokeWidth=".8"
      />
      <circle
        cx="160"
        cy="91"
        r="74.2"
        fill={paint("brass")}
        stroke="#593d2e"
        strokeWidth="1.2"
      />
      <circle
        cx="160"
        cy="91"
        r="67.3"
        fill="#181817"
        stroke="#d3aa70"
        strokeWidth="1"
      />
      <circle
        cx="160"
        cy="91"
        r="64.5"
        fill={paint("dial")}
        stroke="#342e28"
        strokeWidth="1.5"
      />
      <path
        d="M99 81a63 63 0 0 1 101-39"
        stroke="#ffe0a2"
        strokeOpacity=".43"
        strokeWidth="1.05"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M221 101a63 63 0 0 1-98 45"
        stroke="#a57b45"
        strokeOpacity=".34"
        strokeWidth="1.15"
        fill="none"
        strokeLinecap="round"
      />
      {Array.from({ length: 8 }, (_, i) => {
        const [cx, cy] = point(70.9, i * 45);
        return (
          <g key={i} transform={`translate(${cx} ${cy}) rotate(${i * 45})`}>
            <circle
              r="2.05"
              fill={paint("brass")}
              stroke="#543829"
              strokeWidth=".45"
            />
            <path d="M-1 -1l2 2" stroke="#6b4c29" strokeWidth=".7" />
          </g>
        );
      })}
      {/* The twenty deep incisions are a physical-scale analogue indicator, not a second number. */}
      {engravedMarks.map((mark, i) => (
        <g key={i}>
          <line
            {...mark}
            stroke="#0f1111"
            strokeWidth="4.3"
            strokeLinecap="round"
          />
          <line
            {...mark}
            className={
              i < hp
                ? "gc-hp__graduation gc-hp__graduation--lit"
                : "gc-hp__graduation"
            }
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>
      ))}
      <circle
        cx="160"
        cy="91"
        r="44"
        fill="none"
        stroke="#8e7358"
        strokeOpacity=".35"
        strokeWidth=".65"
      />
      <path
        d="M125 124q35 7 70 0"
        fill="none"
        stroke="#d5aa72"
        strokeOpacity=".45"
        strokeWidth=".65"
      />
      <path
        d="M136 63q24-9 48 0"
        fill="none"
        stroke="#9e7a4d"
        strokeOpacity=".5"
        strokeWidth=".8"
      />
      <path
        d="M160 33l8 6 1 9-9 9-9-9 1-9Z"
        fill={paint("rim")}
        stroke="#f4cb90"
        strokeWidth=".55"
      />
      <path
        d="M160 36l5.8 4.8 .8 6.1L160 53l-6.6-6.1 .8-6.1Z"
        fill={paint("garnet")}
        stroke="#4c2417"
        strokeWidth=".7"
      />
      <path d="M160 36v8l-6.6 2.9 .8-6.1Z" fill="#e58e73" opacity=".38" />
      <path d="M160 44l6.6 2.9L160 53Z" fill="#2f1018" opacity=".48" />
      <circle cx="160" cy="91" r="63.5" fill={paint("glass")} />
      {pulse && (
        <circle
          key={seq}
          cx="160"
          cy="96"
          r="43"
          fill={paint(pulse)}
          className="gc-hp__pulse"
        />
      )}
      <text
        x="160"
        y="109.6"
        textAnchor="middle"
        fill="#0b1011"
        fontFamily="Georgia,serif"
        fontSize="40"
        fontWeight="500"
        letterSpacing="-2"
        transform="translate(0 1.5)"
      >
        {String(hp).padStart(2, "0")}
      </text>
      <text
        key={seq}
        x="160"
        y="110"
        textAnchor="middle"
        fill="#ffeac1"
        fontFamily="Georgia,serif"
        fontSize="40"
        letterSpacing="-2"
        fontWeight="500"
        className={
          pulse ? "gc-hp__value gc-hp__value--changing" : "gc-hp__value"
        }
      >
        {String(hp).padStart(2, "0")}
      </text>
      <text
        x="160"
        y="136.5"
        textAnchor="middle"
        fill="#d0aa79"
        fontFamily="system-ui,sans-serif"
        fontSize="9.5"
        fontWeight="600"
        letterSpacing="1.15"
      >
        {text.maximum}
      </text>
    </svg>
  );
}

export function VitalityCounter({
  effect,
  initialHp = 20,
  onChange,
}: Effects & { initialHp?: number; onChange?: (hp: number) => void }) {
  const initial = Number.isFinite(initialHp)
    ? Math.max(0, Math.min(20, Math.trunc(initialHp)))
    : 20;
  const [hp, setHp] = useState(initial);
  const [pulse, setPulse] = useState<"heal" | "hit" | "">("");
  const value = useRef(initial);
  const [seq, setSeq] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const change = (delta: number) => {
    const n = Math.max(0, Math.min(20, value.current + delta));
    if (n === value.current) return;
    value.current = n;
    setSeq((s) => s + 1);
    setHp(n);
    onChange?.(n);
    const kind = delta > 0 ? "heal" : "hit";
    setPulse(kind);
    effect?.(kind);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPulse(""), 650);
  };
  return (
    <div className="gc-art gc-hp">
      <div className="gc-hp__meter">
        <HealthDial hp={hp} pulse={pulse} seq={seq} />
        <div
          className="gc-hp__controls"
          role="group"
          aria-label={text.controlsLabel}
        >
          <button
            type="button"
            className="gc-hp__key gc-hp__key--decrease"
            aria-label={text.decreaseLabel}
            disabled={hp === 0}
            onClick={() => change(-1)}
          >
            <span aria-hidden="true">−</span>
          </button>
          <output
            className="gc-hp__announcement"
            aria-live="polite"
            aria-label={text.outputLabel}
          >
            {formatCopy(text.output, { hp })}
          </output>
          <button
            type="button"
            className="gc-hp__key gc-hp__key--increase"
            aria-label={text.increaseLabel}
            disabled={hp === 20}
            onClick={() => change(1)}
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </div>
    </div>
  );
}
