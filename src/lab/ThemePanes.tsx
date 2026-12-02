// Renders a lab page's samples twice, in a light and a dark pane side by side: color-scheme on
// each pane resolves the light-dark() tokens, so one screenshot shows both themes.
import type { ReactNode } from "react";

export function ThemePanes({ children }: { children: ReactNode }) {
  return (
    <div className="lab-panes">
      <div className="lab-pane" data-pane="light">
        <p className="lab-pane-name">Light</p>
        {children}
      </div>
      <div className="lab-pane" data-pane="dark">
        <p className="lab-pane-name">Dark</p>
        {children}
      </div>
    </div>
  );
}
