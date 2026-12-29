import test from 'node:test';
import assert from 'node:assert/strict';
import {cardConfig} from '../src/scenes/config.ts';
import {unpack,transition} from '../src/engine/progress.ts';

test('removed unique scene resumes at the final letter without losing original gift progress',()=>{
 const saved={v:1,cardId:cardConfig.id,progress:{sceneId:'unique',furthestId:'unique',gifts:['ring','vitality','deck'],flags:['letter-open','levitated','rolled','globe-revealed'],data:{hp:17},completed:false,sound:false}};
 const resumed=unpack(cardConfig,JSON.stringify(saved));
 assert.equal(resumed.sceneId,'wishes');assert.equal(resumed.furthestId,'wishes');assert.deepEqual(resumed.gifts,saved.progress.gifts);assert.equal(resumed.data.hp,17);
 assert.equal(transition(cardConfig,resumed,{type:'back',from:'wishes'}).sceneId,'globe');
 const broke=unpack(cardConfig,JSON.stringify({...saved,progress:{...saved.progress,flags:['levitated','rolled']}}));assert.equal(broke.sceneId,'globe');
});
