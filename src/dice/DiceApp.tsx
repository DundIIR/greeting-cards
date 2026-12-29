import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { DIE_KINDS, DIE_LABELS, MAX_DICE, advantage, combo, disadvantage, formatFace, percentile, roll, single, type DieKind, type RollResult, type RollSpec } from './model';
import { claimDice, clearDiceHistory, DICE_STORAGE_KEY, getDiceState, recordRoll, updateDiceSettings, type DiceSettings } from './storage';
import { DieView, RollStage } from './visual';
import { DiceInstall } from './pwa/DiceInstall';
import { isDiceAudioAvailable, playDiceEffect, setDiceAudioEnabled } from './audio';
import { isDicePreview } from './origin';
import { diceCopy as t, describeRoll, describeRollError, fill } from './copy';
import './dice.css';

export interface DiceAppProps {
  fromGreeting: boolean;
  onReturn?: () => void;
  onReceived?: () => void;
}
type PanelKind = 'history' | 'combo' | 'd20' | 'note' | 'result';
type D20Mode = 'single' | 'advantage' | 'disadvantage';
type IconName = 'back' | 'fast' | 'sound' | 'mute' | 'journal' | 'close' | 'repeat' | 'plus' | 'minus' | 'chevron' | 'check' | 'snow' | 'stack' | 'pair' | 'percent';

const SAMPLE: Record<DieKind,number> = {d4:4,d6:6,d8:8,d10:0,percent:30,d12:12,d20:20};
const MATERIAL: Record<DieKind,string> = t.materials;
const EMPTY_COUNTS = (): Record<DieKind,number> => ({d4:0,d6:0,d8:0,d10:0,percent:0,d12:0,d20:0});
const ASSET = import.meta.env.BASE_URL;
const noop=()=>{};
const DIE_REPEAT_COOLDOWN_MS=1000;
const diceStore = { getDiceState, claimDice, clearDiceHistory, recordRoll, updateDiceSettings };
const MODE_LABEL: Record<D20Mode,string> = {single:t.d20.modes.single.title,advantage:t.d20.modes.advantage.title,disadvantage:t.d20.modes.disadvantage.title};

