import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { msg } from "./messages";
import { Button } from "./ui/Button";
type Props = {
  // Whether there was something new, or nothing if the server did not say.
  look: () => Promise<boolean | undefined>;
};
// Long enough to read the answer, and nobody asks the server without a pause.
const pause = 4000;
/** Use when somebody waits for the match that just ended. */
export function Refresh({ look }: Props) {
  const [state, turn] = useState<"" | "busy" | "none">("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function ask() {
    if (state) return;
    turn("busy");
    const found = await look();
    turn(found === false ? "none" : "");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => turn(""), pause);
  }
  return (
    <>
      <small role="status">{state === "none" && msg.nothingNew}</small>
      <Button
        variant="small"
        label={msg.refresh}
        tip={msg.refreshTip}
        action={ask}
      >
        <RefreshCw size={16} />
      </Button>
    </>
  );
}
