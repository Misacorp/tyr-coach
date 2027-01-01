import { createRoot } from "react-dom/client";
import "./theme.css";
import { enter, greet, inDiscord } from "./activity";
import { App } from "./App";
import { Join } from "./Join";
import { online } from "./online";
import { recall } from "./saved";
import { SignIn } from "./SignIn";
import { nobody, tab } from "./tab";
import { hasCode, takeCode } from "./sending";
// A page opened as a file has no server behind it.
const pool = location.protocol === "file:" ? undefined : online();
const discord = pool && inDiscord(location.search) ? greet() : undefined;
// Before anything reads the address. Discord's page comes in between.
const code = pool && takeCode();
// Somebody may open the link where the app is open already.
window.addEventListener("hashchange", () => {
  if (pool && hasCode(location.hash)) location.reload();
});
let failed = location.search === "?failed";
async function arrive() {
  const look = () => pool?.look().catch(() => undefined);
  const first = await look();
  if (!discord || first?.is !== "out") return first;
  // Discord knows who this is, so nobody has to press anything.
  try {
    await enter(discord);
    return await look();
  } catch {
    failed = true;
    return first;
  }
}
// Before the first picture, so that the demo does not flash up.
Promise.all([recall(), arrive()]).then(([saved, first]) => {
  const root = createRoot(document.getElementById("root")!);
  if (code && (first?.is === "in" || first?.is === "new"))
    return root.render(
      <Join code={code} name={first.is === "in" ? first.name : undefined} />,
    );
  // Somebody else may sign in here next.
  if (first?.is === "out") tab.set(nobody);
  if (first?.is === "out" || (first?.is === "new" && !tab.get(nobody))) {
    if (failed && !discord) history.replaceState(null, "", "/");
    return root.render(
      <SignIn fresh={first.is === "new"} failed={failed} joining={!!code} />,
    );
  }
  const alone = !pool || first?.is === "alone";
  root.render(
    <App saved={saved} online={alone ? undefined : { pool, first }} />,
  );
});
