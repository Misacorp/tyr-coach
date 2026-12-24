import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./App";
import { recall } from "./saved";
// Before the first picture, so that the demo does not flash up.
recall().then((saved) =>
  createRoot(document.getElementById("root")!).render(<App saved={saved} />),
);
