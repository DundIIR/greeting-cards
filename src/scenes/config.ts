import type { CardConfig } from '../engine/types';
import { winterStructure } from './structure.ts';
import source from '../../content/winter-tavern.json' with { type: 'json' };

export type SceneId = typeof winterStructure.scenes[number]['id'];
export const scenes = winterStructure.scenes.map(scene => ({
  ...scene,
  title: source.scenes[scene.id].navigationTitle,
}));
export const cardConfig = {
  id: winterStructure.id,
  slug: winterStructure.slug,
  title: source.global.appTitle,
  theme: 'christmas-tavern',
  year: 2027, recipientName: null, sender: 'Твой Тайный Санта',
  gifts: ['ring', 'vitality', 'deck'],
  deck: { brand: 'Good Pals', title: 'Рождественские игральные карты', edition: 'Snow Globe Limited Edition', number: '65', total: 500, year: 2025, printer: 'Kingstar Playing Cards' },
  assets: { exterior: 'art/exterior.webp', interior: 'art/interior.webp', letter: 'art/letter.webp', deckPhoto: undefined as string | undefined, parcels: ['art/parcel-1.webp', 'art/parcel-2.webp', 'art/parcel-3.webp'] },
  scenes,
  sceneAliases: { unique: "wishes" },
} satisfies CardConfig & Record<string,unknown>;

export const isSceneId = (id: string): id is SceneId => scenes.some(scene => scene.id === id);
