// Development-only entry for the Stratum lab (lab.html, served by `npm run dev` at /lab.html).
// Not a build input: `vite build` emits only index.html, and no app module imports src/lab.
import React from "react";
import ReactDOM from "react-dom/client";
import { Lab } from "./Lab";
import { trackInput } from "../motion/input";

const root = document.getElementById("lab");
if (root === null) throw new Error("lab root element missing");

trackInput();

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <Lab />
  </React.StrictMode>,
);
