// Development-only entry for the Stratum lab (lab.html, served by `npm run dev` at /lab.html).
// Not a build input: `vite build` emits only index.html, and no app module imports src/lab.
import React from "react";
import ReactDOM from "react-dom/client";
import { TokensLab } from "./TokensLab";

const root = document.getElementById("lab");
if (root === null) throw new Error("lab root element missing");

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <TokensLab />
  </React.StrictMode>,
);
