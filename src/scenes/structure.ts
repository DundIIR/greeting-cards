import type { SceneDef } from '../engine/types';

/** Stable route, sequence, and gates. Independent of editable text for Vite HMR. */
export const winterStructure = {
  id: 'winter-tavern',
  slug: 'winter-tavern',
  scenes: [
    { id: 'threshold' },
    { id: 'guest' },
    { id: 'letter', requires: 'letter-open' },
    { id: 'pact' },
    { id: 'parcel-i', unlockGift: 'ring' },
    { id: 'ring', requires: 'levitated' },
    { id: 'ring-story' },
    { id: 'parcel-ii', unlockGift: 'vitality' },
    { id: 'vitality' },
    { id: 'die', requires: 'rolled' },
    { id: 'parcel-iii', unlockGift: 'deck' },
    { id: 'deck' },
    { id: 'edition' },
    { id: 'deck-story' },
    { id: 'riddle' },
    { id: 'globe', requires: 'globe-revealed' },
    { id: 'unique' },
    { id: 'wishes' },
    { id: 'keepsakes' },
  ],
} as const satisfies { id: string; slug: string; scenes: readonly Omit<SceneDef, 'title'>[] };