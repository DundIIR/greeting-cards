import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScenePage, SceneNarrative, ActionButton, SceneIllustration } from '../ui';
import { LevitatingRing, VitalityCounter, LuckyDie, WinterDeck, EditionSeal, SnowGlobe } from '../interactions';
import type { SceneContentProps } from '../engine/types';
import { isArchiveVisit } from './bookmarks';
import { cardConfig, isSceneId, type SceneId } from './config';
import { copy, diceInvitation, deckFolios, ringGuide, ringGuideMedia, greeting, formatCopy } from './copy';
import './story.css';

const asset = (path: string) => import.meta.env.BASE_URL + path;
const art = cardConfig.assets;
const text = greeting.scenes;
const common = greeting.global.story;
const parcelAlt = [text["parcel-i"].artLabel, text["parcel-ii"].artLabel, text["parcel-iii"].artLabel];
const giftKeys = cardConfig.gifts;
const parcelIds = ['parcel-i','parcel-ii','parcel-iii'];
const confirmSounds: Partial<Record<SceneId,string>> = {threshold:'door',guest:'paper',pact:'seal','parcel-i':'paper','parcel-ii':'paper','parcel-iii':'paper',riddle:'finale',wishes:'paper'};

// Editable inline links in story copy; render only HTTPS links as anchors.
function storyInline(value: string): ReactNode {
  const pattern=/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
  const parts: ReactNode[]=[];
  let cursor=0;
  for (const match of value.matchAll(pattern)) {
    const index=match.index!;
    parts.push(value.slice(cursor,index));
    parts.push(<a key={index} className="story-inline-link" href={match[2]} target="_blank" rel="noopener noreferrer">{match[1]}</a>);
    cursor=index+match[0].length;
  }
  parts.push(value.slice(cursor));
  return parts;
}

function SealMark({index}:{index:number}) {
  const spokes = Array.from({length:6}, (_, i) => <g key={i} transform={'rotate(' + i*60 + ' 20 20)'}><path d="M20 20V7m0 7 4-4m-4 4-4-4" /></g>);
  return <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    {index===0 ? <><path d="M27 27a12 12 0 0 1-13-16 12.5 12.5 0 1 0 13 16Z"/><path d="m28 7 1.8 4.8 4.8 1.8-4.8 1.8-1.8 4.8-1.8-4.8-4.8-1.8 4.8-1.8Z"/></> :
      index===1 ? <path d="M20 6c1 10 5 13 13 14-8 1-12 5-13 14-1-9-5-13-13-14 8-1 12-4 13-14Z" /> : spokes}
  </svg>;
}

function ParcelLabels({gifts}:{gifts:string[]}) {
  const roman = ['I','II','III'];
  return <div className="story-seals" role="group" aria-label={common.parcelGroupLabel}>
    {giftKeys.map((g,i)=><span key={g} role="img" data-open={gifts.includes(g)} aria-label={formatCopy(gifts.includes(g)?common.parcelOpenedLabel:common.parcelClosedLabel,{roman:roman[i]})}>
      <i><SealMark index={i}/><b aria-hidden="true">{roman[i]}</b></i>
    </span>)}
  </div>;
}

function FolioMark({type}:{type:string}) {
  let detail;
  if(type==='village') detail=<><path d="M3 43 23 14l9 15 13-23 23 37M9 49h52M19 48V33l8-6 7 6v15M17 34l10-9 10 9M24 47v-6h5v6M47 48V37l5-4 5 4v11"/><circle cx="10" cy="12" r="3" /></>;
  else if(type==='foil') detail=<><path d="m9 31 16-21 7 26-16 14zM35 42l11-30 14 15-12 24zM12 37l17-18M37 39l15-17M47 6l1-4m13 13 4-1"/><path d="m16 31 6-7 3 8-6 6z"/></>;
  else if(type==='seal') detail=<><circle cx="34" cy="27" r="18"/><circle cx="34" cy="27" r="14"/><path d="m28 43-5 10 9-5 4 5 4-10M34 16l2 8 8 3-8 2-2 8-2-8-8-2 8-3z"/></>;
  else detail=<><path d="M17 25 8 16c-6-8 4-13 9-5 6-8 14-2 9 5zM47 6l8 10-8 10-8-10zM15 37c-8-10-17 4-5 4-2 7 9 6 8 0 11 2 9-10 2-8 0-5-8-5-7 0zM46 31c-5 6-13 10-9 15 2 3 6 2 9 0l-2 5h6l-2-5c8 5 15-2 9-7z"/></>;
  return <svg viewBox="0 0 72 56" className="folio-mark" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{detail}</svg>;
}

