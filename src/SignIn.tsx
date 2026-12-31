import { inDiscord } from "./activity";
import { Door } from "./Door";
import { Enter } from "./Enter";
import { PlayerChoice } from "./PlayerChoice";
import { msg } from "./messages";
import { SignOut } from "./SignOut";
type Props = {
  // Signed in, but has not said yet which player this is.
  fresh: boolean;
  failed: boolean;
  // Came with the owner's join link.
  joining: boolean;
};
/** Use when the server does not know yet whose matches to show. */
export function SignIn({ fresh, failed, joining }: Props) {
  return (
    <Door>
      {failed && !fresh && <p role="alert">{msg.signInFailed}</p>}
      {joining && !fresh && <p>{msg.joinFirst}</p>}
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
    </Door>
  );
}