function Icon({name,size=21}: {name:IconName,size?:number}) {
  const paths: Record<IconName,ReactNode> = {
    back: <path d="m11 5-7 7 7 7M4 12h16"/>,
    fast: <path className="dice-fast-glyph" d="M13.5 2.5 5.2 13h6.1l-1 8.5 8.5-11h-6.1z"/>, 
    sound: <><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></>,
    mute: <><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16 9 5 6m0-6-5 6"/></>,
    journal: <><path d="M6 4h13v16H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Zm1 0v16m3-11h6m-6 4h6"/><path d="M3 16h4"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    repeat: <><path d="M20 10a8 8 0 0 0-13-5L4 8m0-5v5h5m-5 6a8 8 0 0 0 13 5l3-3m0 5v-5h-5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    minus: <path d="M5 12h14"/>,
    chevron: <path d="m9 6 6 6-6 6"/>,
    check: <path d="m5 12 4 4 10-10"/>,
    snow: <><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 5 3 3 3-3m-6 14 3-3 3 3M5 10l4-.8-1-3.8m11 14.6-4-.8 1-3.8M5 14l4 .8-1 3.8m11-14.6-4 .8 1 3.8"/></>,
    stack: <><path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/></>,
    pair: <><path d="m7 4 4 2.5 0 5L7 14l-4-2.5 0-5zm10 6 4 2.5v5L17 20l-4-2.5v-5z"/></>,
    percent: <><path d="M6 18 18 6"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/></>,
  };
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function OrnamentMark() {
  return <svg className="dice-etched-mark" viewBox="0 0 140 140" aria-hidden="true" fill="none">
    <g stroke="currentColor" strokeWidth=".8"><circle cx="70" cy="70" r="62"/><circle cx="70" cy="70" r="55" strokeDasharray="1 5"/><path d="M70 5v14m0 102v14M5 70h14m102 0h14M24 24l10 10m72 72 10 10m-92 0 10-10m72-72 10-10"/>
      <path d="m70 28 37 21v42l-37 21-37-21V49zm0 0L45 82l62-33m-74 0 62 33-25-54M33 91l37-42 37 42M45 82l25 30 25-30H45zm0 0 25-33 25 33"/>
      <path d="m70 5 2 4-2 4-2-4zm0 122 2 4-2 4-2-4zM5 70l4-2 4 2-4 2zm122 0 4-2 4 2-4 2z"/>
    </g>
  </svg>;
}

function IconButton({icon,label,onClick,pressed,disabled,className=''}: {icon:IconName,label:string,onClick:()=>void,pressed?:boolean,disabled?:boolean,className?:string}) {
  return <button type="button" className={'dice-icon-button '+className} aria-label={label} title={label} onClick={onClick} aria-pressed={pressed} disabled={disabled}><Icon name={icon}/></button>;
}

function Primary({children,onClick,disabled=false}: {children:ReactNode,onClick:()=>void,disabled?:boolean}) {
  return <button type="button" className="dice-primary" disabled={disabled} onClick={onClick}>{children}<Icon name="chevron" size={18}/></button>;
}

function DieTile({kind,onClick,disabled,count,compact}: {kind:DieKind,onClick:()=>void,disabled?:boolean,count?:number,compact?:boolean}) {
  return <button type="button" className={'dice-tile'+(kind==='d20'?' dice-tile--hero':'')+(compact?' dice-tile--compact':'')} onClick={onClick} disabled={disabled}
      aria-label={fill(compact?t.controls.addDie:t.controls.rollDie,{die:DIE_LABELS[kind]})+(count?fill(t.controls.selectedCount,{count}):'')} data-kind={kind}>
    <span className="dice-tile-model"><DieView kind={kind} face={SAMPLE[kind]}/>{count!==undefined&&count>0&&<b className="dice-tile-count">{count}</b>}</span>
    <strong>{DIE_LABELS[kind]}</strong>
    {!compact&&<small>{MATERIAL[kind]}</small>}
  </button>;
}

function Panel({title,kicker,kind,onClose,children,footer}: {title:string,kicker?:string,kind:string,onClose:()=>void,children:ReactNode,footer?:ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null);
  const backdropPressed=useRef(false);
  useEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog.showModal();
    return()=>{if(dialog.open)dialog.close();previouslyFocused?.focus({preventScroll:true});};
  },[]);
  // A long press can open the notebook before the user's finger releases.
  // Its synthesized click may be retargeted to the newly opened dialog.
  // Require a genuine new pointerdown on the backdrop before closing.
  const close=(e:MouseEvent<HTMLDialogElement>)=>{
    const pressed=backdropPressed.current;backdropPressed.current=false;
    if(pressed&&e.target===e.currentTarget)onClose();
  };
  return <dialog ref={ref} className={'dice-panel dice-panel--'+kind} aria-labelledby={'dice-panel-'+kind+'-title'} onCancel={e=>{e.preventDefault();onClose();}} onPointerDown={e=>{backdropPressed.current=e.target===e.currentTarget;}} onClick={close}>
    <div className="dice-panel-inner">
      <header className="dice-panel-header"><span className="dice-rubric">{kicker??t.app.title}</span><IconButton icon="close" label={t.controls.close} onClick={onClose}/><h2 id={'dice-panel-'+kind+'-title'}>{title}</h2></header>
      <div className="dice-panel-scroll" role="region" aria-label={t.controls.panelBody} tabIndex={0}>{children}</div>
      {footer&&<footer className="dice-panel-footer">{footer}</footer>}
    </div>
  </dialog>;
}

