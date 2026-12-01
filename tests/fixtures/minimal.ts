// Fixture "minimal" (TEST_STRATEGY): one GET with a JSON 200. Unit smoke, contract, e2e smoke.
import { har } from "../../tools/fixtures/harBuilder.ts";

export function minimal(): string {
  return har({ seed: 1 })
    .entry((e) =>
      e
        .get("https://api.example.com/users/1")
        .header("Accept", "application/json")
        .status(200, "OK")
        .responseHeader("Content-Type", "application/json")
        .responseJson({ id: 1, name: "Ada" }),
    )
    .text();
}
