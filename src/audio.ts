/** Original holiday waltz "The Lantern Waltz", with quiet scene foley.
 * All voices are made here. No downloads, samples, timers at import, or audio on first load. */
import { createPlaybackLease } from './audio-session'
const playback = createPlaybackLease()

type Zone = 'outside' | 'tavern' | 'globe'
type LegacyWindow = Window & { webkitAudioContext?: typeof AudioContext }
type Voice = AudioScheduledSourceNode
type Bus = AudioNode

let context: AudioContext | undefined
let mix: Mix | undefined
let enabled = false
let scene = 'threshold'
let volume = 0.68
let watching = false
let suspendedForPage = false
let pendingAudio: ReturnType<typeof setTimeout> | undefined
const zone = (): Zone => scene === 'threshold' ? 'outside'
  : ['globe', 'unique', 'wishes', 'keepsakes'].includes(scene) ? 'globe' : 'tavern'
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)
// A lilting 3/4 in B-flat: each melody entry is an eighth-note position.
// Zero leaves room in the phrase. The bass and two close piano voices answer the tune.
const beat = 60 / 114
type Bar = readonly [bass:number, chord:readonly [number,number], melody:readonly number[]]
const score: readonly Bar[] = [
  [46,[62,67],[74,0,72,77,74,0]], [43,[62,65],[70,0,0,69,67,0]],
  [48,[63,70],[0,72,75,0,79,77]], [41,[63,69],[72,0,0,0,69,0]],
  [46,[62,69],[77,0,74,0,72,70]], [39,[62,67],[79,0,77,75,0,0]],
  [48,[63,67],[72,75,0,0,67,70]], [41,[63,69],[69,0,0,0,0,72]],
  [39,[62,67],[75,0,79,0,74,0]], [38,[60,66],[78,0,0,76,72,0]],
  [43,[62,65],[0,70,74,77,0,74]], [48,[63,70],[79,0,75,0,72,0]],
  [50,[62,65],[74,0,72,77,0,81]], [39,[62,67],[79,0,75,0,0,74]],
  [41,[63,69],[72,0,69,0,65,69]], [46,[62,67],[70,0,0,0,0,0]],
]

class Mix {
  readonly c: AudioContext
  private master: GainNode
  private air: GainNode
  private hearth: GainNode
  private music: GainNode
  private effects: GainNode
  private live = new Set<Voice>()
  private graph: AudioNode[] = []
  private noise: AudioBuffer
  private pluck: PeriodicWave
  private timer: ReturnType<typeof setInterval>
  private roomsStarted = false
  private noteAt = 0
  private emberAt = 0
  private step = 0
  private place: Zone | null = null
  private lastFx = new Map<string, number>()

