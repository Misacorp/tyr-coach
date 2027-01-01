import { useState } from "react";
import { Door } from "./Door";
import { useSending } from "./hooks/useSending";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { UploadLight } from "./UploadLight";
import { UploadLink } from "./UploadLink";
import { nobody, tab } from "./tab";
import { dropCode } from "./sending";
import s from "./settings.module.css";
type Props = {
  code: string;
  // Nobody finds a new player before their first match.
  name?: string;
};
/** Use when somebody came with the owner's join link and is signed in. */
export function Join({ code, name }: Props) {
  const [done, finish] = useState(false);
  const { link } = useSending(done);
  function leave() {
    dropCode();
    // The first replay says who this is. Until then nobody finds them.
    if (done) tab.set(nobody, "yes");
    location.replace("/");
  }
  return (
    <Door>
      <div className={s.join}>
        <h2>{msg.joinTitle}</h2>
        {!done && <p>{msg.joinWhy}</p>}
        <UploadLink name={name} code={code} done={() => finish(true)} />
        {done ? (
          <div className={s.next}>
            {link && <UploadLight light={link} />}
            <Button
              variant={link?.state === "works" ? "primary" : "regular"}
              action={leave}
            >
              {msg.joinDone}
            </Button>
          </div>
        ) : (
          <Button variant="quiet" action={leave}>
            {msg.notNowJoin}
          </Button>
        )}
      </div>
    </Door>
  );
}
