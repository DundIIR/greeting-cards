import { cardConfig } from '../scenes/config.ts';
import type { CardConfig } from './types';
import { cardStructures } from './static-registry.ts';

/** Runtime copy attaches to the same immutable routes used for static entries. */
const configs: Record<typeof cardStructures[number]['slug'], CardConfig> = {
  [cardConfig.slug]: cardConfig,
};
export const cards: readonly CardConfig[] = cardStructures.map(card => configs[card.slug]);