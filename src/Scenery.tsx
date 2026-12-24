import { theme } from "./theme";
import s from "./board.module.css";

// Height lines around three hills. The same numbers give the same map.
const hills = [
  { x: 1080, y: 905, rings: 11, step: 34, turn: 0.4, paint: theme.ember },
  { x: 260, y: 780, rings: 13, step: 36, turn: 2.1, paint: theme.friendly },
  { x: 1420, y: 120, rings: 9, step: 40, turn: 4, paint: theme.petrol },
];
function ring(x: number, y: number, r: number, turn: number) {
  const points = Array.from({ length: 72 }, (_, i) => {
    const a = (Math.PI * i) / 36;
    const bend =
      1 +
      0.16 * Math.sin(2 * a + turn) +
      0.09 * Math.sin(3 * a - 2 * turn) +
      0.04 * Math.sin(5 * a + r / 70);
    return [
      (x + 1.35 * r * bend * Math.cos(a)).toFixed(0),
      (y + r * bend * Math.sin(a)).toFixed(0),
    ].join(" ");
  });
  return "M" + points.join("L") + "Z";
}
/** Use when a page without a map needs some character behind it. */
export function Scenery() {
  return (
    <svg
      className={s.scenery}
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <rect width="1600" height="900" fill={theme.depth} opacity=".55" />
      {hills.map(({ x, y, rings, step, turn, paint }) =>
        Array.from({ length: rings }, (_, i) => (
          <path
            key={x + "-" + i}
            d={ring(x, y, step * (i + 1), turn)}
            fill={theme.petrol}
            fillOpacity=".09"
            {...(i < 3 ? { stroke: paint } : { stroke: theme.petrol })}
            strokeWidth={i % 4 === 2 ? 3 : 1.5}
            strokeOpacity={i < 3 ? 0.75 : 0.9}
          />
        )),
      )}
    </svg>
  );
}
