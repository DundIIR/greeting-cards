import test from "node:test";
import assert from "node:assert/strict";
import { cardConfig } from "../src/scenes/config.ts";
import { fresh, transition, storageKey, unpack } from "../src/engine/progress.ts";
import { createSession } from "../src/engine/session.ts";
import { prepareDiceDeparture } from "../src/engine/dice-departure.ts";
import { diceOrigin, tavernArrival, cleanDiceEntry } from "../src/dice/origin.ts";
const card=cardConfig;
const next=(p)=>transition(card,p,{type:"next",from:p.sceneId});
function reach(id) {
  let p=fresh(card,false);
  while (p.sceneId!==id) {
    const scene=card.scenes.find(s=>s.id===p.sceneId);
    if(scene.requires) p=transition(card,p,{type:"mark",id:scene.requires});
    p=next(p);
  }
  return p;
}
test("dice can only be collected after the forced die or from completed keepsakes, never from an unrolled or unrelated scene",()=>{
  const p=reach("die");
  assert.equal(prepareDiceDeparture(card,p,"die"),null);
  const rolled=transition(card,p,{type:"mark",id:"rolled"});
  const after=prepareDiceDeparture(card,rolled,"die");
  assert.equal(after.sceneId,"parcel-iii");
  assert.equal(after.furthestId,"parcel-iii");
  assert.deepEqual(after.gifts,["ring","vitality"]);
  assert.ok(after.flags.includes("rolled"));
  assert.equal(after.sound,false);
  assert.equal(prepareDiceDeparture(card,after,"die"),null);
  assert.equal(prepareDiceDeparture(card,reach("pact"),"pact"),null);
  assert.equal(prepareDiceDeparture(card,after,"keepsakes"),null);
  assert.ok(!after.gifts.includes("deck"));
  assert.deepEqual(next(after).gifts,["ring","vitality","deck"]); // parcel III actual confirmation
});
test("successful cross-document checkpoint persists next scene for a fresh scan without a third physical gift",()=>{
  const mem=new Map(),api=()=>({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)});
  const a=createSession(card,api,false,()=>transition(card,reach("die"),{type:"mark",id:"rolled"}));
  assert.equal(a.checkpoint(p=>prepareDiceDeparture(card,p,"die")),"saved");
  const b=createSession(card,api);
  assert.equal(b.snapshot().sceneId,"parcel-iii");
  assert.deepEqual(b.snapshot().gifts,["ring","vitality"]);
  assert.equal(a.checkpoint(p=>prepareDiceDeparture(card,p,"die")),"stale");
  assert.equal(unpack(card,mem.get(storageKey(card))).sceneId,"parcel-iii");
});
test("storage-denied checkpoint must leave the existing card and two opened gifts intact",()=>{
  const denied=()=>({getItem:()=>null,setItem:()=>{throw Error("quota")}});
  const p=transition(card,reach("die"),{type:"mark",id:"rolled"});
  const a=createSession(card,denied,false,()=>p);
  assert.equal(a.checkpoint(s=>prepareDiceDeparture(card,s,"die")),"unavailable");
  assert.equal(a.snapshot(),p);
});
test("final menu and archive die return to keepsakes; replay retains previous physical gifts",()=>{
  const end=reach("keepsakes");
  assert.equal(end.completed,true);
  assert.equal(prepareDiceDeparture(card,end,"keepsakes"),end);
  const archive={...transition(card,end,{type:"go",id:"die"}),data:{archiveReturn:true}};
  const resumed=prepareDiceDeparture(card,archive,"die");
  assert.equal(resumed.sceneId,"keepsakes");
  assert.equal(resumed.data.archiveReturn,false);
  assert.deepEqual(resumed.gifts,["ring","vitality","deck"]);
  const replay={...archive,data:{replaying:true,archiveReturn:false}};
  assert.equal(prepareDiceDeparture(card,replay,"die").sceneId,"parcel-iii");
});
test("direct dice opens independently; origin links are allowlisted, base-safe and preview-only in development",()=>{
  assert.equal(diceOrigin("","/sub/").fromGreeting,false);
  assert.deepEqual(diceOrigin("?from=https://elsewhere.test/","/"),{fromGreeting:false,preview:false,separate:false,returnPath:undefined});
  assert.equal(diceOrigin("?from=winter-tavern","/sub/").returnPath,"/sub/cards/winter-tavern/?resume=dice");
  assert.equal(diceOrigin("?from=winter-tavern&preview=1","/",false).returnPath,"/cards/winter-tavern/?resume=dice");
  assert.equal(diceOrigin("?from=winter-tavern&preview=1","/",true).returnPath,"/cards/winter-tavern/?resume=dice&debug=1");
  assert.equal(diceOrigin("?from=winter-tavern&separate=1","/").separate,true);
  assert.equal(diceOrigin("?from=winter-tavern&preview=1","/",true).preview,true);
  assert.equal(diceOrigin("?from=winter-tavern&preview=1","/",false).preview,false);
  assert.equal(diceOrigin("?preview=1","/",true).preview,true);
});
import { canReturnToBookmarks, returnToBookmarks, storyBack, storyView, openBookmark, visibleScene } from "../src/scenes/bookmarks.ts";
import { createDiceStore, DICE_STORAGE_KEY } from "../src/dice/storage.ts";
import { roll, single } from "../src/dice/model.ts";
test("bookmarks unlock permanently, but neither a reset nor visiting archives bypasses story gates",()=>{
  const die=reach("die");
  assert.equal(canReturnToBookmarks(card,die),false);
  assert.equal(returnToBookmarks(card,die,"die"),die);
  const finished=reach("keepsakes");
  assert.equal(canReturnToBookmarks(card,finished),true);
  const reset=transition(card,finished,{type:"reset"});
  assert.deepEqual(reset,{...fresh(card),bookmarksUnlocked:true});
  assert.equal(canReturnToBookmarks(card,reset),true);
  assert.equal(returnToBookmarks(card,reset,"die"),reset);
  const archive=returnToBookmarks(card,reset,"threshold");
  assert.equal(visibleScene(archive),"keepsakes");
  assert.equal(archive.sceneId,"threshold");
  assert.equal(prepareDiceDeparture(card,archive,"keepsakes"),archive);
  assert.deepEqual(archive.gifts,[]);
  for(const id of ["deck-story","globe"]){
    const opened=openBookmark(card,archive,id);
    assert.equal(storyView(opened).sceneId,id);
    if(id==="globe")assert.ok(storyView(opened).flags.includes("globe-revealed"));
    assert.deepEqual(opened.flags,[]);
    const returned=storyBack(card,opened,id);
    assert.deepEqual(returned,archive);
    assert.deepEqual(storyBack(card,returned,"keepsakes"),reset);
  }
  const reloaded=unpack(card,JSON.stringify({v:1,cardId:card.id,progress:archive}));
  assert.deepEqual(reloaded,archive);
  assert.deepEqual(transition(card,reloaded,{type:"reset"}),reset);
});
test("development preview dice claim, rolls, mute and clearing never affect actual gift or history",()=>{
  const mem=new Map(),api=()=>({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)});
  const normal=createDiceStore(api),preview=createDiceStore(api,true);
  preview.claimDice();preview.recordRoll(roll(single("d4")));preview.updateDiceSettings({sound:false});
  assert.equal(mem.has(DICE_STORAGE_KEY),false);
  assert.equal(mem.has(DICE_STORAGE_KEY+":preview"),true);
  assert.equal(normal.getDiceState().claimed,false);
  assert.equal(normal.getDiceState().history.length,0);
  assert.equal(normal.getDiceState().settings.sound,true);
  normal.claimDice();normal.recordRoll(roll(single("d6")));preview.clearDiceHistory();
  assert.equal(normal.getDiceState().history.length,1);
  assert.equal(preview.getDiceState().history.length,0);
  assert.equal(createDiceStore(api,true).getDiceState().settings.sound,false);
});
test("temporary return needs a fresh same-origin tavern navigation, and entry URL is sanitized",()=>{
  const base="/sub/", page="https://example.test/sub/dice/?from=winter-tavern", ref="https://example.test/sub/cards/winter-tavern/";
  assert.equal(tavernArrival("?from=winter-tavern",base,false,page,ref,"navigate"),true);
  assert.equal(tavernArrival("?from=winter-tavern",base,false,page,ref,"reload"),false);
  assert.equal(tavernArrival("?from=winter-tavern",base,false,page,"","navigate"),false);
  assert.equal(tavernArrival("?from=winter-tavern",base,false,page,"https://other.test/sub/cards/winter-tavern/","navigate"),false);
  assert.equal(tavernArrival("?from=winter-tavern&separate=1",base,false,page,ref,"navigate"),false);
  assert.equal(cleanDiceEntry(page,false).href,"https://example.test/sub/dice/");
  assert.equal(cleanDiceEntry(page+"&preview=1",true).href,"https://example.test/sub/dice/?preview=1");
  assert.equal(cleanDiceEntry(page+"&preview=1",false).href,"https://example.test/sub/dice/");
});

test("back returns to bookmarks only when opened from archive; regular story goes back normally",()=>{
  for(const [id,previous] of [["deck-story","edition"],["globe","riddle"],["die","vitality"]]){
    const normal=reach(id);
    assert.equal(storyBack(card,normal,id).sceneId,previous);
    if(id==="die")continue;
    const finished=reach("keepsakes");
    const archive=openBookmark(card,finished,id);
    assert.equal(visibleScene(storyBack(card,archive,id)),"keepsakes");
    assert.equal(storyBack(card,archive,"wishes"),archive);
    assert.deepEqual(archive.gifts,finished.gifts);
  }
});
