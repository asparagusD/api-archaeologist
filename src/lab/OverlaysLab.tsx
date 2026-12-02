// Lab page for overlays and feedback (C8.3c): every surface shown statically in a light and a
// dark pane (no portal), then live triggers to operate them with the keyboard: a tooltip group,
// a popover, a modal dialog and toasts. Synthetic copy only.
import { Button } from "../ui/primitives/Button";
import { Icon } from "../ui/primitives/Icon";
import {
  Banner,
  Dialog,
  DialogFrame,
  Popover,
  PopoverFrame,
  ToastSlip,
  Tooltip,
  TooltipSlip,
  useToast,
} from "../ui/primitives/Overlays";
import { ThemePanes } from "./ThemePanes";

function Statics() {
  return (
    <>
      <h3 className="lab-h3">Tooltip</h3>
      <TooltipSlip>Copy the template (Ctrl C)</TooltipSlip>

      <h3 className="lab-h3">Popover</h3>
      <div className="pop raised lab-static">
        <PopoverFrame title="Key">
          <p className="lab-na">Every line in this window is one of four kinds.</p>
        </PopoverFrame>
      </div>

      <h3 className="lab-h3">Dialog</h3>
      <DialogFrame
        title="Export"
        description="Three files from 1 origin. Nothing leaves this computer until you save."
        footer={
          <>
            <Button>Cancel</Button>
            <Button variant="primary">Export 3 files</Button>
          </>
        }
      />

      <h3 className="lab-h3">Toast</h3>
      <div className="lab-live">
        <ToastSlip title="Exported 3 files" action="Show summary" />
        <ToastSlip title="Copied" />
      </div>

      <h3 className="lab-h3">Banners (ruled notes)</h3>
      <Banner kind="info">
        Authorization headers are reported, not modelled as a security scheme.
      </Banner>
      <Banner kind="warn">12 entries were skipped. Open Diagnostics for the find numbers.</Banner>
      <Banner kind="error">The file could not be read: the export was not written.</Banner>
      <Banner kind="uncertain">
        Sampled 100 of 4,871 bodies: every inference here is uncertain.
      </Banner>
    </>
  );
}

function Live() {
  const toast = useToast();
  return (
    <div className="lab-live">
      <span className="lab-inline">
        <Tooltip label="Copy (Ctrl C)">
          <Button icon aria-label="Copy">
            <Icon name="copy" />
          </Button>
        </Tooltip>
        <Tooltip label="Export (Ctrl E)">
          <Button icon aria-label="Export">
            <Icon name="export" />
          </Button>
        </Tooltip>
        <Tooltip label="Search (Ctrl K)">
          <Button icon aria-label="Search">
            <Icon name="search" />
          </Button>
        </Tooltip>
      </span>
      <Popover trigger={<Button>Key</Button>} title="Key">
        <p className="lab-na">
          solid: observed · dashed: inferred · hatched: withheld · dotted: uncertain
        </p>
        <Button size="sm">Open the full key</Button>
      </Popover>
      <Dialog
        trigger={<Button>Open dialog</Button>}
        title="Export"
        description="Choose the formats to write."
        footer={<Button variant="primary">Export 3 files</Button>}
      >
        <input className="lab-input" aria-label="File name" defaultValue="openapi" />
      </Dialog>
      <Button
        onClick={() =>
          toast.add({
            title: "Exported 3 files",
            actionProps: { children: "Show summary" },
          })
        }
      >
        Show a toast
      </Button>
    </div>
  );
}

export function OverlaysLab() {
  return (
    <section aria-labelledby="h-overlays">
      <h2 id="h-overlays">Overlays and feedback</h2>
      <ThemePanes>
        <Statics />
      </ThemePanes>
      <h3 className="lab-h3">Live (in the current theme)</h3>
      <Live />
    </section>
  );
}
