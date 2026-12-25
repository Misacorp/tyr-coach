import { Logo } from "./Logo";
import { Scenery } from "./Scenery";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import { msg } from "./messages";
import { doors } from "./online";
import { signOut } from "./signOut";
import s from "./board.module.css";
type Props = {
  // The Discord account that is signed in but on nobody's list.
  stranger?: string;
  failed: boolean;
};
/** Use when matches are behind a sign-in and nobody is signed in. */
export function SignIn({ stranger, failed }: Props) {
  return (
    <div className={s.door}>
      <Scenery />
      <main>
        <h1>
          <Logo size={48} />
          {msg.title}
        </h1>
        {failed && !stranger && <p role="alert">{msg.signInFailed}</p>}
        {stranger ? (
          <>
            <p>{msg.stranger}</p>
            <p>
              <code>{stranger}</code>
            </p>
            <Button action={signOut}>{msg.otherAccount}</Button>
          </>
        ) : (
          <Link variant="primary" href={doors.in}>
            {msg.signIn}
          </Link>
        )}
      </main>
    </div>
  );
}
