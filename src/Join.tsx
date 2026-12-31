import { useState } from "react";
import { Door } from "./Door";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { UploadLink } from "./UploadLink";
import { dropCode } from "./uploads";
type Props = {
  code: string;
  // Nobody finds a new player before their first match.
  name?: string;
};
/** Use when somebody came with the owner's join link and is signed in. */
export function Join({ code, name }: Props) {
  const [done, finish] = useState(false);
  return (
    <Door>
      <h2>{msg.joinTitle}</h2>
      {!done && <p>{msg.joinWhy}</p>}
      <UploadLink name={name} code={code} done={() => finish(true)} />
      {done && <p>{msg.joinDoneWhy}</p>}
      <Button
        variant="quiet"
        action={() => {
          dropCode();
          location.replace("/");
        }}
      >
        {done ? msg.joinDone : msg.notNowJoin}
      </Button>
    </Door>
  );
}
