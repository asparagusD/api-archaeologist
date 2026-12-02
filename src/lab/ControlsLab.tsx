// Lab page for buttons, fields and selection controls (C8.3b): every variant in every state,
// forced by data-force so each can be screenshotted, in a light and a dark pane. The live
// controls at the end are for operating with the keyboard.
import { Button, Kbd } from "../ui/primitives/Button";
import { Checkbox, SearchField, Segmented, Switch, Tabs } from "../ui/primitives/Fields";
import { Icon } from "../ui/primitives/Icon";
import { ThemePanes } from "./ThemePanes";

const STATES = ["default", "hover", "active", "focus", "disabled", "loading"] as const;
type State = (typeof STATES)[number];

function force(state: State) {
  return state === "hover" || state === "active" || state === "focus" ? state : undefined;
}

function Grid({ title, render }: { title: string; render: (state: State) => React.ReactNode }) {
  return (
    <>
      <h3 className="lab-h3">{title}</h3>
      <div className="lab-states">
        {STATES.map((s) => (
          <div key={s} className="lab-state">
            <span className="lab-state-name">{s}</span>
            {render(s)}
          </div>
        ))}
      </div>
    </>
  );
}

const SEGMENTS = [
  { value: "json", label: "JSON" },
  { value: "text", label: "Text" },
  { value: "hex", label: "Hex" },
];

const TABS = [
  { value: "overview", label: "Overview", panel: null },
  { value: "params", label: "Parameters", count: 7, panel: null },
  { value: "schema", label: "Schema", panel: null },
  { value: "evidence", label: "Evidence", count: 48, disabled: true, panel: null },
];

function Samples() {
  return (
    <>
      {(["primary", "secondary", "ghost"] as const).map((variant) => (
        <Grid
          key={variant}
          title={`Button · ${variant}`}
          render={(s) => (
            <Button
              variant={variant}
              data-force={force(s)}
              disabled={s === "disabled"}
              loading={s === "loading" ? { value: 2, max: 3 } : false}
            >
              {variant === "primary" ? "Export" : "Import file"}
              {variant === "primary" && <Kbd>Ctrl E</Kbd>}
            </Button>
          )}
        />
      ))}
      <Grid
        title="Button · icon and small"
        render={(s) => (
          <span className="lab-inline">
            <Button icon aria-label="Close" data-force={force(s)} disabled={s === "disabled"}>
              <Icon name="close" />
            </Button>
            <Button
              size="sm"
              data-force={force(s)}
              disabled={s === "disabled"}
              loading={s === "loading" ? true : false}
            >
              Copy
            </Button>
          </span>
        )}
      />
      <Grid
        title="Search field (loading = the worker is searching)"
        render={(s) =>
          s === "active" ? (
            <span className="lab-na">same as focus</span>
          ) : (
            <SearchField
              label="Filter"
              hint="Ctrl K"
              data-force={force(s)}
              className={undefined}
              disabled={s === "disabled"}
              busy={s === "loading"}
            />
          )
        }
      />
      <Grid
        title="Checkbox · off, on, mixed"
        render={(s) =>
          s === "loading" ? (
            <span className="lab-na">instant: no loading</span>
          ) : (
            <span className="lab-inline">
              <Checkbox label="Off" data-force={force(s)} disabled={s === "disabled"} />
              <Checkbox
                label="On"
                defaultChecked
                data-force={force(s)}
                disabled={s === "disabled"}
              />
              <Checkbox
                label="Mixed"
                indeterminate
                disabled={s === "disabled"}
                data-force={force(s)}
              />
            </span>
          )
        }
      />
      <Grid
        title="Switch · off, on"
        render={(s) =>
          s === "loading" ? (
            <span className="lab-na">instant: no loading</span>
          ) : (
            <span className="lab-inline">
              <Switch label="Off" data-force={force(s)} disabled={s === "disabled"} />
              <Switch label="On" defaultChecked data-force={force(s)} disabled={s === "disabled"} />
            </span>
          )
        }
      />
      <Grid
        title="Segmented (state on Text)"
        render={(s) =>
          s === "loading" ? (
            <span className="lab-na">instant: no loading</span>
          ) : (
            <Segmented
              label={`Body view, ${s}`}
              options={SEGMENTS}
              defaultValue="json"
              disabled={s === "disabled"}
              force={force(s) === undefined ? undefined : `text:${force(s)}`}
            />
          )
        }
      />
      <h3 className="lab-h3">
        Tabs (default and active: Overview, selected on press; hover on Schema; focus on Parameters;
        Evidence disabled; instant: no loading)
      </h3>
      <Tabs label="Endpoint tabs, hover sample" items={TABS} shortcuts force="schema:hover" />
      <Tabs label="Endpoint tabs, focus sample" items={TABS} force="params:focus" />

      <h3 className="lab-h3">Live (operate with the keyboard)</h3>
      <div className="lab-live">
        <SearchField label="Live filter" hint="Ctrl K" />
        <Segmented label="Live body view" options={SEGMENTS} defaultValue="json" />
        <Checkbox label="Live checkbox" />
        <Switch label="Live switch" />
        <Button variant="primary">Live primary</Button>
      </div>
    </>
  );
}

export function ControlsLab() {
  return (
    <section aria-labelledby="h-controls">
      <h2 id="h-controls">Buttons, fields and selection controls</h2>
      <ThemePanes>
        <Samples />
      </ThemePanes>
    </section>
  );
}
