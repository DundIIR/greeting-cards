/** This lightweight origin adapter knows only the approved return route;
 * neither the dice UI nor its bundle needs card copy or progress logic. */
export function diceOrigin(search: string, base: string, dev = false) {
  const params = new URLSearchParams(search);
  const fromGreeting = params.get("from") === "winter-tavern";
  const preview = dev && params.get("preview") === "1";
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
/** A return affordance belongs only to a fresh, same-origin tavern navigation. */
export function tavernArrival(search: string, base: string, dev: boolean, href: string, referrer: string, navigationType: string) {
  const origin = diceOrigin(search, base, dev);
  if (!origin.returnPath || origin.separate || navigationType !== "navigate") return false;
  try {
    const expected = new URL(origin.returnPath, href);
    const source = new URL(referrer);
    return source.origin === expected.origin && [expected.pathname, expected.pathname + "index.html", expected.pathname.replace(/\/$/, "")].includes(source.pathname);
  } catch { return false; }
}

/** Drop one-shot provenance, keeping development preview isolated on reload. */
export function cleanDiceEntry(href: string, dev: boolean): URL {
  const url = new URL(href);
  url.searchParams.delete("from");
  url.searchParams.delete("separate");
  if (!dev || url.searchParams.get("preview") !== "1") url.searchParams.delete("preview");
  return url;
}
