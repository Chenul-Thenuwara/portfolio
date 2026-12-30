/**
 * How hard the page is pulled to where the wheel wants it. Higher is quicker, lower is softer. This is low enough for the
 * steps of a wheel that turns slowly to melt into one movement.
 */
const PULL = 9;
/** A touchpad sends some steps that look like those of a wheel. This long after its last small step they are still its own, in ms. */
const TOUCHPAD = 400;

/**
 * Gives every step of a mouse wheel a soft start and a soft stop. What is smooth by itself stays as it is:
 * touchpads, fingers, the keyboard and the scrollbar.
 */
export function startWheel() {
  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let rolling = false;
  let at = 0;
  let goal = 0;
  let speed = 0;
  let lastSmall = -Infinity;

  const turn = (event: WheelEvent) => {
    const { deltaX, deltaY, timeStamp, target } = event;
    // One step of a wheel is 120, whatever distance it stands for.
    const steps = ((event as { wheelDeltaY?: number }).wheelDeltaY ?? 1) / 120;
    if (deltaX || !steps || steps % 1) {
      lastSmall = timeStamp;
      return;
    }
    if (timeStamp - lastSmall < TOUCHPAD || !event.cancelable || event.defaultPrevented || calm.matches) return;
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    if (target instanceof Element && target.closest("dialog, [popover]")) return;

    const back = rolling && Math.sign(goal - at) !== Math.sign(deltaY);
    if (!rolling) {
      at = window.scrollY;
      speed = 0;
    }
    const next = Math.min(Math.max((rolling && !back ? goal : at) + deltaY, 0), root.scrollHeight - window.innerHeight);
    if (!rolling && Math.abs(next - at) < 1) return;
    goal = next;
    rolling = true;
    event.preventDefault();
  };
  window.addEventListener("wheel", turn, { passive: false });

  return {
    /** Moves the page on by this many seconds. Says whether the wheel is what moves it. */
    roll(seconds: number): boolean {
      // Somebody else has moved the page, so it is theirs now.
      if (rolling && Math.abs(window.scrollY - at) > 2) rolling = false;
      if (!rolling) return false;
      // A spring without any bounce.
      const off = at - goal;
      const push = speed + PULL * off;
      const rest = Math.exp(-PULL * seconds);
      at = goal + (off + push * seconds) * rest;
      speed = (speed - PULL * push * seconds) * rest;
      if (Math.abs(at - goal) < 0.3 && Math.abs(speed) < 6) {
        at = goal;
        rolling = false;
      }
      window.scrollTo({ top: at, behavior: "instant" });
      return true;
    },
    stop: () => window.removeEventListener("wheel", turn),
  };
}