function signed(n:number) { return n>0?'+ '+n:n<0?'− '+Math.abs(n):'0'; }
function points(n:number) { return n<0?'−'+Math.abs(n):String(n); }
function breakdown(r:RollResult) {
  const kept=r.faces.filter(f=>f.selected!==false).map(f=>String(f.value));
  if(r.spec.mode==='advantage'||r.spec.mode==='disadvantage') return r.faces.map(f=>String(f.value)).join(' и ') + (r.spec.modifier?' · '+kept[0]+' '+signed(r.spec.modifier):'')+' = '+points(r.total);
  const values=r.spec.mode==='percentile'?r.faces.map(f=>formatFace(f.kind,f.face)):kept;
  if(r.spec.mode==='single'&&r.faces[0].kind==='d10'&&r.faces[0].face===0) return '0 → 10'+(r.spec.modifier?' '+signed(r.spec.modifier)+' = '+points(r.total):'');
  return values.join(' + ')+(r.spec.modifier?' '+signed(r.spec.modifier):'')+(values.length>1||r.spec.modifier?' = '+points(r.total):'');
}
function Counter({label,value,min=-99,max=99,onChange}: {label:string,value:number,min?:number,max?:number,onChange:(value:number)=>void}) {
  return <div className="dice-counter">
    <span>{label}</span>
    <div className="dice-stepper">
      <button type="button" aria-label={fill(t.controls.decrease,{label:label.toLowerCase()})} disabled={value<=min} onClick={()=>onChange(value-1)}><Icon name="minus"/></button>
      <output aria-live="polite">{value>0&&min<0?'+'+value:points(value)}</output>
      <button type="button" aria-label={fill(t.controls.increase,{label:label.toLowerCase()})} disabled={value>=max} onClick={()=>onChange(value+1)}><Icon name="plus"/></button>
    </div>
  </div>;
}
function ClaimGift({onClaim,onUnwrap,onReturn}: {onClaim:()=>void,onUnwrap:()=>void,onReturn?:()=>void}) {
  const [unwrapped,setUnwrapped]=useState(false);
  const unwrap=()=>{if(unwrapped)return;onUnwrap();setUnwrapped(true);};
  return <main className="dice-page dice-claim">
    <div className="dice-claim-top">{onReturn&&<IconButton icon="back" className="dice-return-button" label={t.app.returnToStory} onClick={onReturn}/>}<span>{t.claim.caption}</span></div>
    <div className={'dice-claim-art'+(unwrapped?' dice-claim-art--open':'')}>
      <button type="button" className="dice-pouch" onClick={unwrap} disabled={unwrapped} aria-label={t.claim.closed.pouchLabel}>
        <img src={ASSET+'art/dice-pouch.webp'} alt={t.claim.closed.pouchAlt} draggable={false}/>
      </button>
      {unwrapped&&<div className="dice-claim-gems" aria-hidden="true">{DIE_KINDS.map((kind,i)=><span key={kind} style={{'--i':i} as CSSProperties}><DieView kind={kind} face={SAMPLE[kind]}/></span>)}</div>}
    </div>
    <div className="dice-claim-copy">
      <p className="dice-rubric">{unwrapped?t.claim.opened.kicker:t.claim.closed.kicker}</p>
      <h1>{unwrapped?t.claim.opened.title:t.claim.closed.title}</h1>
      {unwrapped?<><dl className="dice-claim-data"><div><dt>{t.claim.opened.rarityLabel}</dt><dd>{t.claim.opened.rarity}</dd></div><div><dt>{t.claim.opened.editionLabel}</dt><dd>{t.claim.opened.edition}</dd></div><div><dt>{t.claim.opened.durationLabel}</dt><dd>{t.claim.opened.duration}</dd></div><div><dt>{t.claim.opened.requirementLabel}</dt><dd>{t.claim.opened.requirement}</dd></div></dl><p>{t.claim.opened.description}</p></>:<p>{t.claim.closed.description}</p>}
    </div>
    <div className="dice-claim-action"><Primary onClick={unwrapped?onClaim:unwrap}>{unwrapped?t.claim.opened.action:t.claim.closed.action}</Primary></div>
  </main>;
}

