import React from "react";
import ReactDOM from "react-dom/client";
import { selectPlatform } from "./platform/index";
import App from "./ui/App";
import { createEngineClient } from "./worker/client";

const root = document.getElementById("root");
if (root === null) throw new Error("root element missing");

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App client={createEngineClient()} platform={selectPlatform()} />
  </React.StrictMode>,
);
