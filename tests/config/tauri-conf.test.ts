// Configuration tests for src-tauri/tauri.conf.json: the release CSP allows only the app itself
// plus Tauri IPC (A12), the dev CSP loosens only what the Vite dev server needs, and the window
// and security switches match THREAT_MODEL and ADR-0002.
import { describe, expect, it } from "vitest";
import { type CspValue, parseCsp, readJson, readText } from "./read";

interface TauriConf {
  app: {
    withGlobalTauri?: boolean;
    windows: { label?: string; dragDropEnabled?: boolean; decorations?: boolean }[];
    security: {
      csp?: CspValue;
      devCsp?: CspValue;
      freezePrototype?: boolean;
      dangerousDisableAssetCspModification?: unknown;
      assetProtocol?: { enable?: boolean };
      capabilities?: unknown[];
      headers?: unknown;
    };
  };
  plugins?: Record<string, unknown>;
}

const conf = readJson("src-tauri/tauri.conf.json") as TauriConf;
const csp = parseCsp(conf.app.security.csp);
const devCsp = parseCsp(conf.app.security.devCsp);

/** Tauri 2 IPC endpoints (A12): `ipc:` on macOS/Linux, `http://ipc.localhost` on Windows. */
const IPC = ["ipc:", "http://ipc.localhost"];
/** Vite dev server HMR socket; port fixed by vite.config.ts and tauri.conf.json devUrl. */
const DEV_EXTRA = ["ws://localhost:1420"];
/**
 * Dev only: the hash of the inline React Fast Refresh preamble that @vitejs/plugin-react puts
 * into index.html on the dev server. A plugin upgrade that changes the preamble shows in dev as
 * "can't detect preamble"; production never has the inline script.
 */
const DEV_SCRIPT_HASH = /^'sha256-[A-Za-z0-9+/]{43}='$/;
const KEYWORDS = new Set(["'self'", "'none'"]);

const SELF_ONLY = ["default-src", "script-src", "style-src", "img-src", "font-src", "worker-src"];
const NONE = ["object-src", "base-uri", "form-action", "frame-src"];

describe("release CSP", () => {
  it("is set as a directive map", () => {
    expect(conf.app.security.csp).toBeTypeOf("object");
    expect(csp.size).toBeGreaterThan(0);
  });

  it("allows scripts, styles, images, fonts and workers from the app itself only", () => {
    for (const d of SELF_ONLY) expect(csp.get(d), d).toEqual(["'self'"]);
  });

  it("blocks plugins, base rewriting, form posts and frames", () => {
    for (const d of NONE) expect(csp.get(d), d).toEqual(["'none'"]);
  });

  it("connects only to Tauri IPC", () => {
    expect(csp.get("connect-src")).toEqual(IPC);
  });

  it("has no remote, wildcard, data, blob or unsafe source in any directive", () => {
    for (const [d, sources] of csp) {
      for (const s of sources) {
        if (d === "connect-src" && IPC.includes(s)) continue;
        expect(KEYWORDS.has(s), `${d} ${s}`).toBe(true);
      }
    }
  });

  it("keeps Tauri's nonce and hash injection", () => {
    expect(conf.app.security.dangerousDisableAssetCspModification ?? false).toBe(false);
  });
});

describe("dev CSP", () => {
  it("adds nothing but IPC, the local HMR socket and one script hash", () => {
    expect(devCsp.size).toBeGreaterThan(0);
    for (const [d, sources] of devCsp) {
      for (const s of sources) {
        if (KEYWORDS.has(s)) continue;
        if (d === "connect-src" && (IPC.includes(s) || DEV_EXTRA.includes(s))) continue;
        if (d === "script-src" && DEV_SCRIPT_HASH.test(s)) continue;
        expect.fail(`dev CSP ${d} allows ${s}`);
      }
    }
  });

  it("differs from the release CSP only in connect-src and the script hash", () => {
    for (const [d, sources] of csp) {
      if (d !== "connect-src" && d !== "script-src") expect(devCsp.get(d), d).toEqual(sources);
    }
    expect(devCsp.get("connect-src")).toEqual([...IPC, ...DEV_EXTRA]);
    const devScripts = devCsp.get("script-src") ?? [];
    expect(devScripts.filter((s) => !DEV_SCRIPT_HASH.test(s))).toEqual(csp.get("script-src"));
    expect(devScripts.filter((s) => DEV_SCRIPT_HASH.test(s))).toHaveLength(1);
  });
});

