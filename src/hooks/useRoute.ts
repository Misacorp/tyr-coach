import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { hrefOf, routeOf, type Route } from "../routes";
// What the browser keeps with each step of its history.
type Kept = { y: number; time?: number };
const wait = 500;
const heading = () => document.querySelector<HTMLElement>("h1");
/** Use when pages need addresses, and back must return to what was left. */
export function useRoute() {
  const [visit, move] = useState(() => ({
    route: routeOf(location.hash),
    kept: history.state as Kept | null,
    // Counts pages, not changes within one page such as a filter.
    step: 0,
  }));
  const pending = useRef<Partial<Kept>>(undefined),
    timer = useRef(0),
    quiet = useRef(false);
  // Browsers limit how often this may happen, so changes wait for each other.
  const save = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    if (pending.current)
      history.replaceState({ y: 0, ...history.state, ...pending.current }, "");
    pending.current = undefined;
  }, []);
  const keep = useCallback(
    (part: Partial<Kept>) => {
      pending.current = { ...pending.current, ...part };
      timer.current ||= window.setTimeout(save, wait);
    },
    [save],
  );
  useEffect(() => {
    history.scrollRestoration = "manual";
    if (!history.state) history.replaceState({ y: 0 }, "");
    function change() {
      // Whatever still waits belongs to the page that was left.
      window.clearTimeout(timer.current);
      timer.current = 0;
      pending.current = undefined;
      const same = quiet.current;
      quiet.current = false;
      const kept = history.state as Kept | null;
      if (!kept) history.replaceState({ y: same ? window.scrollY : 0 }, "");
      move((old) => ({
        route: routeOf(location.hash),
        kept,
        step: same ? old.step : old.step + 1,
      }));
    }
    const scrolled = () => keep({ y: window.scrollY });
    window.addEventListener("hashchange", change);
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("click", save, true);
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("click", save, true);
      window.removeEventListener("pagehide", save);
    };
  }, [keep, save]);
  const { step, kept } = visit;
  useLayoutEffect(() => {
    window.scrollTo(0, kept?.y ?? 0);
    // Nobody expects the focus to move when the app has only just opened.
    if (step) heading()?.focus({ preventScroll: true });
  }, [step]);
  /** A replaced page leaves no step behind for the back button. */
  function go(route: Route, replace = false) {
    const href = hrefOf(route);
    if (href === (location.hash || "#/")) return;
    if (!replace) return void (location.hash = href);
    quiet.current = true;
    location.replace(href);
  }
  return { ...visit, go, keep };
}
