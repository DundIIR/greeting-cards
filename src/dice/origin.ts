/** This lightweight origin adapter knows only the approved return route;
 * neither the dice UI nor its bundle needs card copy or progress logic. */
export function diceOrigin(search: string, base: string, dev = false) {
  const params = new URLSearchParams(search);
  const fromGreeting = params.get("from") === "winter-tavern";
  const preview = fromGreeting && dev && params.get("preview") === "1";
  const separate = fromGreeting && params.get("separate") === "1";
  return {
    fromGreeting,
    preview,
    separate,
    returnPath: fromGreeting ? `${base}cards/winter-tavern/?resume=dice${preview ? "&debug=1" : ""}` : undefined,
  };
}
/** A debug round-trip shares the card's preview namespace, never the gift. */
export function isDicePreview(): boolean {
  return typeof location !== "undefined" && import.meta.env?.DEV === true && diceOrigin(location.search, "/", true).preview;
}