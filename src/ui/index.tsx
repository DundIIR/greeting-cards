import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, CSSProperties, MouseEventHandler, ReactNode } from 'react';

type Tone = 'winter' | 'hearth' | 'paper' | 'midnight';

export function StoryShell({ children, labels, onBack, onBookmarks, onSound, sound, soundAvailable = true }: {
  children: ReactNode; labels: { navLabel: string; backLabel: string; bookmarksLabel: string; soundUnavailable: string; soundOn: string; soundOff: string }; onBack?: () => void; onBookmarks?: () => void; onSound: MouseEventHandler<HTMLButtonElement>; sound: boolean; soundAvailable?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const setVisibility = () => { if (ref.current) ref.current.dataset.paused = String(document.hidden); };
    setVisibility();
    document.addEventListener('visibilitychange', setVisibility);
    return () => document.removeEventListener('visibilitychange', setVisibility);
  }, []);
  return <div ref={ref} className="story-shell">
    <nav className="shell-tools" aria-label={labels.navLabel}>
      {onBack ? <button className="shell-tool shell-tool--back" type="button" onClick={onBack} aria-label={labels.backLabel}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.5 12H4.5M11 5.5 4.5 12l6.5 6.5"/></svg>
      </button> : <span aria-hidden="true" />}
      <div className="shell-tools-end">
      {onBookmarks && <button className="shell-tool shell-tool--bookmark" type="button" onClick={onBookmarks} aria-label={labels.bookmarksLabel} title={labels.bookmarksLabel}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15.8l-6-4-6 4Z"/></svg>
      </button>}
      <button className="shell-tool shell-tool--sound" type="button" onClick={onSound}
        disabled={!soundAvailable} aria-pressed={soundAvailable && sound} title={soundAvailable ? undefined : labels.soundUnavailable} aria-label={!soundAvailable ? labels.soundUnavailable : sound ? labels.soundOn : labels.soundOff}>
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m3.3 9.5 4.3 0L13 5v14l-5.4-4.5H3.3z"/>
          {soundAvailable && sound ? <><path d="M16.4 8.5a5 5 0 0 1 0 7"/><path d="M19.1 5.5a9.3 9.3 0 0 1 0 13"/></> :
            <path d="m16.5 9.5 4.5 5m0-5-4.5 5"/>}
        </svg>
      </button>
      </div>
    </nav>
    {children}
  </div>;
}

export function Ornament({ className = '' }: { className?: string }) {
  return <svg className={'story-ornament ' + className} viewBox="0 0 116 16" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" strokeWidth=".8"><path d="M0 8h38l5-3 5 3-5 3-5-3m78 0H78l-5-3-5 3 5 3 5-3M51 8l7-6 7 6-7 6z"/><path d="M25 6.5h11m44 3h11"/></g>
    <path d="m58 5 3 3-3 3-3-3z" fill="currentColor"/>
  </svg>;
}

export function ScenePage({ sceneId, children, art, tone: chosenTone, cover = false, visual, eyebrow }: {
  sceneId: string; children: ReactNode; tone?: Tone; art?: string; cover?: boolean; visual?: ReactNode; eyebrow?: string;
}) {
  const tone: Tone = chosenTone ?? (cover ? 'winter' : 'hearth');
  return <article key={sceneId} className={'scene-page scene-page--' + tone + (cover ? ' scene-page--cover' : '')}
    data-scene={sceneId} data-has-visual={visual != null ? 'true' : undefined}>
    <div className="scene-world" aria-hidden="true">
      {art && <img src={art} className="scene-painting" alt="" draggable={false} fetchPriority={cover ? 'high' : 'auto'} />}
      <div className="scene-light"/>
      {tone === 'winter' && <><div className="scene-snow scene-snow--far"/><div className="scene-snow scene-snow--near"/><svg role="presentation" className="scene-smoke" viewBox="0 0 80 114" fill="none"><path d="M22 112c-16-26 26-28 15-49-9-18-43-13-21-46M33 114c-11-17 26-27 21-45-3-16-32-14-19-40C42 16 69 14 70 0" stroke="#deded7" strokeWidth="3" strokeLinecap="round"/></svg></>}
      <div className="scene-dusk"/>
    </div>
    <div className="scene-stage">{visual}</div>
    <div className="scene-reading">
      {eyebrow && <div className="scene-kicker">{eyebrow}</div>}
      {children}
    </div>
  </article>;
}

export function SceneIllustration({ src, alt = '', className = '', style }: { src: string; alt?: string; className?: string; style?: CSSProperties }) {
  return <img className={'scene-illustration ' + className} src={src} alt={alt} draggable={false} style={style} />;
}

export function SceneNarrative({ title, kicker, children, className = '' }: { title?: ReactNode; kicker?: string; children?: ReactNode; className?: string }) {
  return <section className={'scene-narrative ' + className}>
    {kicker && <p className="scene-kicker">{kicker}</p>}
    {title && <h1 className="scene-title" tabIndex={-1}>{title}</h1>}
    {children}
  </section>;
}

export function ActionButton({ secondary = false, className = '', children, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {secondary?: boolean}) {
  return <button type={type} className={(secondary ? 'action-secondary' : 'action-primary') + ' ' + className} {...rest}>
    <span>{children}</span>
    {!secondary && <svg className="action-fletching" aria-hidden="true" viewBox="0 0 24 16" fill="none">
      <path d="M1 8h19m-6-5 6.5 5-6.5 5" stroke="currentColor" strokeWidth="1.2"/><path d="m3 5 4 3-4 3" stroke="currentColor" strokeWidth=".8"/>
    </svg>}
  </button>;
}
