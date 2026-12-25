import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./App";
import { online } from "./online";
import { recall } from "./saved";
import { SignIn } from "./SignIn";
// A page opened as a file has no server behind it.
const pool = location.protocol === "file:" ? undefined : online();
// Before the first picture, so that the demo does not flash up.
Promise.all([recall(), pool?.look().catch(() => undefined)]).then(
  ([saved, first]) => {
    const root = createRoot(document.getElementById("root")!);
    if (first?.is === "out" || first?.is === "new") {
      const failed = location.search === "?failed";
      if (failed) history.replaceState(null, "", "/");
      return root.render(<SignIn fresh={first.is === "new"} failed={failed} />);
    }
    const alone = !pool || first?.is === "alone";
    root.render(
      <App saved={saved} online={alone ? undefined : { pool, first }} />,
    );
  },
);
