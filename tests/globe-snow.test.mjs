import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnow,shakeSnow,advanceSnow,liftExtraSnow,advanceBonus,createBonus,addBonus,MAX_SNOW_SHAKES,snowOpacity,SNOW_RADIUS,SNOW_COUNT,BONUS_SNOW_COUNT} from '../src/interactions/globe-snow.ts';
function rng(seed=42){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32}}
test('snow is dense, stays inside glass and each shake changes velocities without moving existing flakes',()=>{
 const r=rng(),particles=createSnow(SNOW_COUNT,r);
 assert.ok(particles.length>=80);
 const positions=()=>particles.map(p=>[p.x,p.y]);
 const initial=positions();shakeSnow(particles,r);assert.deepEqual(positions(),initial);
 const velocities=particles.map(p=>[p.vx,p.vy]);shakeSnow(particles,r);assert.deepEqual(positions(),initial);assert.notDeepEqual(particles.map(p=>[p.vx,p.vy]),velocities);
 let energy=1;
 for(let i=0;i<240;i++){energy=advanceSnow(particles,1/60,i/60,energy,r);assert.ok(particles.every(p=>Math.hypot(p.x,p.y)<=SNOW_RADIUS+.00001));}
 assert.ok(energy<.01);assert.ok(particles.filter(p=>p.vy>0).length>particles.length*.85);
 assert.ok(particles.every(p=>snowOpacity(p,energy)>=0&&snowOpacity(p,energy)<=1));
});
test('each shake adds a layer, capped at five; after settling a new shake starts with one',()=>{
 const particles=createSnow(BONUS_SNOW_COUNT,rng());liftExtraSnow(particles,rng(77));
 assert.ok(particles.every(p=>p.y>0&&Math.hypot(p.x,p.y)<=SNOW_RADIUS));
 let bonus=createBonus();
 for(let shake=1;shake<=MAX_SNOW_SHAKES+2;shake++){
  bonus=addBonus(bonus);
  assert.equal(bonus.count,Math.min(shake,MAX_SNOW_SHAKES));
  for(let i=0;i<15;i++)bonus=advanceBonus(bonus,1/60);
  assert.equal(bonus.visibility.filter(value=>value>.4).length,bonus.count);
 }
 for(let i=0;i<360;i++)bonus=advanceBonus(bonus,1/60);
 assert.deepEqual(bonus,createBonus());
 bonus=addBonus(bonus);
 assert.equal(bonus.count,1);
 for(let i=0;i<15;i++)bonus=advanceBonus(bonus,1/60);
 assert.ok(bonus.visibility[0]>.4);
 assert.ok(bonus.visibility.slice(1).every(value=>value===0));
});
