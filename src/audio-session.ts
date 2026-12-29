/** Declaratively classify actual playback on browsers that implement the Audio
 * Session API (notably iOS Safari). No audio element, permission or device
 * setting is involved; unsupported APIs are simply ignored. */
export interface AudioSessionLike { type: string }
const nativeSession = (): AudioSessionLike | undefined => {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;
};

/** A short-lived or persistent claim, owned only while this app is playing.
 * Restore the prior category, unless someone else deliberately changed it. */
export function createPlaybackLease(readSession: () => AudioSessionLike | undefined = nativeSession) {
  let held: { session: AudioSessionLike; previous: string } | undefined;
  return {
    acquire(): void {
      try {
        const session = readSession();
        if (!session) return;
        if (held?.session === session && session.type === 'playback') return;
        // Another owner changed the session; do not restore an obsolete value.
        held = undefined;
        const previous = session.type;
        if (typeof previous !== 'string' || previous === 'playback') return;
        session.type = 'playback';
        if (session.type === 'playback') held = { session, previous };
      } catch { /* Older/restricted Safari may not expose a writable session. */ }
    },
    release(): void {
      const owned = held;
      held = undefined;
      if (!owned) return;
      try {
        if (owned.session.type === 'playback') owned.session.type = owned.previous;
      } catch { /* A closed or replaced browser session is harmless. */ }
    },
  };
}