  constructor(c: AudioContext) {
    this.c = c
    const keep = <T extends AudioNode>(n: T) => { this.graph.push(n); return n }
    this.master = keep(c.createGain())
    this.master.gain.setValueAtTime(0, c.currentTime)
    const limiter = keep(c.createDynamicsCompressor())
    limiter.threshold.value = -15
    limiter.ratio.value = 4
    this.master.connect(limiter).connect(c.destination)
    this.air = keep(c.createGain()); this.hearth = keep(c.createGain())
    this.music = keep(c.createGain()); this.effects = keep(c.createGain())
    for (const bus of [this.air,this.hearth,this.music,this.effects]) bus.connect(this.master)
    this.air.gain.value = this.hearth.gain.value = this.music.gain.value = 0
    // Early reflections: two quiet taps, no large reverb file or heavy convolution.
    for (const [seconds,level] of [[0.106,0.12],[0.197,0.06]]) {
      const d = keep(c.createDelay(0.3)); d.delayTime.value = seconds!
      const tail = keep(c.createGain()); tail.gain.value = level!
      const damp = keep(c.createBiquadFilter()); damp.frequency.value = 1700
      this.music.connect(d); this.effects.connect(d)
      d.connect(damp).connect(tail).connect(this.master)
    }
    const rate = 22050
    this.noise = c.createBuffer(1,rate*3,rate)
    const noise = this.noise.getChannelData(0)
    for (let i=0;i<noise.length;i++) noise[i]=Math.random()*2-1
    const harmonics = [0,1,.43,.28,.13,.11,.08,.019,.04]
    this.pluck = c.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics))
    this.noteAt = c.currentTime + .012
    this.setLevel(); this.locate();this.tick()
    this.timer = setInterval(()=>this.tick(),200)
  }
  private hold(src:Voice, nodes:AudioNode[]=[]) {
    this.live.add(src)
    src.onended=()=>{this.live.delete(src);src.disconnect();for(const n of nodes)n.disconnect()}
  }
  private smooth(p:AudioParam,v:number,s:number) {
    const t=this.c.currentTime
    p.cancelScheduledValues(t); p.setTargetAtTime(v,t,s)
  }
  // The original room textures begin only on entry into the story, never on a fresh cover.
  private startRooms() {
    if(this.roomsStarted)return
    this.roomsStarted=true
    const c=this.c, keep=<T extends AudioNode>(n:T)=>{this.graph.push(n);return n}
    const texture = (bus: Bus, cutoff:number, swing:number, period:number, type:BiquadFilterType) => {
      const src = c.createBufferSource(); src.buffer=this.noise; src.loop=true
      const filter=keep(c.createBiquadFilter()); filter.type=type; filter.frequency.value=cutoff; filter.Q.value=0.46
      const tide=c.createOscillator(); tide.frequency.value=1/period
      const shift=keep(c.createGain()); shift.gain.value=swing; tide.connect(shift).connect(filter.frequency)
      src.connect(filter).connect(bus); this.hold(src); this.hold(tide); src.start(0,Math.random()); tide.start()
    }
    texture(this.air,470,235,8.7,'bandpass')
    texture(this.hearth,260,54,10.8,'lowpass')
  }
  setLevel(){this.smooth(this.master.gain,volume * 0.73,.035)}
  locate() {
    const z=zone(); if(z===this.place)return
    const fresh=this.place===null
    this.place=z
    // Scene changes adjust only the mix, never the musical playhead.
    this.smooth(this.music.gain,z==='outside'?.83:.61,fresh?.025:.16)
    this.smooth(this.air.gain,z==='outside'?0:z==='globe'?.018:.008,z==='outside'?.055:.52)
    this.smooth(this.hearth.gain,z==='tavern'?.065:z==='globe'?.035:0,z==='outside'?.055:.5)
    if(z!=='outside')this.startRooms()
  }
  // Piano/celesta accents bloom quickly but hold the body of the note before release.
  private key(t:number, n:number, duration:number, peak:number, voice:'bass'|'piano'|'bell') {
    const c=this.c, o=c.createOscillator(), a=c.createGain(), f=c.createBiquadFilter()
    if(voice==='piano')o.setPeriodicWave(this.pluck);else o.type=voice==='bass'?'triangle':'sine'
    const hz=midi(n), bright=voice==='piano'?2200:voice==='bass'?530:4400
    o.frequency.value=hz; f.type='lowpass'; f.Q.value=.52
    f.frequency.setValueAtTime(bright,t); f.frequency.exponentialRampToValueAtTime(Math.max(hz,bright*.48),t+duration)
    a.gain.setValueAtTime(.00001,t); a.gain.linearRampToValueAtTime(peak,t+.011)
    a.gain.exponentialRampToValueAtTime(peak*.42,t+duration*.45)
    a.gain.exponentialRampToValueAtTime(.00001,t+duration)
    o.connect(f).connect(a).connect(this.music); this.hold(o,[a,f]);o.start(t);o.stop(t+duration+.01)
  }
  private tone(bus:Bus,t:number,hz:number,seconds:number,peak:number,
               timbre:'lute'|'glass'|'wood'|'string',bend=0) {
    const c=this.c, osc=c.createOscillator(), amp=c.createGain(), filter=c.createBiquadFilter()
    if(timbre==='lute') osc.setPeriodicWave(this.pluck)
    else osc.type=timbre==='wood'||timbre==='string'?'triangle':'sine'
    const attack=timbre==='string'?Math.min(.48,seconds*.28):timbre==='glass'?.009:.005
    osc.frequency.setValueAtTime(hz,t)
    if(bend)osc.frequency.exponentialRampToValueAtTime(Math.max(28,hz*bend),t+seconds*.74)
    filter.type='lowpass';filter.Q.value=.56
    filter.frequency.setValueAtTime(timbre==='lute'?Math.min(4200,hz*10):timbre==='string'?920:4400,t)
    if(timbre==='lute')filter.frequency.exponentialRampToValueAtTime(Math.max(470,hz*2),t+seconds*.74)
    amp.gain.setValueAtTime(.00001,t); amp.gain.exponentialRampToValueAtTime(Math.max(.00002,peak),t+attack)
    amp.gain.exponentialRampToValueAtTime(.00001,t+seconds)
    osc.connect(filter).connect(amp).connect(bus); this.hold(osc,[filter,amp]); osc.start(t); osc.stop(t+seconds+.02)
  }
  private puff(bus:Bus,t:number,dur:number,center:number,gain:number) {
    const c=this.c, src=c.createBufferSource(), eq=c.createBiquadFilter(), amp=c.createGain()
    src.buffer=this.noise; eq.type='bandpass'; eq.Q.value=.7; eq.frequency.value=center
    amp.gain.setValueAtTime(.00001,t);amp.gain.exponentialRampToValueAtTime(gain,t+Math.min(.007,dur*.08));amp.gain.exponentialRampToValueAtTime(.00001,t+dur)
    src.connect(eq).connect(amp).connect(bus);this.hold(src,[eq,amp]);src.start(t,Math.random()*1.7);src.stop(t+dur+.015)
  }
  private sparkle(t:number,hz:number,level:number) {
    this.tone(this.effects,t,hz,1.15,level,'glass')
    this.tone(this.effects,t+.007,hz*2.39,.53,level*.27,'glass')
  }
  tick() {
    if(this.c.state!=='running'||document.hidden)return
    const now=this.c.currentTime
    if(this.place==='tavern'&&this.emberAt<now+.35){
      const t=now+.06+Math.random()*.22
      this.puff(this.hearth,t,.033+Math.random()*.055,1000+Math.random()*1350,.032+Math.random()*.035)
      this.emberAt=t+1.6+Math.random()*4.2
    }
    if(this.noteAt<now)this.noteAt=now+.012 // never catch up missed notes in a burst
    while(this.noteAt<now+.4){
      const slot=this.step%6, bar=score[Math.floor(this.step/6)%score.length]!
      const [bass,chord,tune]=bar, t=this.noteAt+(slot%2?.014:0)
      if(slot===0)this.key(t,bass,.68,.12,'bass')
      if(slot===2||slot===4) {
        this.key(t,chord[0],.48,slot===2?.052:.043,'piano')
        this.key(t+.012,chord[1],.43,slot===2?.045:.038,'piano')
      }
      const n=tune[slot]!
      if(n){
        const duration=slot===5||tune[slot+1]?beat*.71:beat*1.35
        this.key(t,n,duration,.168,'bell')
        this.key(t+.005,n,duration*.75,.070,'piano')
        // Quiet pitched chimes on strong notes; never a shaker or a wash of noise.
        if(slot===0)this.key(t+.008,n+12,.28,.028,'bell')
      }
      this.step++;this.noteAt+=beat*.5
    }
  }
  effect(id:string) {
    const t=this.c.currentTime+.012
    if(this.c.state!=='running'||(this.lastFx.get(id)??-1)>t-.07)return
    this.lastFx.set(id,t)
    const fx=this.effects
    switch(id){
      case 'door': this.sparkle(t,713,.102);this.sparkle(t+.14,945,.058);break
      case 'paper': for(const [i,d] of [0,.068,.17].entries())this.puff(fx,t+d,.1+i*.014,1180+i*680,.16-i*.027);break
      case 'seal': this.puff(fx,t,.055,1450,.22);this.tone(fx,t+.013,269,.13,.076,'wood',.66);this.puff(fx,t+.075,.16,2200,.11);break
      case 'magic': this.sparkle(t,791,.059);this.sparkle(t+.09,1183,.042);break
      case 'heal': this.tone(fx,t,368,.28,.046,'glass',1.33);this.sparkle(t+.11,739,.046);break
      case 'hit': this.tone(fx,t,160,.17,.14,'wood',.38);this.puff(fx,t,.055,710,.18);break
      case 'dice': for(const [i,d] of [0,.12,.205,.27,.325,.372].entries()){
        this.tone(fx,t+d,223+(i*53)%83,.084,.15/(1+i*.34),'wood',.52)
        this.puff(fx,t+d,.034,1190+i*71,.17/(1+i*.32))
      };break
      case 'deck': this.puff(fx,t,.14,910,.17);this.puff(fx,t+.1,.12,1540,.11);this.sparkle(t+.21,712,.047);break
      case 'finale': for(const [i,h] of [592,827,1112].entries())this.sparkle(t+i*.21,h,.054-i*.009);break
      default: this.tone(fx,t,337,.066,.047,'wood',.82)
    }
  }
  destroy(){
    clearInterval(this.timer); this.master.disconnect();this.master.gain.cancelScheduledValues(this.c.currentTime)
    for(const src of this.live){try{src.stop();src.disconnect()}catch{/* source already ended */}}
    this.live.clear(); for(const n of this.graph)n.disconnect(); this.graph=[]
  }
}

