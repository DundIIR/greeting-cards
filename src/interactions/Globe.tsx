import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Star, usePaintId, useReducedMotion } from './shared';
import type { GateProps } from './shared';
import { greeting } from '../scenes/copy';
import { advanceSnow, advanceBonus, addBonus, createBonus, createSnow, liftExtraSnow, shakeSnow, snowOpacity, SNOW_COUNT, COMPACT_SNOW_COUNT, BONUS_SNOW_COUNT, COMPACT_BONUS_COUNT, MAX_SNOW_SHAKES } from './globe-snow';
const text = greeting.scenes.globe.interaction;

export function SnowGlobe({
  revealed = false,
  compact = false,
  initiallyReady = false,
  onReady,
  effect,
}: GateProps & { revealed?: boolean; compact?: boolean }) {
  const reduced = useReducedMotion(),
    id = usePaintId();
  const instant = revealed || initiallyReady;
  const [settled, setSettled] = useState(instant);
  const baseCount = compact ? COMPACT_SNOW_COUNT : SNOW_COUNT;
  const layerSize = compact ? COMPACT_BONUS_COUNT : BONUS_SNOW_COUNT;
  const [initialParticles] = useState(() => createSnow(baseCount + layerSize * MAX_SNOW_SHAKES));
  const particleRef = useRef<ReturnType<typeof createSnow>|null>(null);
  const bonusGroups = useRef<(SVGGElement|null)[]>([]);
  const bonus = useRef(createBonus());
  const snowNodes = useRef<(SVGCircleElement|null)[]>([]);
  const turbulence = useRef(0);
  const elapsed = useRef(0);
  useEffect(() => {
    if (reduced) {
      bonus.current = createBonus();
      bonusGroups.current.forEach(group => group?.setAttribute('opacity', '0'));
      return;
    }
    const particles = particleRef.current ??= initialParticles.map(p=>({...p}));
    let frame=0, previous=0;
    const tick=(timestamp:number)=>{
      const dt=previous===0?0:Math.min(.05,(timestamp-previous)/1000);
      previous=timestamp;
      elapsed.current+=dt;
      const previousBonus=bonus.current;
      bonus.current=advanceBonus(previousBonus,dt);
      const active=particles.slice(0,baseCount+bonus.current.count*layerSize);
      turbulence.current=advanceSnow(active,dt,elapsed.current,turbulence.current);
      bonus.current.visibility.forEach((value,i)=>{
        if(value!==previousBonus.visibility[i])bonusGroups.current[i]?.setAttribute('opacity',value.toFixed(3));
      });
      active.forEach((p,i)=>{
        const node=snowNodes.current[i];
        if(!node)return;
        node.setAttribute('cx',(155+p.x).toFixed(2));
        node.setAttribute('cy',(93+p.y).toFixed(2));
        node.setAttribute('opacity',snowOpacity(p,turbulence.current).toFixed(2));
      });
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[initialParticles,baseCount,layerSize,reduced]);
  const finished = useRef(instant),
    cb = useRef({ onReady, effect });
  useLayoutEffect(() => {
    cb.current = { onReady, effect };
  }, [onReady, effect]);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setSettled(true);
    cb.current.onReady?.();
  };
  useEffect(() => {
    if (finished.current) return;
    const t = window.setTimeout(finish, reduced ? 180 : 4700);
    return () => clearTimeout(t);
  }, [reduced]);
  const onTap = () => {
    if (!finished.current) finish();
    if (!reduced) {
      const particles = particleRef.current ??= initialParticles.map(p=>({...p}));
      const previousCount=bonus.current.count;
      bonus.current=addBonus(bonus.current);
      if(bonus.current.count>previousCount){
        const start=baseCount+previousCount*layerSize;
        liftExtraSnow(particles.slice(start,start+layerSize));
      }
      shakeSnow(particles.slice(0,baseCount+bonus.current.count*layerSize));
      turbulence.current=1;
    }
    effect?.('magic');
  };
  return (
    <div
      className={
        'gc-art gc-globe ' +
        (settled ? 'gc-globe--settled' : 'gc-globe--reveal') +
        (compact ? ' gc-globe--compact' : '')
      }
    >
      <button
        type="button"
        className="gc-globe__stage"
        aria-label={
          settled
            ? text.swirlLabel
            : text.skipLabel
        }
        onClick={onTap}
      >
        <svg
          viewBox={compact?"0 0 310 218":"65 8 180 204"}
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <defs>
            <clipPath id={id + 'ball'}>
              <circle cx="155" cy="93" r="77" />
            </clipPath>
            <linearGradient id={id + 'edge'} x1="0%" y1="0%" x2="95%" y2="100%">
              <stop stopColor="#f1e2c6" stopOpacity=".93" />
              <stop offset=".24" stopColor="#e9f4f4" stopOpacity=".18" />
              <stop offset=".62" stopColor="#e6ebda" stopOpacity=".42" />
              <stop offset="1" stopColor="#f5daa8" stopOpacity=".89" />
            </linearGradient>
            <radialGradient id={id + 'glass'} cx=".48" cy=".35" r=".64">
              <stop offset=".34" stopColor="#eee7d0" stopOpacity="0" />
              <stop offset=".80" stopColor="#bcd1d3" stopOpacity=".06" />
              <stop offset=".96" stopColor="#d2e7ec" stopOpacity=".33" />
              <stop offset="1" stopColor="#d1d6c3" stopOpacity=".13" />
            </radialGradient>
            <linearGradient id={id + 'lathe'}>
              <stop stopColor="#392820" />
              <stop offset=".12" stopColor="#55372c" />
              <stop offset=".30" stopColor="#976a46" />
              <stop offset=".51" stopColor="#7b4e34" />
              <stop offset=".80" stopColor="#4a3229" />
              <stop offset="1" stopColor="#33221e" />
            </linearGradient>
            <linearGradient id={id + 'brass'}>
              <stop stopColor="#604731" />
              <stop offset=".17" stopColor="#c5a06b" />
              <stop offset=".37" stopColor="#e8cd90" />
              <stop offset=".64" stopColor="#98734c" />
              <stop offset="1" stopColor="#493727" />
            </linearGradient>
          </defs>
          <ellipse
            cx="155"
            cy="203"
            rx="72"
            ry="5"
            fill="#130f0a"
            opacity=".47"
          />
          <g className="gc-globe__camera">
            <g clipPath={`url(#${id}ball)`}>
              <circle cx="155" cy="93" r="79" fill="#1c333d" />
              <g fill="#e1cf9e" opacity=".78">
                <Star x={137} y={38} r={1.8} />
                <Star x={178} y={41} r={1.3} />
              </g>
              <path d="M75 143q38-19 71-9t86-5v42H75z" fill="#657587" />
              <path d="M103 119l28-28 25 25v30l-53-4z" fill="#644730" />
              <path d="M99 118l32-32 31 30-7 4-24-23-23 23z" fill="#dedfd3" />
              <path d="M111 124h10v13h-10zm21-4h10v12h-10z" fill="#ebbb72" />
              <image
                href={import.meta.env.BASE_URL + 'art/exterior.webp'}
                x="76"
                y="12"
                width="158"
                height="164"
                preserveAspectRatio="xMidYMid slice"
              />
              <g className="gc-globe__snow">
                {initialParticles.slice(0,baseCount).map((p,i)=><circle key={i} ref={node=>{snowNodes.current[i]=node;}}
                  className="gc-globe__flake" cx={155+p.x} cy={93+p.y} r={p.radius}
                  fill={p.gold?'#f0ca85':'#fbf2df'} opacity={snowOpacity(p,0)} />)}
                <g className="gc-globe__bonus">
                  {Array.from({length:MAX_SNOW_SHAKES},(_,layer)=>{
                    const start=baseCount+layer*layerSize;
                    return <g key={layer} className="gc-globe__bonus-layer" ref={node=>{bonusGroups.current[layer]=node;}} opacity="0">
                      {initialParticles.slice(start,start+layerSize).map((p,i)=><circle key={i} ref={node=>{snowNodes.current[start+i]=node;}}
                        className="gc-globe__flake" cx={155+p.x} cy={93+p.y} r={p.radius}
                        fill={p.gold?'#f0ca85':'#fbf2df'} opacity={snowOpacity(p,0)} />)}
                    </g>;
                  })}
                </g>
              </g>
              <image
                className="gc-globe__interior"
                href={import.meta.env.BASE_URL + 'art/interior.webp'}
                x="76"
                y="12"
                width="158"
                height="164"
                preserveAspectRatio="xMidYMid slice"
              />
            </g>
            <g className="gc-globe__reflections">
              <circle
                cx="155"
                cy="93"
                r="77.4"
                fill={`url(#${id}glass)`}
                stroke={`url(#${id}edge)`}
                strokeWidth="1.7"
              />
              <path
                d="M91 83q7-33 32-48"
                fill="none"
                stroke="#fff9e6"
                strokeWidth="3"
                strokeLinecap="round"
                opacity=".75"
              />
              <path
                d="M96 84q5-21 17-34"
                fill="none"
                stroke="#ecf1ed"
                strokeWidth=".8"
                opacity=".8"
              />
              <path
                d="M217 104q-2 17-13 30"
                fill="none"
                stroke="#f8e9c9"
                strokeWidth="2"
                strokeLinecap="round"
                opacity=".57"
              />
              <g color="#f4e3bf">
                <Star x={106} y={49} r={3.5} />
              </g>
            </g>
            <g className="gc-globe__base">
              <path
                d="M115 153q40 8 80 0l6 9q-3 6-7 10l5 8 7 6v9q-51 17-102 0v-9l7-6 5-9-6-10z"
                fill={`url(#${id}lathe)`}
                stroke="#674a35"
                strokeWidth=".85"
              />
              <path
                d="M111 160q44 12 88 0m-85 12q40 9 80 0m-86 10q45 14 92 0m-95 9q48 15 100 0"
                fill="none"
                stroke="#412b21"
                strokeWidth="1.5"
              />
              <path
                d="M112 161q45 11 86 0m-92 32q47 14 98 0"
                fill="none"
                stroke={`url(#${id}brass)`}
                strokeWidth="1.5"
              />
              <path
                d="M141 174q14 2 28 0v8q-14 3-28 0z"
                fill={`url(#${id}brass)`}
              />
              <g color="#674a2d">
                <Star x={155} y={179} r={2.2} />
              </g>
            </g>
          </g>
        </svg>
        <span className="gc-globe__hint">
          {settled
            ? text.swirlHint
            : text.skipHint}
        </span>
      </button>
    </div>
  );
}
