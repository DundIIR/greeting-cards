import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaybackLease } from '../src/audio-session.ts';

function fake(initial = 'auto') {
  let type = initial;
  const writes = [];
  return { writes, session: { get type() { return type; }, set type(value) { type = value; writes.push(value); } } };
}
test('native playback category is acquired once and restores the former category on mute or idle', () => {
  const { session, writes } = fake('ambient');
  const lease = createPlaybackLease(() => session);
  assert.deepEqual(writes, []);
  lease.acquire(); lease.acquire();
  assert.equal(session.type, 'playback');
  assert.deepEqual(writes, ['playback']);
  lease.release(); lease.release();
  assert.equal(session.type, 'ambient');
  assert.deepEqual(writes, ['playback','ambient']);
  lease.acquire(); lease.release();
  assert.deepEqual(writes, ['playback','ambient','playback','ambient']);
});
test('a pre-existing playback category is not owned by this app', () => {
  const { session, writes } = fake('playback');
  const lease = createPlaybackLease(() => session);
  lease.acquire(); lease.release();
  assert.equal(session.type,'playback');
  assert.deepEqual(writes, []);
});
test('release does not overwrite a category changed by another owner', () => {
  const { session, writes } = fake('auto');
  const lease = createPlaybackLease(() => session);
  lease.acquire();
  session.type = 'transient';
  lease.release();
  assert.equal(session.type,'transient');
  assert.deepEqual(writes,['playback','transient']);
});
test('unsupported, restricted and ignored Audio Session APIs are harmless', () => {
  for(const lookup of [()=>undefined,()=>{throw Error('not supported')},()=>({get type(){return 'auto'},set type(_) {throw Error('read only')}}),()=>({get type(){return 'auto'},set type(_) {}})]){
    const lease=createPlaybackLease(lookup);
    assert.doesNotThrow(()=>{lease.acquire();lease.release();});
  }
});