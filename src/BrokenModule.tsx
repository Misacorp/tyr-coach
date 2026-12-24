import type { ModuleName } from "./analysis";
import { ModuleIcon } from "./ModuleIcon";
import { theme } from "./theme";
type Props = { name: ModuleName; size: number };
/** Use when text says that a part of a tank does not work. */
export function BrokenModule({ name, size }: Props) {
  const cross = "M4 4L20 20M20 4L4 20";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <ModuleIcon name={name} size={24} />
      <g fill="none" strokeLinecap="round">
        <path d={cross} stroke={theme.canvas} strokeWidth="5" />
        <path d={cross} stroke={theme.harm} strokeWidth="2.6" />
      </g>
    </svg>
  );
}
