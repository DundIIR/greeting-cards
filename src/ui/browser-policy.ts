/** Prevent accidental text selection / browser chrome during an interactive
 * card. This is a UI affordance, not DRM. Do not intercept ordinary taps,
 * scrolling, keyboard navigation or application controls. */
export function installBrowserPolicy(): () => void {
  const root = document.documentElement;
  root.classList.add('card-lock');
  const viewport = window.visualViewport;
  const legacyHeight = !CSS.supports('height', '100dvh');
  const resize = () => {
    if (legacyHeight) root.style.setProperty('--legacy-page-height', (viewport?.height ?? window.innerHeight) + 'px');
  };
  resize();
  if (legacyHeight) {
    window.addEventListener('resize', resize);
    viewport?.addEventListener('resize', resize);
  }
  // Distinguish real keyboard navigation from touch focus. Do not intercept
  // any key or tap; styles simply use the last input modality.
  const onKeyboard = (event: KeyboardEvent): void => {
    if (event.key === 'Tab' || event.key.startsWith('Arrow')) root.classList.add('keyboard-nav');
  };
  const onPointer = (): void => { root.classList.remove('keyboard-nav'); };
  document.addEventListener('keydown', onKeyboard, true);
  document.addEventListener('pointerdown', onPointer, true);
  document.addEventListener('touchstart', onPointer, { capture: true, passive: true });
  const selector = 'input,textarea,[contenteditable=true],[data-selectable=text]';
  const isSelectable = (node: EventTarget | Node | null): boolean => {
    const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
    return Boolean(element?.closest(selector));
  };
  const cancel = (event: Event): void => { if (event.cancelable) event.preventDefault(); };
  const onContextMenu = (event: Event): void => {
    if (!isSelectable(event.target)) cancel(event);
  };
  const onCopy = (event: Event): void => {
    const selection = document.getSelection();
    if (!isSelectable(event.target) &&
        !(isSelectable(selection?.anchorNode ?? null) && isSelectable(selection?.focusNode ?? null))) cancel(event);
  };
  const onDragStart = (event: Event): void => {
    if ((event.target instanceof Element && event.target.closest('img,picture')) || !isSelectable(event.target)) cancel(event);
  };
  // WebKit can ignore maximum-scale for accessibility reasons. Its native
  // gesture events are the targeted fallback; multi-touch cancellation does
  // not affect single-finger scrolling, dragging, taps or long presses.
  const onPinch = (event: TouchEvent): void => {
    if (event.touches.length > 1) cancel(event);
  };
  const capture: AddEventListenerOptions = { capture: true, passive: false };
  document.addEventListener('contextmenu', onContextMenu, capture);
  document.addEventListener('selectstart', onContextMenu, capture);
  document.addEventListener('copy', onCopy, capture);
  document.addEventListener('dragstart', onDragStart, capture);
  document.addEventListener('gesturestart', cancel, capture);
  document.addEventListener('gesturechange', cancel, capture);
  document.addEventListener('gestureend', cancel, capture);
  document.addEventListener('touchstart', onPinch, capture);
  document.addEventListener('touchmove', onPinch, capture);
  return () => {
    root.classList.remove('card-lock', 'keyboard-nav');
    document.removeEventListener('keydown', onKeyboard, true);
    document.removeEventListener('pointerdown', onPointer, true);
    document.removeEventListener('touchstart', onPointer, true);
    root.style.removeProperty('--legacy-page-height');
    if (legacyHeight) {
      window.removeEventListener('resize', resize);
      viewport?.removeEventListener('resize', resize);
    }
    document.removeEventListener('contextmenu', onContextMenu, capture);
    document.removeEventListener('selectstart', onContextMenu, capture);
    document.removeEventListener('copy', onCopy, capture);
    document.removeEventListener('dragstart', onDragStart, capture);
    document.removeEventListener('gesturestart', cancel, capture);
    document.removeEventListener('gesturechange', cancel, capture);
    document.removeEventListener('gestureend', cancel, capture);
    document.removeEventListener('touchstart', onPinch, capture);
    document.removeEventListener('touchmove', onPinch, capture);
  };
}