describe("security switches", () => {
  it("does not inject a global Tauri object", () => {
    expect(conf.app.withGlobalTauri).toBe(false);
  });

  it("turns drag-and-drop handling off in every window so HTML5 file drop works (ADR-0002)", () => {
    expect(conf.app.windows.length).toBeGreaterThan(0);
    for (const w of conf.app.windows) expect(w.dragDropEnabled, w.label).toBe(false);
  });

  it("freezes the JS prototype and leaves the asset protocol off (THREAT_MODEL T2)", () => {
    expect(conf.app.security.freezePrototype).toBe(true);
    expect(conf.app.security.assetProtocol?.enable ?? false).toBe(false);
  });

  it("enables exactly the listed capability files", () => {
    expect(conf.app.security.capabilities).toEqual(["main"]);
  });

  it("configures no plugin", () => {
    expect(Object.keys(conf.plugins ?? {})).toEqual([]);
  });
});

describe("window frame (ADR-0030)", () => {
  it("the main window draws its own title bar; decorations: true switches back to native", () => {
    // The UI asks the window (isDecorated) and follows, so this one switch is the whole change.
    const main = conf.app.windows.find((w) => w.label === "main");
    expect(main?.decorations).toBe(false);
  });
});

describe("Windows installer (C11.6, ADR-0039)", () => {
  const bundle = (readJson("src-tauri/tauri.conf.json") as { bundle: Record<string, unknown> })
    .bundle as {
    active?: boolean;
    targets?: unknown;
    createUpdaterArtifacts?: unknown;
    windows?: {
      certificateThumbprint?: unknown;
      signCommand?: unknown;
      webviewInstallMode?: { type?: string };
      nsis?: { installMode?: string; installerIcon?: string; uninstallerIcon?: string };
      wix?: unknown;
    };
  };

  it("builds only the NSIS installer (the MSI is cut: its install needs a UAC prompt)", () => {
    expect(bundle.active).toBe(true);
    expect(bundle.targets).toEqual(["nsis"]);
  });

  it("installs per user, without administrator rights", () => {
    expect(bundle.windows?.nsis?.installMode).toBe("currentUser");
  });

  it("gives the installer and uninstaller the app icon, not NSIS's default", () => {
    expect(bundle.windows?.nsis?.installerIcon).toBe("icons/icon.ico");
    expect(bundle.windows?.nsis?.uninstallerIcon).toBe("icons/icon.ico");
  });

  it("fetches the WebView2 bootstrapper only when the runtime is missing, never embeds one", () => {
    expect(bundle.windows?.webviewInstallMode?.type).toBe("downloadBootstrapper");
  });

  it("is unsigned and ships no updater artifacts (constraint 5: no paid service, no update check)", () => {
    expect(bundle.windows?.certificateThumbprint ?? null).toBeNull();
    expect(bundle.windows?.signCommand ?? null).toBeNull();
    expect(bundle.createUpdaterArtifacts ?? false).toBe(false);
  });
});

describe("WebView2 crash reporting (ADR-0040, THREAT_MODEL T18)", () => {
  const lib = readText("src-tauri/src/lib.rs");
  const env = readText("src-tauri/src/webview_env.rs");

  it("the main window is built by the shell, not created from config", () => {
    const main = conf.app.windows.find((w) => w.label === "main") as { create?: boolean };
    expect(main.create).toBe(false);
    expect(lib).toContain(".setup(open_main_window)");
    expect(lib).toContain("WebviewWindowBuilder::from_config");
  });

  it("gets the shell's own environment, with custom crash reporting on", () => {
    expect(lib).toContain("builder.with_environment(environment)");
    expect(env).toContain("set_is_custom_crash_reporting_enabled(true)");
  });

  it("deletes WebView2's minidumps, inside the app's data folder only, at start and at exit", () => {
    expect(lib).toMatch(/report_folder\(&environment\)[\s\S]*clear_reports\(&folder, &data_dir\)/);
    expect(lib).toMatch(/RunEvent::Exit[\s\S]*clear_reports\(&folder\.0, &folder\.1\)/);
    expect(env).toContain('eq_ignore_ascii_case("dmp")');
    expect(env).toContain("!folder.starts_with(data_dir)");
  });
});
