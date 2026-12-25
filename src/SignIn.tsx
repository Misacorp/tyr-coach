import { Logo } from "./Logo";
import { PlayerChoice } from "./PlayerChoice";
import { Scenery } from "./Scenery";
import { Button } from "./ui/Button";
import { Link } from "./ui/Link";
import { msg } from "./messages";
import { doors } from "./online";
import { signOut } from "./signOut";
import s from "./board.module.css";
type Props = {
  // Signed in, but has not said yet which player this is.
  fresh: boolean;
  failed: boolean;
};
/** Use when the server does not know yet whose matches to show. */
export function SignIn({ fresh, failed }: Props) {
  return (
    <div className={s.door}>
      <Scenery />
      <main>
        <h1>
          <Logo size={48} />
          {msg.title}
        </h1>
        {failed && !fresh && <p role="alert">{msg.signInFailed}</p>}
        {fresh ? (
          <>
            <h2>{msg.whoAreYou}</h2>
            <p>{msg.welcome}</p>
            <PlayerChoice />
            <Button variant="quiet" action={signOut}>
              {msg.otherAccount}
            </Button>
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