function DeckNotes(){
  const [expanded,setExpanded]=useState<string|null>(null);
  return <div className="story-folios">{deckFolios.map(f=>{
    const open=expanded===f.id;
    const panelId='collector-folio-'+f.id;
    return <section className="story-folio" data-expanded={open} key={f.id}>
      <button type="button" className="story-folio-trigger" aria-expanded={open} aria-controls={panelId} onClick={()=>setExpanded(old=>old===f.id?null:f.id)}>
        <FolioMark type={f.mark}/><span>{f.title}</span><b aria-hidden="true">＋</b>
      </button>
      <div id={panelId} className="story-folio-panel" aria-hidden={!open} inert={!open}><div className="story-folio-clip"><p>{f.body}</p></div></div>
    </section>;
  })}</div>;
}

function RingGuide({close}:{close:()=>void}){
  const node=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=node.current; if(!dialog)return;
    const previouslyFocused=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog.showModal();
    return ()=>{ dialog.close(); previouslyFocused?.focus({preventScroll:true}); };
  },[]);
  const media: {src:string;poster?:string;caption:string}|undefined = ringGuideMedia;
  return <dialog className="story-guide story-notebook" ref={node} aria-labelledby="trick-guide-title" onCancel={e=>{e.preventDefault();close();}}>
    <article><header><span className="scene-kicker">{ringGuide.kicker}</span>
      <h2 id="trick-guide-title" tabIndex={-1} autoFocus>{ringGuide.title}</h2>
      <button type="button" className="story-guide-close" onClick={close} aria-label={ringGuide.closeLabel}>×</button></header>
      <div className="story-notebook-leaf" role="region" aria-label={ringGuide.regionLabel} tabIndex={0}>
        <p className="story-guide-lead">{ringGuide.lead}</p>
        {'description' in ringGuide && typeof ringGuide.description==='string' && ringGuide.description.trim() && <p>{ringGuide.description}</p>}
        {ringGuide.sections.map(({id,title,description},i)=><section key={id}><span aria-hidden="true">0{i+1}</span><div><h3>{title}</h3><p>{description}</p></div></section>)}
        {media && <figure><video controls preload="none" src={media.src} poster={media.poster} aria-label={media.caption}/><figcaption>{media.caption}</figcaption></figure>}
      </div>
      <div className="story-notebook-controls">
        <ActionButton type="button" onClick={close}>{ringGuide.returnAction}</ActionButton>
      </div>
    </article>
  </dialog>;
}

