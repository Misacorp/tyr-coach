import { inDiscord } from "./activity";
import { Enter } from "./Enter";
import { Logo } from "./Logo";
import { PlayerChoice } from "./PlayerChoice";
import { Scenery } from "./Scenery";
import { msg } from "./messages";
import { SignOut } from "./SignOut";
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
            {!inDiscord(location.search) && <SignOut other />}
          </>
        ) : (
          <Enter variant="primary">{msg.signIn}</Enter>
        )}
      </main>
    </div>
  );
}
