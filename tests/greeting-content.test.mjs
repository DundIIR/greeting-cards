import test from 'node:test';
import assert from 'node:assert/strict';
import { cardConfig } from '../src/scenes/config.ts';
import { winterStructure } from '../src/scenes/structure.ts';
import { cardStructures } from '../src/engine/static-registry.ts';
import { cards } from '../src/engine/registry.ts';
import { copy, greeting, templates, formatCopy, diceInvitation, ringGuide, deckFolios } from '../src/scenes/copy.ts';

test('all 18 editable scene IDs and screen numbers match the active sequence and route', () => {
  const ids = ['threshold','guest','letter','pact','parcel-i','ring','ring-story','parcel-ii','vitality','die','parcel-iii','deck','edition','deck-story','riddle','globe','wishes','keepsakes'];
  assert.deepEqual(Object.keys(templates.scenes), ids);
  assert.deepEqual(cardConfig.scenes.map(s => s.id), ids);
  assert.deepEqual(Object.values(templates.scenes).map(s => s.screen), ids.map((_,i)=>i+1));
  assert.deepEqual(cardStructures.map(c => c.slug), cards.map(c => c.slug));
  assert.equal(cardConfig.slug, winterStructure.slug);
  assert.deepEqual(cardConfig.scenes.filter(s=>s.requires).map(s=>[s.id,s.requires]), [['ring','levitated'],['die','rolled'],['globe','globe-revealed']]);
  assert.deepEqual(cardConfig.scenes.filter(s=>s.unlockGift).map(s=>[s.id,s.unlockGift]), [['parcel-i','ring'],['parcel-ii','vitality'],['parcel-iii','deck']]);
  for(const id of ids){
    const scene=greeting.scenes[id], beat=copy[id];
    for(const field of ['title','action','navigationTitle']) assert.equal(typeof scene[field],'string',`${id}.${field}`);
    assert.deepEqual(beat.body,scene.description);
    assert.ok(Array.isArray(beat.body));
    for(const fragment of beat.body) {
      if(typeof fragment==='string') continue;
      assert.equal(Object.keys(fragment).length,1);
      assert.ok('quote' in fragment||'em' in fragment);
      assert.equal(typeof Object.values(fragment)[0],'string');
    }
  }
});
test('personal facts resolve from canonical config and no duplicate in editable JSON',()=>{
  assert.equal(cardConfig.deck.number,'65');
  assert.equal(formatCopy('{serial}/{total}'),'65/500');
  assert.equal(formatCopy('{year} · {sender}'),`${cardConfig.year} · ${cardConfig.sender}`);
  assert.match(JSON.stringify(copy.edition.body),/65/);
  assert.match(JSON.stringify(deckFolios),/65 из 500/);
  assert.ok(templates.scenes.edition.description.some(f=>typeof f==='object'&&'em' in f&&f.em.includes('{serial}')));
  assert.equal(greeting.scenes.wishes.signature,cardConfig.sender);
  assert.equal(formatCopy(greeting.scenes.vitality.interaction.output,{hp:7}),'7 / 20 HP');
  assert.equal(formatCopy(greeting.global.story.parcelOpenedLabel,{roman:'II'}),'Свёрток II открыт');
  const unknown=JSON.stringify(greeting).match(/\{[A-Za-z][A-Za-z0-9]*\}/g)??[];
  assert.ok(unknown.every(token=>['{roman}','{hp}'].includes(token)),unknown.join(', '));
});
test('conditional sections keep stable identifiers and renderable text',()=>{
  assert.ok(greeting.scenes.letter.description.length>0);
  assert.equal(cardConfig.scenes.find(s=>s.id==='letter').requires,undefined);
  assert.ok(diceInvitation.length>0);
  const guideIds=ringGuide.sections.map(s=>s.id);
  assert.equal(new Set(guideIds).size,guideIds.length);
  assert.deepEqual(guideIds.filter(id=>['contents','principle','practice','presentation'].includes(id)),['contents','principle','practice','presentation']);
  assert.ok(ringGuide.sections.every(s=>s.id.trim()&&s.title.trim()&&s.description.trim()));
  assert.deepEqual(deckFolios.map(f=>f.id),['suits','foil','village','edition']);
  assert.deepEqual(Object.keys(greeting.scenes.keepsakes.bookmarks),['navLabel','ringGuide','dice','deckStory','globe']);
});