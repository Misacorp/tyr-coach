import { useState } from "react";
import { LogOut } from "lucide-react";
import { msg } from "./messages";
import { doors } from "./online";
import { Button } from "./ui/Button";
type Props = {
  // At the first question, somebody may have come with the wrong account.
  other?: boolean;
};
/** Use when somebody leaves, and must know whether that worked. */
export function SignOut({ other }: Props) {
  const [failed, fail] = useState(false);
  async function leave() {
    const answer = await fetch(doors.out, { method: "POST" }).catch(() => null);
    if (answer?.ok) location.replace("/");
    else fail(true);
  }
  return (
    <>
      <Button variant={other ? "quiet" : "regular"} action={leave}>
        {!other && <LogOut size={16} />}
        {other ? msg.otherAccount : msg.signOut}
      </Button>
      {failed && <p role="alert">{msg.stillIn}</p>}
    </>
  );
}
