import { useState } from "react";
import { useSending } from "./hooks/useSending";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { UploadLight } from "./UploadLight";
import { UploadLink } from "./UploadLink";
import s from "./settings.module.css";
/** Use when a player looks after their upload link. */
export function Uploads() {
  const { link, failed, look } = useSending(true);
  const [making, make] = useState(false);
  // Most players only read. They need not know that there is more.
  if (!link && !failed) return null;
  return (
    <section className={[s.card, s.roomy].join(" ")}>
      <h3>{msg.uploads}</h3>
      {link ? <UploadLight light={link} /> : <p role="alert">{msg.notNow}</p>}
      {making && link ? (
        <UploadLink name={link.name} again done={look} />
      ) : (
        link &&
        link.state !== "off" && (
          <Button action={() => make(true)}>{msg.replaceLink}</Button>
        )
      )}
    </section>
  );
}