export default function DiceApp({fromGreeting,onReceived,onReturn}: DiceAppProps) {
  const isPreview=isDicePreview();
  const store=diceStore;
  const [state,setState]=useState(()=>store.getDiceState());
  const [current,setCurrent]=useState<RollResult|null>(()=>state.history[0]??null);
  const [rolling,setRolling]=useState(false);
  const [animationId,setAnimationId]=useState<string|undefined>(()=>current?.id);
  const [duration,setDuration]=useState(1150);
  const [rethrowKey,setRethrowKey]=useState(0);
  const [effectId,setEffectId]=useState<string|null>(null);
  const [dieTapLocked,setDieTapLocked]=useState(false);
  const [panel,setPanel]=useState<PanelKind|null>(null);
  const [confirmClear,setConfirmClear]=useState(false);
  const [counts,setCounts]=useState(EMPTY_COUNTS);
  const [modifier,setModifier]=useState(0);
  const [d20Mode,setD20Mode]=useState<D20Mode>('single');
  const [d20Bonus,setD20Bonus]=useState(0);
  const [problem,setProblem]=useState('');
  const active=useRef<RollResult|null>(null);
  const activeAnimationId=useRef<string|null>(null);
  const activeRethrowKey=useRef(0);
  const dieReplayAllowedAt=useRef(0);
  const dieTapUnlockTimer=useRef<number|undefined>(undefined);
  const trayPointerStartedDuringRoll=useRef(false);
  const lastRethrowSound=useRef(0);
  const notified=useRef(false);
  const titleTimer=useRef<number|undefined>(undefined);
  const titleStart=useRef<{x:number,y:number}|null>(null);
  const latestSettings=useRef(state.settings);
  useEffect(()=>{latestSettings.current=state.settings;},[state.settings]);
  useEffect(()=>{document.title=t.app.title;},[]);
  const soundSupported=isDiceAudioAvailable();
  const sound=state.settings.sound&&soundSupported;
  useEffect(()=>setDiceAudioEnabled(sound),[sound]);
  useEffect(()=>{
    const refresh=()=>{
      const next=store.getDiceState();
      if(!next.settings.sound)setDiceAudioEnabled(false);
      if(performance.now()>=dieReplayAllowedAt.current)setDieTapLocked(false);
      latestSettings.current=next.settings;
      // Preserve the rolling result; the persistent store merges history on completion.
      setState(next);
    };
    const storage=(event:StorageEvent)=>{if(event.key===(isPreview?DICE_STORAGE_KEY+':preview':DICE_STORAGE_KEY)||event.key===null)refresh();};
    const visible=()=>{if(!document.hidden)refresh();};
    window.addEventListener('storage',storage);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',visible);
    return()=>{
      window.removeEventListener('storage',storage);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',visible);
    };
  },[store,isPreview]);
  const acquired=fromGreeting&&!state.claimed;
  const totalCount=Object.values(counts).reduce((a,b)=>a+b,0);
  useEffect(()=>{
    if(fromGreeting&&state.claimed&&!notified.current){notified.current=true;onReceived?.();}
  },[fromGreeting,state.claimed,onReceived]);
  useEffect(()=>()=>{setDiceAudioEnabled(false);window.clearTimeout(titleTimer.current);window.clearTimeout(dieTapUnlockTimer.current);},[]);

  const setSettings=(patch:Partial<Pick<DiceSettings,'sound'|'fast'>>)=>{
    const next=store.updateDiceSettings(patch);latestSettings.current=next.settings;setState(next);
    if(patch.sound!==undefined){setDiceAudioEnabled(next.settings.sound&&soundSupported);if(next.settings.sound)playDiceEffect('tap');}
  };
  const begin=(spec:RollSpec)=>{
    if(active.current)return;
    setProblem('');
    try{
      const fresh=store.getDiceState();latestSettings.current=fresh.settings;setState(fresh);
      const result=roll(spec);
      active.current=result;activeAnimationId.current=result.id;setAnimationId(result.id);setCurrent(result);setRolling(true);setEffectId(null);activeRethrowKey.current=0;setRethrowKey(0);lastRethrowSound.current=performance.now();
      // A throw is the game interaction itself, not decorative motion.
      setDuration(fresh.settings.fast?340:1150);
      setPanel(null);setConfirmClear(false);
      setDiceAudioEnabled(fresh.settings.sound&&soundSupported);playDiceEffect('roll');
    }catch(error){active.current=null;activeAnimationId.current=null;setRolling(false);setProblem(describeRollError(error));}
  };
  const finish=useCallback((id:string|undefined,settledKey:number)=>{
    const result=active.current;
    if(!result||activeAnimationId.current!==id||activeRethrowKey.current!==settledKey)return;
    active.current=null;activeAnimationId.current=null;setRolling(false);
    dieReplayAllowedAt.current=performance.now()+DIE_REPEAT_COOLDOWN_MS;
    setDieTapLocked(true);window.clearTimeout(dieTapUnlockTimer.current);
    dieTapUnlockTimer.current=window.setTimeout(()=>setDieTapLocked(false),DIE_REPEAT_COOLDOWN_MS);
    setState(store.recordRoll(result));setEffectId(result.id);
    if(latestSettings.current.sound){
      playDiceEffect('settle');
      if(result.natural)playDiceEffect(result.natural===20?'critical-success':'critical-failure');
    }
  },[store]);
  const repeatSettledDie=()=>{
    // Unlike the explicit Repeat button, a settled die ignores accidental taps
    // for one second. A blocked tap never pushes that deadline forward.
    if(!current||rolling||active.current||(!latestSettings.current.fast&&performance.now()<dieReplayAllowedAt.current))return;
    begin(current.spec);
  };
  const claim=()=>{setDiceAudioEnabled(sound);playDiceEffect('claim');setState(store.claimDice());};
  const closePanel=()=>{setPanel(null);setConfirmClear(false);};
  const open=(kind:PanelKind)=>{if(rolling&&kind!=='history')return;setPanel(kind);setConfirmClear(false);};
  const selectDie=(kind:DieKind)=>{
    if(kind!=='d20'){begin(single(kind));return;}
    begin(d20Mode==='advantage'?advantage(d20Bonus):d20Mode==='disadvantage'?disadvantage(d20Bonus):single('d20',d20Bonus));
  };
  const addKind=(kind:DieKind)=>setCounts(old=>Object.values(old).reduce((a,b)=>a+b,0)<MAX_DICE?{...old,[kind]:old[kind]+1}:old);
  const removeKind=(kind:DieKind)=>setCounts(old=>({...old,[kind]:Math.max(0,old[kind]-1)}));
  // Every intentional tap repeats the same specification with fresh fair entropy.
  // Keep the visual session stable, and commit only the last pending result.
  const extendRoll=()=>{
    if(!active.current||!rolling)return;
    try{
      const next=roll(active.current.spec);
      active.current=next;setCurrent(next);setProblem('');
      activeRethrowKey.current+=1;setRethrowKey(activeRethrowKey.current);
    }catch(error){setProblem(describeRollError(error));return;}
    const now=performance.now();
    if(latestSettings.current.sound&&now-lastRethrowSound.current>=280){
      lastRethrowSound.current=now;
      playDiceEffect('roll');
    }
  };
  const captureTrayClick=(event:MouseEvent<HTMLElement>)=>{
    const carryover=trayPointerStartedDuringRoll.current;
    trayPointerStartedDuringRoll.current=false;
    if(carryover&&!active.current&&event.detail!==0){
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const terms=DIE_KINDS.filter(k=>counts[k]>0).map(kind=>({kind,count:counts[kind]}));
  const clearTitleTimer=()=>{window.clearTimeout(titleTimer.current);titleTimer.current=undefined;titleStart.current=null;};
  const startTitle=(event:PointerEvent<HTMLButtonElement>)=>{
    clearTitleTimer();titleStart.current={x:event.clientX,y:event.clientY};
    titleTimer.current=window.setTimeout(()=>{titleTimer.current=undefined;setPanel('note');},700);
  };
  const moveTitle=(event:PointerEvent<HTMLButtonElement>)=>{
    const start=titleStart.current;if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>10)clearTitleTimer();
  };
  if(acquired)return <ClaimGift onReturn={onReturn} onClaim={claim} onUnwrap={()=>{setDiceAudioEnabled(sound);playDiceEffect('claim');}}/>;

  const shown=current&&!rolling?current:null;
  const critical=shown&&effectId===shown.id?shown.natural:undefined;
  const resultRows=(r:RollResult)=>r.faces.map((f,i)=><div className={'dice-result-row'+(f.selected===false?' dice-result-row--discarded':'')} key={i}><span>{DIE_LABELS[f.kind]} <small>{MATERIAL[f.kind]}</small></span><strong>{formatFace(f.kind,f.face)}{f.kind==='d10'&&f.face===0&&f.value===10?' → 10':''}</strong>{f.selected===true&&<Icon name="check" size={16}/>}</div>);
  return <main className="dice-page dice-table">
    <h1 className="dice-page-title">{t.app.title}</h1>
    <header className={"dice-topbar"+(onReturn?" dice-topbar--return":"")}>
      {onReturn&&<IconButton icon="back" className="dice-return-button" label={t.app.returnToStory} onClick={onReturn}/> }
      <button type="button" className="dice-wordmark" aria-label={t.app.title} onPointerDown={startTitle} onPointerMove={moveTitle} onPointerUp={clearTitleTimer} onPointerLeave={clearTitleTimer} onPointerCancel={clearTitleTimer} onClick={e=>{if(e.detail===0)setPanel('note');}}>
        <span className="dice-wordmark-title">{t.app.title}</span><span>{t.app.subtitle}</span>
      </button>
      <IconButton icon="fast" className="dice-fast-button" label={t.app.fastMode} pressed={state.settings.fast} onClick={()=>setSettings({fast:!state.settings.fast})}/>
      <IconButton icon={sound?'sound':'mute'} label={!soundSupported?t.app.soundUnavailable:sound?t.app.soundOff:t.app.soundOn} pressed={sound} disabled={!soundSupported} onClick={()=>setSettings({sound:!sound})}/>
      <IconButton icon="journal" label={t.app.history} onClick={()=>open('history')}/>
    </header>

    <section className={'dice-tray'+(rolling?' dice-tray--rolling':'')} aria-label={t.table.region} data-critical={critical??undefined} onPointerDownCapture={()=>{trayPointerStartedDuringRoll.current=Boolean(active.current);}} onClickCapture={captureTrayClick}>
      <div className="dice-tray-liner">
        <div className="dice-tray-name"><i/><span>{current?describeRoll(current.spec):t.table.idleTitle}</span><i/></div>
        <div className="dice-tray-natural" aria-live="polite">{shown?.natural&&<span className={'dice-natural dice-natural--'+shown.natural}>{shown.natural===20?t.table.critSuccess:t.table.critFailure}</span>}</div>
        <div className="dice-stage">
          {current?<RollStage faces={current.faces} rolling={rolling} rollId={animationId} duration={duration} rethrowKey={rethrowKey} onComplete={key=>finish(animationId,key)} onDieTap={repeatSettledDie} dieTapDisabled={!state.settings.fast&&dieTapLocked}/>:<div className="dice-stage-empty"><OrnamentMark/><span>{t.table.idleWish}</span></div>}
        </div>
        <div className="dice-outcome" aria-live="polite" aria-atomic="true">
          {shown?<div className="dice-total-line"><button type="button" className="dice-total" onClick={()=>open('result')} aria-label={t.table.result+' '+points(shown.total)+'. '+t.table.resultDetails} aria-haspopup="dialog"><Icon name="chevron" size={17}/><span>{points(shown.total)}</span><Icon name="chevron" size={17}/></button><button type="button" className="dice-repeat" onClick={()=>begin(shown.spec)} aria-label={t.controls.repeatRoll}><Icon name="repeat" size={17}/></button></div>:<div className="dice-no-result"><strong>{rolling?t.table.rolling:t.table.idleHint}</strong><span>{rolling?'':t.table.fairness}</span></div>}
          {problem&&<p className="dice-problem" role="alert">{problem}</p>}
        </div>
        {rolling&&<button type="button" className="dice-rethrow-hit" aria-label={t.table.rethrowAction} onClick={extendRoll}/>}
        {critical&&<div key={effectId} className={'dice-critical-burst dice-critical-burst--'+critical} aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i} style={{'--i':i} as CSSProperties}/>)}</div>}
      </div>
    </section>

    <section className="dice-collection" aria-label={t.table.collection}>
      <div className="dice-section-heading"><span>{t.table.collectionHeading}</span><span>{state.rollsCompleted?fill(t.table.rollsCompleted,{count:state.rollsCompleted}):t.table.emptyCollectionCount}</span></div>
      <div className="dice-inventory">{DIE_KINDS.map(kind=><DieTile key={kind} kind={kind} disabled={rolling} onClick={()=>selectDie(kind)}/>)}</div>
    </section>
    <div className="dice-mode-bar">
      <button type="button" disabled={rolling} onClick={()=>begin(percentile())} aria-label={`${t.table.percentMode} · D100`}><Icon name="percent" size={20}/><span>{t.table.percentMode}</span></button>
      <button type="button" disabled={rolling} onClick={()=>open('combo')}><Icon name="stack" size={20}/><span>{t.table.comboMode}</span></button>
      <button type="button" disabled={rolling} onClick={()=>open('d20')} aria-label={`${t.table.fateMode} · D20 · ${MODE_LABEL[d20Mode]}${d20Bonus?' '+signed(d20Bonus):''}`}><Icon name="pair" size={20}/><span>{t.table.fateMode}</span></button>
    </div>

    {panel==='history'&&<Panel kind="history" kicker={t.history.kicker} title={t.history.title} onClose={closePanel}
      footer={state.history.length>0&&(confirmClear?<div className="dice-confirm"><p>{t.history.clearConfirmation}</p><div><button type="button" className="dice-quiet" onClick={()=>setConfirmClear(false)}>{t.controls.cancel}</button><button type="button" className="dice-danger" onClick={()=>{setState(store.clearDiceHistory());setConfirmClear(false);}}>{t.history.confirmClear}</button></div></div>:<button type="button" className="dice-quiet dice-full" onClick={()=>setConfirmClear(true)}>{t.history.clearAction}</button>)}>
      {state.history.length?<ol className="dice-history">{state.history.map(entry=><li key={entry.id}><div><time dateTime={new Date(entry.timestamp).toISOString()}>{new Date(entry.timestamp).toLocaleString('ru-RU',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'})}</time><h3>{describeRoll(entry.spec)}</h3><p>{breakdown(entry)}</p></div><strong>{points(entry.total)}</strong><IconButton icon="repeat" label={fill(t.controls.repeatSpec,{spec:describeRoll(entry.spec)})} disabled={rolling} onClick={()=>begin(entry.spec)}/></li>)}</ol>:<div className="dice-empty-journal"><Icon name="journal" size={41}/><p>{t.history.emptyDescription}</p><small>{t.history.emptyCaption}</small></div>}
    </Panel>}

    {panel==='combo'&&<Panel kind="combo" kicker={fill(t.combo.kicker,{max:MAX_DICE})} title={t.combo.title} onClose={closePanel} footer={<><Primary disabled={!totalCount||rolling} onClick={()=>begin(combo(terms,modifier))}>{fill(t.combo.rollAction,{count:totalCount||''})}</Primary><button type="button" className="dice-quiet dice-full" disabled={!totalCount&&!modifier} onClick={()=>{setCounts(EMPTY_COUNTS());setModifier(0);}}>{t.combo.clearAction}</button></>}>
      <p className="dice-panel-intro">{t.combo.description}</p><div className="dice-combo-inventory">{DIE_KINDS.map(kind=><DieTile key={kind} kind={kind} compact count={counts[kind]} disabled={totalCount>=MAX_DICE} onClick={()=>addKind(kind)}/>)}</div>
      <div className="dice-combo-summary"><span>{fill(t.combo.selected,{count:totalCount,max:MAX_DICE})}</span><strong>{terms.length?describeRoll(combo(terms,modifier)):t.combo.empty}</strong></div>
      {terms.map(({kind,count})=><div className="dice-combo-term" key={kind}><span>{DIE_LABELS[kind]} · {MATERIAL[kind]}</span><div className="dice-term-stepper"><button type="button" onClick={()=>removeKind(kind)} aria-label={fill(t.controls.removeDie,{die:DIE_LABELS[kind]})}><Icon name="minus" size={16}/></button><b>{count}</b><button type="button" disabled={totalCount>=MAX_DICE} onClick={()=>addKind(kind)} aria-label={fill(t.controls.addAnotherDie,{die:DIE_LABELS[kind]})}><Icon name="plus" size={16}/></button></div></div>)}
      <Counter label={t.controls.modifier} value={modifier} onChange={setModifier}/>
    </Panel>}

    {panel==='d20'&&<Panel kind="d20" kicker={t.d20.kicker} title={t.d20.title} onClose={closePanel} footer={<Primary disabled={rolling} onClick={()=>selectDie('d20')}>{t.d20.action}</Primary>}>
      <div className="dice-d20-panel-art"><DieView kind="d20" face={20}/></div><div className="dice-radio-group" role="group" aria-label={t.d20.modeLabel}>{(['single','advantage','disadvantage'] as const).map(mode=><button type="button" key={mode} aria-pressed={d20Mode===mode} onClick={()=>setD20Mode(mode)}><span><strong>{MODE_LABEL[mode]}</strong><small>{t.d20.modes[mode].description}</small></span>{d20Mode===mode&&<Icon name="check" size={19}/>}</button>)}</div>
      <Counter label={t.controls.modifier} value={d20Bonus} onChange={setD20Bonus}/>
    </Panel>}

    {panel==='result'&&shown&&<Panel kind="result" kicker={describeRoll(shown.spec)} title={fill(t.result.title,{total:points(shown.total)})} onClose={closePanel} footer={<Primary disabled={rolling} onClick={()=>begin(shown.spec)}>{t.controls.repeatRoll}</Primary>}>
      <p className="dice-panel-intro">{breakdown(shown)}</p>{shown.natural&&<p className={'dice-natural dice-natural--'+shown.natural}>{shown.natural===20?t.table.critSuccess:t.table.critFailure}</p>}<div className="dice-result-list">{resultRows(shown)}</div>{shown.spec.modifier!==0&&<div className="dice-counter"><span>{t.controls.modifier}</span><strong>{signed(shown.spec.modifier)}</strong></div>}
    </Panel>}

    {panel==='note'&&<Panel kind="note" kicker={t.note.kicker} title={t.note.title} onClose={closePanel} footer={<Primary onClick={closePanel}>{t.note.action}</Primary>}>
      <div className="dice-secret-note"><Icon name="snow" size={42}/>{t.note.paragraphs.map((text,index)=><p key={index}>{text}</p>)}<small>{t.note.signature.map((text,index)=><Fragment key={index}>{index>0&&<br/>}{text}</Fragment>)}</small></div>
    </Panel>}
    <DiceInstall claimed={state.claimed} rollsCompleted={state.rollsCompleted} open={false} onClose={noop}/>
  </main>;
}
