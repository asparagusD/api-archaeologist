import { CSPProvider } from "@base-ui/react/csp-provider";
import React from "react";
import ReactDOM from "react-dom/client";
import { selectPlatform } from "./platform/index";
import App from "./ui/App";
import { TooltipGroup } from "./ui/primitives/Overlays";
import { createEngineClient } from "./worker/client";

const root = document.getElementById("root");
if (root === null) throw new Error("root element missing");

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    {/* Base UI must never inject <style> tags: style-src 'self' would block them (ADR-0028). */}
    <CSPProvider disableStyleElements>
      <TooltipGroup>
        <App client={createEngineClient()} platform={selectPlatform()} />
      </TooltipGroup>
    </CSPProvider>
  </React.StrictMode>,
);
