import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Sure } from "./Sure";
import { Button } from "./ui/Button";
import { msg } from "./messages";
type Props = { kept: number; clear: () => void };
/** Use when a player can remove the matches that their browser keeps. */
export function Forget({ kept, clear }: Props) {
  const [sure, ask] = useState(false);
  if (!sure)
    return (
      <Button variant="quiet" tip={msg.keptHere} action={() => ask(true)}>
        <Trash2 size={18} />
        {msg.forget}
      </Button>
    );
  return (
    <Sure
      label={msg.forget}
      text={msg.forgetSure(kept)}
      yes={msg.forgetYes}
      answer={(yes) => {
        ask(false);
        if (yes) clear();
      }}
    />
  );
}
