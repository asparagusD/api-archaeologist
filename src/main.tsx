import { CSPProvider } from "@base-ui/react/csp-provider";
import React from "react";
import ReactDOM from "react-dom/client";
import { policy } from "./engine/policy";
import { selectPlatform } from "./platform/index";
import App from "./ui/App";
import { Toaster, TooltipGroup } from "./ui/primitives/Overlays";
import { createEngineClient } from "./worker/client";

const root = document.getElementById("root");
if (root === null) throw new Error("root element missing");
const platform = selectPlatform();

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    {/* Base UI must never inject <style> tags: style-src 'self' would block them (ADR-0028). */}
    <CSPProvider disableStyleElements>
      <TooltipGroup>
        <Toaster windowFocus={platform.window?.onFocusChanged}>
          <App
            client={createEngineClient()}
            platform={platform}
            limits={policy.limits}
            reveal={policy.reveal}
          />
        </Toaster>
      </TooltipGroup>
    </CSPProvider>
  </React.StrictMode>,
);
