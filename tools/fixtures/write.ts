// `npm run fixtures`: writes every registered fixture to tests/fixtures/<name>.har. The files are
// generated and committed so the CLI and the browser checks can open them; never edit them by hand.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIXTURES } from "../../tests/fixtures/index.ts";

for (const [name, build] of Object.entries(FIXTURES)) {
  const target = fileURLToPath(new URL(`../../tests/fixtures/${name}.har`, import.meta.url));
  writeFileSync(target, build());
  process.stdout.write(`wrote tests/fixtures/${name}.har\n`);
}