function silence() {
  clearTimeout(pendingAudio);pendingAudio=undefined
  const active=mix;mix=undefined
  try{active?.destroy()}catch{/* interrupted or closed context */}
  try{if(context && context.state!=='closed')void context.suspend().catch(()=>{})}catch{/* browser lifecycle */}
  playback.release()
}
function attempt() {
  if(!enabled || suspendedForPage || typeof window==='undefined' || document.hidden)return
  const Ctor=window.AudioContext||(window as LegacyWindow).webkitAudioContext
  if(!Ctor)return
  try {
    // Set the native category before Web Audio opens/resumes on iOS.
    // attempt() is armed by a trusted interaction, never initial page load.
    playback.acquire()
    const c=context ?? (context=new Ctor())
    const resume=c.state==='running'?Promise.resolve():c.resume()
    if(!mix)mix=new Mix(c)
    const active=mix
    clearTimeout(pendingAudio);pendingAudio=undefined
    if(c.state!=='running')pendingAudio=setTimeout(()=>{
      if(active===mix && c.state!=='running')playback.release()
    },1500)
    void resume.then(()=>{
      if(active!==mix)return
      clearTimeout(pendingAudio);pendingAudio=undefined
      if(c.state==='running'&&enabled&&!document.hidden&&!suspendedForPage){playback.acquire();active.tick()}
      else playback.release()
    }).catch(()=>{
      if(active===mix&&c.state!=='running'){clearTimeout(pendingAudio);pendingAudio=undefined;playback.release()}
    }) // retry interrupted iOS contexts on a real gesture
  } catch { silence() }
}
function retry(event:Event) {
  if(event.isTrusted && enabled && (!mix||context?.state!=='running') && !(event.target instanceof Element && event.target.closest('.shell-tool--sound'))) attempt()
}
function visible(){if(document.hidden)silence();else attempt()}
function leave(){suspendedForPage=true;silence()}
function enter(){suspendedForPage=false;visible()}
function watch(on:boolean) {
  if(watching===on || typeof document==='undefined')return
  watching=on
  if(on){document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',leave);window.addEventListener('pageshow',enter);document.addEventListener('pointerup',retry);document.addEventListener('touchend',retry);document.addEventListener('click',retry);document.addEventListener('keydown',retry)}
  else{document.removeEventListener('visibilitychange',visible);window.removeEventListener('pagehide',leave);window.removeEventListener('pageshow',enter);document.removeEventListener('pointerup',retry);document.removeEventListener('touchend',retry);document.removeEventListener('click',retry);document.removeEventListener('keydown',retry)}
}
/** Call synchronously from an explicit sound gesture; a persisted preference is NOT an autoplay permission. */
export function setAudioEnabled(on:boolean, gesture?:Event): boolean {
  if(typeof window==='undefined')return false
  // The actual browser still decides whether resume is allowed. Some WebKit
  // contexts report userActivation differently during a genuine touch/click.
  const event=gesture ?? window.event
  const trusted=event?.isTrusted && /^(?:click|pointerup|touchend|keydown)$/.test(event.type)
  if(on && !enabled && !trusted && navigator.userActivation && !navigator.userActivation.isActive)return false
  enabled=on
  watch(on)
  if(on)attempt()
  else{silence();suspendedForPage=false}
  return enabled
}
export function setAudioVolume(n:number) {
  if(Number.isFinite(n))volume=Math.max(0,Math.min(1,n))
  mix?.setLevel()
}
export function setAudioScene(id:string){scene=id;mix?.locate()}
export function playEffect(id:string){if(enabled&&!suspendedForPage&&!document.hidden)mix?.effect(id)}
function dispose(){setAudioEnabled(false);const c=context;context=undefined;if(c&&c.state!=='closed')void c.close().catch(()=>{})}
if(import.meta.hot)import.meta.hot.dispose(dispose)
