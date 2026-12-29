import source from '../../content/winter-tavern.json' with { type: 'json' };
import { cardConfig as card, type SceneId } from './config.ts';

export type Fragment = string | { quote: string } | { em: string };
export type Beat = { kicker?: string; title: string; body: Fragment[]; action: string };

type Substitutions = Readonly<Record<string, string | number>>;
const facts: Substitutions = {
  serial: card.deck.number,
  total: card.deck.total,
  year: card.year,
  sender: card.sender,
  brand: card.deck.brand,
  deckTitle: card.deck.title,
  editionDisplay: card.deck.edition.replace(/ \(Foiled\)$/, ''),
  deckYear: card.deck.year,
  printer: card.deck.printer,
};

/** Text substitution, never HTML. Live values (hp, roman) are supplied where rendered. */
export function formatCopy(template: string, values: Substitutions = {}): string {
  const available = { ...facts, ...values };
  return template.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (original, key: string) =>
    Object.hasOwn(available, key) ? String(available[key]) : original);
}
function resolveTree<T>(value: T): T {
  if (typeof value === 'string') return formatCopy(value) as T;
  if (Array.isArray(value)) return value.map(resolveTree) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, resolveTree(child)])) as T;
  }
  return value;
}
export const templates = source;
export const greeting = resolveTree(source);
export const copy = Object.fromEntries(card.scenes.map(({ id }) => {
  const scene = greeting.scenes[id];
  const beat: Beat = { kicker: 'kicker' in scene ? scene.kicker : undefined, title: scene.title, body: scene.description, action: scene.action };
  return [id, beat];
})) as Record<SceneId, Beat>;

export const diceInvitation = greeting.scenes.die.afterRoll.description;
export const deckFolios = greeting.scenes['deck-story'].folios.map(({ id, title, mark, description }) => ({ id, title, mark, body: description }));
export const ringGuide = greeting.scenes['ring-story'].guide;

// Insert only a licensed, verified guide for the exact prop; omit entirely when absent.
export const ringGuideMedia: {src: string; poster?: string; caption: string} | undefined = undefined;