import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./App";
import { online } from "./online";
import { recall } from "./saved";
import { SignIn } from "./SignIn";
// A page opened as a file has no server behind it.
const look = location.protocol === "file:" ? undefined : online();
// Before the first picture, so that the demo does not flash up.
Promise.all([recall(), look?.().catch(() => undefined)]).then(
  ([saved, first]) => {
    const root = createRoot(document.getElementById("root")!);
    if (first?.is === "out" || first?.is === "stranger") {
      const failed = location.search === "?failed";
      const stranger = first.is === "stranger" ? first.id : undefined;
      if (failed) history.replaceState(null, "", "/");
      return root.render(<SignIn stranger={stranger} failed={failed} />);
    }
    const alone = !look || first?.is === "alone";
    root.render(
      <App saved={saved} online={alone ? undefined : { look, first }} />,
    );
  },
);