function Letter({onOpen,label}:{onOpen:()=>void;label:string}){
  return <button type="button" className="story-press-art" onClick={onOpen} aria-label={label}>
    <SceneIllustration src={asset(art.letter)} alt=""/></button>;
}
function ActiveScene({scene, progress, next, go, restart, mark, setData, effect, openDice}: SceneContentProps){
  const id=isSceneId(scene.id)?scene.id:'threshold';
  const [guide,setGuide]=useState(false);
  const [dieReady,setDieReady]=useState(false);
  const [departing,setDeparting]=useState(false);
  const departure=useRef<number|undefined>(undefined);
  useEffect(()=>()=>{window.clearTimeout(departure.current);},[]);
  const c=copy[id];
  const flag=(name:string)=>progress.flags.includes(name);
  const inArchive=isArchiveVisit(progress);
  const showGuide=()=>{effect('paper');setGuide(true);};
  const archive=(target:string)=>{setData('archiveReturn',true);go(target);};
  const advance=()=>{
    if(inArchive) return;
    if(departure.current!==undefined)return;
    const sound=confirmSounds[id]; if(sound) effect(sound);
    if((id==='threshold'||id==='guest') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      setDeparting(true);
      departure.current=window.setTimeout(()=>{departure.current=undefined;next();},320);
    }else next();
  };
  const parcel=parcelIds.indexOf(id);
  let visual:ReactNode;
  if(id==='guest')visual=<Letter onOpen={advance} label={text.guest.artLabel}/>;
  else if(id==='pact'||id==='riddle')visual=<ParcelLabels gifts={progress.gifts}/>;
  else if(parcel>=0)visual=<><SceneIllustration src={asset(art.parcels[parcel])} alt={parcelAlt[parcel]}/></>;
  else if(id==='ring'||id==='ring-story')visual=<LevitatingRing floating={id==='ring-story'} initiallyReady={flag('levitated')} onReady={()=>mark('levitated')} effect={effect}/>;
  else if(id==='vitality')visual=<VitalityCounter effect={effect} initialHp={typeof progress.data.hp === 'number' ? progress.data.hp : undefined} onChange={hp=>setData('hp',hp)}/>;
  else if(id==='die')visual=<LuckyDie onReady={()=>{mark('rolled');setDieReady(true);}} effect={effect}/>;
  else if(id==='deck')visual=art.deckPhoto?<SceneIllustration src={asset(art.deckPhoto)} alt={text.deck.artLabel}/>:<WinterDeck/>;
  else if(id==='edition')visual=<EditionSeal serial={cardConfig.deck.number} total={cardConfig.deck.total}/>;
  else if(id==='globe')visual=<SnowGlobe initiallyReady={flag('globe-revealed')} onReady={()=>mark('globe-revealed')} effect={effect}/>;
  else if(id==='keepsakes')visual=<div className="story-keepsake-emblem" aria-hidden="true"><SealMark index={2}/></div>;

  const allowNext= (!scene.requires || flag(scene.requires)) && (id!=='die'||dieReady);
  const unlockedParcel=parcel>=0 && progress.gifts.includes(giftKeys[parcel]);
  const paper=id==='letter'||id==='wishes';
  return <ScenePage sceneId={id} tone={id==='threshold'?'winter':paper?'paper':['globe','keepsakes'].includes(id)?'midnight':'hearth'} art={asset(id==='threshold'?art.exterior:art.interior)} cover={id==='threshold'} visual={visual}>
    <div className={paper? "story-parchment" : "story-reading-plain"}>
    <div className="story-scroll" role="region" aria-label={common.regionLabel} tabIndex={0}>
      <div className={paper?'story-note paper-note':'story-text'} key={paper?'paper':'plain'}>
        <SceneNarrative kicker={id==='globe'&&!allowNext?undefined:c.kicker} title={c.title}>
          {(id!=='globe'||allowNext) && (id==="die"&&dieReady?diceInvitation:c.body).map((f,i)=>typeof f==='string'?<p key={i}>{storyInline(f)}</p>:'quote' in f?<blockquote key={i}>{f.quote}</blockquote>:<p key={i} className="story-em">{f.em}</p>)}
          {id==='wishes'&&<p className="story-signature">{text.wishes.signature}</p>}
        </SceneNarrative>
      </div>
    {id==='deck-story'&&<DeckNotes/>}
    {id==='keepsakes'&&<nav aria-label={text.keepsakes.bookmarks.navLabel} className="story-bookmarks">
      {[[text.keepsakes.bookmarks.ringGuide,showGuide],...(openDice?[[text.keepsakes.bookmarks.dice,openDice]]:[]),[text.keepsakes.bookmarks.deckStory,()=>archive('deck-story')],[text.keepsakes.bookmarks.globe,()=>archive('globe')]].map(([label,action],i)=><button type="button" key={String(label)} onClick={action as ()=>void}><span aria-hidden="true">{['I','II','III','IV'][i]}</span>{String(label)}<i aria-hidden="true">›</i></button>)}</nav>}
    </div>
    </div>
    <div className="scene-actions" data-departing={departing || undefined}>
      {id==='keepsakes'?<ActionButton type="button" onClick={restart}>{c.action}</ActionButton>
      :id==='die'&&allowNext&&openDice?<><ActionButton type="button" onClick={openDice}>{text.die.afterRoll.action}</ActionButton>{!inArchive&&<ActionButton secondary type="button" onClick={advance}>{text.die.afterRoll.continueAction}</ActionButton>}</>
      :allowNext&&!inArchive?<ActionButton type="button" onClick={advance}>{unlockedParcel?common.continueOpenedParcel:c.action}</ActionButton>:null}
      {id==='ring-story'&&<ActionButton type="button" secondary onClick={showGuide}>{ringGuide.openAction}</ActionButton>}
      {id==='deck-story'&&<a className="action-secondary story-deck-more" href={text['deck-story'].moreLink.href} target="_blank" rel="noopener noreferrer"><span>{text['deck-story'].moreLink.label}</span></a>}
    </div>
    {guide&&<RingGuide close={()=>setGuide(false)}/>}
  </ScenePage>;
}

export default function SceneContent(props:SceneContentProps){return <ActiveScene key={props.scene.id} {...props}/>;}
