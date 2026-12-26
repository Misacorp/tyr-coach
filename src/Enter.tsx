import type { ReactNode } from "react";
import { inDiscord } from "./activity";
import { doors } from "./online";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
type Props = { variant: "primary" | "small"; children: ReactNode };
/** Use when somebody has to sign in, on the web or inside Discord. */
export function Enter({ variant, children }: Props) {
  // The frame cannot leave for Discord's page, but it signs in by itself.
  return inDiscord(location.search) ? (
    <Button variant={variant} action={() => location.reload()}>
      {children}
    </Button>
  ) : (
    <Link variant={variant} href={doors.in}>
      {children}
    </Link>
  );
}
