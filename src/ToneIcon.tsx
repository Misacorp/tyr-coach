import { ThumbsUp, TrendingUp, TrendingUpDown } from "lucide-react";
import { msg } from "./messages";
import type { Tone } from "./moments";
const icons = { good: ThumbsUp, better: TrendingUp, swing: TrendingUpDown };
type Props = { tone: Tone; size: number; named?: boolean };
/** Use when a moment needs the sign of what it is: to repeat, to try, or the turning point. */
export function ToneIcon({ tone, size, named }: Props) {
  const Icon = icons[tone];
  const told = named && tone !== "swing";
  return told ? (
    <Icon
      size={size}
      role="img"
      aria-label={tone === "good" ? msg.keep : msg.change}
    />
  ) : (
    <Icon size={size} aria-hidden="true" />
  );
}
