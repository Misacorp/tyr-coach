import { useEffect, useRef } from "react";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Milliseconds. They gather, spread out, and turn over one after another.
const gather = 300,
  spread = 450,
  next = 140,
  turn = 480;
type Pose = { x?: number; y?: number; z?: number; flip: number; lean?: number };
const pose = ({ x = 0, y = 0, z = 0, flip, lean = 0 }: Pose) =>
  `perspective(900px) translate3d(${x}px, ${y}px, ${z}px) rotateZ(${lean}deg) rotateY(${flip}deg)`;

function deal(list: HTMLElement, cards: HTMLElement[]) {
  const middle = list.clientWidth / 2;
  const [first] = cards.map((card) => card.parentElement!);
  return cards.flatMap((card, i) => {
    const seat = card.parentElement!;
    // From its own place to the pile in the middle of the first row.
    const x =
      middle - (seat.offsetLeft - list.offsetLeft) - seat.offsetWidth / 2;
    const y = first.offsetTop - seat.offsetTop;
    const lean = 7 * (i - (cards.length - 1) / 2);
    const turns = gather + spread + i * next;
    const duration = turns + turn;
    const down = { flip: -180, z: i };
    return [
      // On the seat, because a card that is not solid shows both its sides.
      seat.animate([{ opacity: 0 }, { opacity: 1 }], next),
      card.animate(
        [
          { transform: pose({ ...down, x, y: y - 10 }) },
          {
            transform: pose({ ...down, x, y, lean }),
            offset: gather / duration,
            easing: "ease-in-out",
          },
          {
            transform: pose(down),
            offset: (gather + spread) / duration,
          },
          {
            transform: pose(down),
            offset: turns / duration,
            easing: "cubic-bezier(.3, 1.3, .5, 1)",
          },
          { transform: pose({ flip: 0 }) },
        ],
        duration,
      ),
    ];
  });
}

/** Use when a list of cards should lean toward the pointer, and can be dealt face down and turn over once. */
export function useDeck<T extends HTMLElement>(dealt: boolean) {
  const deck = useRef<T>(null);
  useEffect(() => {
    const list = deck.current;
    if (!list || still()) return;
    const cards = [...list.querySelectorAll<HTMLElement>("[data-card]")];
    if (!cards.length) return;
    const moves = dealt ? deal(list, cards) : [];
    let held: HTMLElement | undefined;
    function lean(e: PointerEvent) {
      const card = cards.find((x) =>
        x.parentElement!.contains(e.target as Node),
      );
      if (held && held !== card) held.style.transform = "";
      held = card;
      if (!card || e.pointerType === "touch") return;
      const box = card.parentElement!.getBoundingClientRect();
      const across = (e.clientX - box.left) / box.width - 0.5;
      const down = (e.clientY - box.top) / box.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${24 * across}deg) rotateX(${-18 * down}deg)`;
    }
    const rest = () => {
      if (held) held.style.transform = "";
      held = undefined;
    };
    list.addEventListener("pointermove", lean);
    list.addEventListener("pointerleave", rest);
    return () => {
      list.removeEventListener("pointermove", lean);
      list.removeEventListener("pointerleave", rest);
      moves.forEach((move) => move.cancel());
      rest();
    };
  }, [dealt]);
  return deck;
}
