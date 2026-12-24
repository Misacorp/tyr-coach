import { theme } from "./theme";
const paints = {
  you: theme.primary,
  friendly: theme.friendly,
  opponent: theme.opponent,
  back: theme.canvas,
};
/** Use when tank pictures on the map need outlines in their own shape. */
export function Outlines() {
  return (
    <defs>
      {Object.entries(paints)
        .flatMap(
          ([name, paint]) =>
            [
              [name, paint, 2],
              [name + "-strong", paint, 4],
            ] as const,
        )
        .map(([name, paint, radius]) => (
          <filter
            key={name}
            id={"outline-" + name}
            x="-20%"
            y="-30%"
            width="140%"
            height="160%"
          >
            <feMorphology
              in="SourceAlpha"
              operator="dilate"
              radius={
                name === "back" ? 3.5 : name === "back-strong" ? 5.5 : radius
              }
            />
            <feComponentTransfer result="shape">
              <feFuncA type="linear" slope="3" />
            </feComponentTransfer>
            <feFlood floodColor={paint} />
            <feComposite in2="shape" operator="in" />
          </filter>
        ))}
      <filter id="wreck">
        <feColorMatrix type="saturate" values="0" />
      </filter>
    </defs>
  );
}
