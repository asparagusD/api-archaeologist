# API Archaeologist — Build Specification

This document defines product behaviour. Build prompts cite it by section number (§1–§13) and feature number (Feature 1–9). Requirements use "must" (mandatory) and "should" (expected unless a build prompt records a reason to deviate).

---

## 1. Project Overview

### 1.1 What it is

API Archaeologist is a local-first desktop application that reverse-engineers undocumented HTTP APIs from browser-exported HAR files. The user imports a `.har` file. The app analyses the captured traffic and produces:

- a list of discovered endpoints;
- grouped and normalized endpoint patterns;
- extracted query parameters, headers and request bodies;
- inferred JSON request and response schemas;
- OpenAPI 3.1 documentation (JSON and YAML);
- readable Markdown documentation.

### 1.2 Core principle

> **The app must distinguish facts observed in the traffic from assumptions inferred from them, and must never present an inference as confirmed API behaviour.**

Every piece of information the app shows or exports must be either an observed fact (it appears in the HAR) or an inference (the app derived it from observed facts). Inferences must be labelled as inferences and must carry the number of observations they rest on (Feature 7). A HAR file shows only what one browser session happened to send and receive; the app must never claim it shows what the API accepts, requires or guarantees.

### 1.3 Positioning

- A documentation and understanding tool. It reads a recorded capture and describes what the capture shows.
- It is not a traffic interceptor, crawler, API client, security scanner or testing tool (§10).
- It is fully offline, free to run, and needs no account, cloud service or LLM.

### 1.4 Target users

- Developers integrating with a service that has no published API documentation.
- Developers inheriting or maintaining a front end whose back-end API is undocumented.
- Technical writers and QA engineers who need a starting point for API documentation.
- Engineers who must document internal APIs without sending traffic to third-party services.

---

## 2. Product Goals

### 2.1 End-to-end workflow

The product supports one workflow, in seven steps:

1. **Import**: the user selects a `.har` file from the local file system.
2. **Validate**: the app checks the file is a readable HAR 1.2 document and reports a useful error if not (Feature 1).
3. **Extract**: the app extracts requests, responses and metadata from each entry, tolerating missing fields and malformed bodies (Feature 1, Feature 4, Feature 5).
4. **Group**: the app groups entries into endpoint candidates by host, method and conservatively normalized path (Feature 2).
5. **Infer**: the app infers parameter types and JSON schemas, attaching evidence to each inference (Feature 4, Feature 6, Feature 7).
6. **Present**: the app shows endpoints, parameters, bodies, schemas and evidence, with secrets redacted (Feature 3, Feature 7, §5, §6).
7. **Export**: the app writes OpenAPI 3.1 (JSON and YAML) and Markdown files to locations the user chooses (Feature 8, Feature 9).

### 2.2 Non-negotiable constraints

- The app must cost $0 to operate.
- The app must not call any paid API.
- The app must not depend on any LLM, locally or remotely.
- The app must not have a cloud backend.
- The app must not require or offer an account.
- The app must not collect telemetry, analytics or crash reports.
- HAR contents must never leave the machine. The app must make no network requests while running.
- The app must be fully usable offline.
- The app must follow the core principle in §1.2.

---

## 3. Technology Stack

| Layer | Technology | Role |
|---|---|---|
| Desktop shell | Tauri 2 | Native window, packaging, native file dialogs and file access |
| UI framework | React | User interface |
| Language | TypeScript | All application and analysis code |
| Build tool | Vite | Development server and front-end bundling |
| Styling | Tailwind CSS | UI styling |
| API description format | OpenAPI 3.1 | Export format (Feature 8) |
| Schema inference | Custom TypeScript engine | JSON schema inference (Feature 6) |
| YAML serialization | A maintained YAML library | `openapi.yaml` output (Feature 8) |

### 3.1 Architecture decision

- The analysis engine (HAR parsing, grouping, parameter extraction, body analysis, schema inference, redaction and export generation) must be written in TypeScript.
- Tauri must be used only as the application shell and for file access. Analysis logic must not live in the native (Rust) layer.
- The specific YAML library is chosen by the build prompts; it must be actively maintained and must not require network access.

---

## 4. Core Feature Requirements

### Feature 1: HAR Import

**Input format**

- The app must accept HAR 1.2 files (JSON with a top-level `log` object containing an `entries` array).
- The app should accept files declaring other `log.version` values if they have the HAR 1.2 structure, and must show a notice that the version was not 1.2.
- The user must select the file through a file picker. Dragging a file onto the window should also be supported.

**Fields to extract**

From each `entry.request`:

- `method`
- `url` (split into scheme, host, port, path and query string)
- `httpVersion`
- `headers` (name and value)
- `queryString` (name and value)
- `cookies`
- `postData` (`mimeType`, `text`, `params`)
- `headersSize`, `bodySize`

From each `entry.response`:

- `status`, `statusText`
- `httpVersion`
- `headers`
- `cookies`
- `content` (`size`, `mimeType`, `text`, `encoding`)
- `redirectURL`
- `headersSize`, `bodySize`

Metadata:

- `log.version`, `log.creator` (name and version), `log.browser` if present
- per entry: `startedDateTime`, `time`, `serverIPAddress` if present, `pageref` if present
- the entry's index in the file, so each fact can be traced back to its source entry

**Tolerance**

- A missing optional field must be treated as absent, not as an error.
- An entry missing a required field (`request`, `request.method` or `request.url`) must be skipped, counted, and reported as a skipped entry with its index and the reason. It must not stop the import.
- An entry whose `request.url` cannot be parsed as a URL must be skipped and reported the same way.
- An entry with no `response`, or a response with status `0`, must be kept and labelled as having no observed response.
- A body that declares a JSON content type but fails to parse must be kept as raw text and labelled "malformed JSON". It must not stop the import and must not produce a schema.
- Header name comparison must be case-insensitive.

**Invalid file**

- When the file is not valid JSON, is not a HAR document, or has no `log.entries` array, the app must show the "invalid HAR" empty state (§6) with a message that states:
  - which check failed (for example "not valid JSON", "missing `log` object", "missing `log.entries` array");
  - for JSON syntax errors, the line and column where parsing failed, when available;
  - what the user can do (for example, re-export the HAR from the browser's network panel).
- A HAR with a valid structure but zero entries must be accepted and must show the "no endpoints discovered" empty state.
- Files over the size limit in §5.4 must be rejected with a message naming the limit.

### Feature 2: Endpoint Discovery

**Grouping key**

- Entries must be grouped into endpoint candidates by the triple (host, method, normalized path).
- Host means hostname plus port. A non-default port makes a different host.
- Entries with different methods must never share an endpoint candidate.
- Entries with different hosts must never share an endpoint candidate.
- The query string must not be part of the grouping key.
- A trailing slash must be preserved; `/users` and `/users/` must be separate candidates.

**Conservative normalization**

A path segment may be replaced by a placeholder only when one of these rules applies:

- **N1 (UUID)**: the segment is a UUID (8-4-4-4-12 hexadecimal digits, any case). It must be normalized.
- **N2 (long integer)**: the segment consists only of decimal digits and has five or more digits. It must be normalized.
- **N3 (varying final integer)**: the segment is the last segment of the path, consists only of decimal digits, and at least two different values have been observed in that position among entries with the same host, the same method, and all other segments identical. It must be normalized.

All other segments must stay literal. In particular:

- segments that mix letters and digits (`v2`, `abc123`) must not be normalized;
- a numeric segment of four or fewer digits that is not the last segment, or that has only one observed value, must not be normalized.

The placeholder must be `{id}`. When one path contains several normalized segments, the placeholders must be named `{id}`, `{id2}`, `{id3}` from left to right so every path parameter name is unique.

Required behaviour:

```text
/users/12345                              → /users/{id}         (N2)
/users/3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b → /users/{id}         (N1)
/products/987654                          → /products/{id}      (N2)
GET /products/100 + GET /products/200     → GET /products/{id}  (N3)
/api/v2/users                             → /api/v2/users       (not normalized)
/products/2025/special                    → /products/2025/special (not normalized)
```

**Preservation and uncertainty**

- Every endpoint candidate must keep the list of original paths (and full original URLs) it was built from. The original paths must be visible in the endpoint detail (§6) and in the Markdown export (Feature 9).
- When it is uncertain whether two paths belong to the same endpoint, they must be kept as separate candidates.
- A normalized path segment must be labelled as inferred (Feature 7).

### Feature 3: Endpoint Explorer

**List rows**

Each row in the endpoint list must show:

- HTTP method;
- normalized path;
- host;
- request count (number of entries in the candidate);
- the distinct response status codes observed;
- whether the path was normalized (a visible marker, labelled as inferred).

**Search, filter and sort**

- Search must match the search text against the normalized path and the original paths, case-insensitively, and update the list as the user types.
- The user must be able to filter by one or more methods.
- The user must be able to filter by one or more hosts.
- The user must be able to sort by request count, descending and ascending. The default order should be request count descending.
- Search, filters and sort must combine; the list must show the number of endpoints matching out of the total.
- When nothing matches, the list must say so and offer a way to clear the search and filters.

### Feature 4: Parameter Extraction

**Locations**

The app must extract three kinds of parameters per endpoint candidate:

- **Path parameters**: one per normalized segment (Feature 2), with the original segment values as observed values.
- **Query parameters**: one per distinct query parameter name observed across the candidate's entries.
- **Header parameters**: one per distinct request header name observed (compared case-insensitively). HTTP/2 pseudo-headers (names starting with `:`) must not be reported as header parameters.

Examples:

```text
GET /users/123   (with GET /users/456 also observed)
  endpoint: GET /users/{id}
  path parameter: id
    observed values: "123", "456"
    inferred type: integer
```

```text
GET /products?category=electronics&page=2
  endpoint: GET /products
  query parameter: category
    observed values: "electronics"
    inferred type: string
  query parameter: page
    observed values: "2"
    inferred type: integer
```

**Required-ness**

- The app must never assume a header is required. Header parameters must never be marked required, in the UI or in exports.
- Query parameters must not be marked required. Being present in every observed request must be reported as "seen in all requests", not as "required".
- Path parameters are part of the path pattern and must be marked required in OpenAPI output because OpenAPI requires it; the UI must still label the parameter itself as inferred.

**Per-parameter information**

For every parameter the app must record and show:

- name (as observed; for headers, the first observed spelling);
- location (`path`, `query` or `header`);
- observed values (distinct values with how often each was seen; secrets redacted per §5);
- inferred type, using these rules: `integer` if every observed value is an integer literal; `number` if every value is numeric and at least one is not an integer; `boolean` if every value is `true` or `false` (case-insensitive); otherwise `string`;
- whether it was seen in all requests of the candidate;
- evidence count (number of entries in which it was observed).

A parameter with an empty value must be recorded with the empty string as an observed value.

### Feature 5: Request and Response Body Analysis

**JSON bodies**

- A body must be treated as JSON when its declared content type is `application/json` or ends in `+json` (parameters such as `charset` ignored).
- The app must handle every JSON value type: object, array, string, number (integer and non-integer), boolean and null, including a top-level value that is not an object.
- Parsed JSON bodies must be shown as formatted, read-only text with secrets redacted (§5).

**Non-JSON bodies**

- A body with any other content type must keep its declared content type and must be reported as "schema inference unavailable", with the content type and size shown.
- Text bodies (for example `text/plain`, `text/html`, `application/x-www-form-urlencoded`, `application/xml`) may be shown as plain text, size limits permitting (§5.4). They must never be rendered as HTML.
- A body with no declared content type must be reported as "schema inference unavailable" and must not be parsed as JSON.

**Binary bodies**

- A body whose HAR `content.encoding` is `base64`, or whose content type is an image, audio, video, font or `application/octet-stream` type, must be treated as binary.
- Binary bodies must never be parsed as JSON and must never be decoded for display. The app must show only the content type and size.

**Absent bodies**

- When a request or response has no body, the app must state "no body observed". It must not state that the endpoint does not accept or return a body.
- When the HAR omits `content.text` but reports a size greater than zero, the app must state that the body was not captured in the HAR.

### Feature 6: JSON Schema Inference

The engine must infer a JSON Schema (as used by OpenAPI 3.1) from the JSON bodies of an endpoint candidate, separately for request bodies and for response bodies of each status code.

**One-object example**

```json
{ "id": 42, "name": "Ada", "active": true, "score": 9.5, "manager": null }
```

```json
{
  "type": "object",
  "properties": {
    "id":      { "type": "integer" },
    "name":    { "type": "string" },
    "active":  { "type": "boolean" },
    "score":   { "type": "number" },
    "manager": { "type": "null" }
  },
  "required": ["id", "name", "active", "score", "manager"]
}
```

**Two-sample merge example**

Sample 1:

```json
{ "id": 1, "name": "Ada", "active": true }
```

Sample 2:

```json
{ "id": 2, "name": "Grace" }
```

Merged schema (`active` is missing from sample 2, so it is not required):

```json
{
  "type": "object",
  "properties": {
    "id":     { "type": "integer" },
    "name":   { "type": "string" },
    "active": { "type": "boolean" }
  },
  "required": ["id", "name"]
}
```

**Inference rules**

1. A JSON string must be inferred as `{ "type": "string" }`. No `format` must be inferred.
2. A JSON number with no fractional part must be inferred as `{ "type": "integer" }`.
3. A JSON number with a fractional part must be inferred as `{ "type": "number" }`.
4. A JSON boolean must be inferred as `{ "type": "boolean" }`.
5. A JSON null must be inferred as `{ "type": "null" }`.
6. A JSON object must be inferred as `{ "type": "object" }` with a `properties` entry for every observed property.
7. A JSON array must be inferred as `{ "type": "array" }` with an `items` schema merged from every observed element.
8. Nested objects and arrays must be inferred recursively with these same rules, at every depth up to the depth limit.
9. A property must be listed in `required` only when it is present in every observed sample of that object (a property present with value `null` counts as present).
10. A property missing from any observed sample must not be listed in `required`.
11. When a property or array element is observed with different types, the schema must use `oneOf` listing each observed type, without widening to a looser type. The one exception: when both integer and non-integer numbers are observed, the type must be `number`, because `integer` is a subset of `number` and `oneOf` would make every integer value ambiguous.
12. An array observed only as empty must be inferred as `{ "type": "array" }` with no `items` constraint. Empty samples must not constrain `items` when non-empty samples exist.

**Limits**

- Recursion must stop at a nesting depth of 32. Deeper values must be represented by an unconstrained schema `{}` and labelled "depth limit reached".
- At most 100 bodies per endpoint candidate, per direction and status code, must be used for inference. When more exist, the schema must state how many samples were used out of how many were observed.
- At most 1,000 array elements per array must be examined. When more exist, the schema must be labelled as built from a partial sample of that array.
- Reaching any limit must mark the affected schema "Uncertain" (Feature 7).

**What the engine must not infer**

- It must not infer relationships, references or foreign keys from property names (for example, it must not link `userId` to a `/users/{id}` endpoint).
- It must not infer `format`, `enum`, `pattern`, `minimum`, `maximum`, string lengths, defaults or descriptions.
- It must not infer `additionalProperties: false`.

### Feature 7: Evidence and Confidence

**Classification**

| Information | Classification |
|---|---|
| Host, method, original path, full original URL | Observed |
| Status codes, status text | Observed |
| Header names and values | Observed |
| Query parameter names and values | Observed |
| Request and response bodies, content types, sizes | Observed |
| Entry timing and metadata | Observed |
| Request count per endpoint | Observed |
| Normalized path pattern and path placeholders | Inferred |
| Grouping of entries into one endpoint candidate | Inferred |
| Parameter types | Inferred |
| "Seen in all requests" for a parameter | Observed (as a count over the capture) |
| JSON schemas, including `required` lists | Inferred |
| Server URLs listed in OpenAPI | Observed |

**Evidence**

- Every inference must show the number of observations it is based on (for example, "inferred from 14 samples").
- Every inference must let the user see the observed values or samples it was derived from.
- The app must not use arbitrary numeric confidence scores (for example percentages or 0–1 values).

**Indicators**

The app must use exactly these four indicators, and no others:

| Indicator | Applies to | Condition |
|---|---|---|
| Observed once | Observed facts | Seen in exactly one entry |
| Observed multiple times | Observed facts | Seen in two or more entries |
| Inferred from multiple samples | Inferences | Based on two or more samples, with no conflicts and no limits reached |
| Uncertain | Inferences | Based on one sample, or on conflicting types (`oneOf`), or a limit was reached, or the inference is otherwise ambiguous |

- Each indicator must be shown as text, not only as colour or an icon.
- The same indicators must appear in exports (Feature 8, Feature 9).

### Feature 8: OpenAPI Export

**Files**

- The app must export `openapi.json` and `openapi.yaml`, describing the same document.
- Each export covers one host. When the capture contains several hosts, the user must choose the host to export.
- Files must be written only to a location the user chooses through a save dialog.
- Both outputs must be valid OpenAPI 3.1 documents.

**Contents**

- `openapi: 3.1.0`.
- `info.title` naming the host and stating that the document was generated from observed traffic; `info.version` set to a fixed placeholder (for example `0.0.0-observed`) that is described as not coming from the API; `info.description` stating the core principle (§1.2), the source HAR file name and the number of entries analysed.
- `servers` built only from observed scheme, host and port combinations for that host.
- `paths` containing one operation per endpoint candidate for that host, keyed by the normalized path.
- Per operation: path, query and header parameters (Feature 4); request body when one was observed (Feature 5); responses for each observed status code, with a schema only when a JSON body was observed for that status code (Feature 6).
- An `x-archaeologist` extension on each operation, parameter and schema carrying the evidence indicator (Feature 7), the observation count, and whether the item is observed or inferred.
- Redacted values in place of secrets (§5).

Illustrative fragment:

```yaml
openapi: 3.1.0
info:
  title: api.example.com (generated from observed traffic)
  version: 0.0.0-observed
servers:
  - url: https://api.example.com
paths:
  /users/{id}:
    get:
      summary: GET /users/{id} (observed 2 times)
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: integer
          x-archaeologist:
            classification: inferred
            indicator: Inferred from multiple samples
            observations: 2
      responses:
        "200":
          description: Observed 2 times.
          content:
            application/json:
              schema:
                type: object
                properties:
                  id: { type: integer }
                  name: { type: string }
                required: [id, name]
                x-archaeologist:
                  classification: inferred
                  indicator: Inferred from multiple samples
                  observations: 2
```

**OpenAPI generation rules**

- Only observed hosts must be listed as servers.
- Authentication must not be invented. No `securitySchemes` or `security` must be generated. An observed `Authorization` header must be noted in the operation description as observed (value redacted).
- Endpoints must not be invented. Only endpoint candidates from the capture must appear.
- Response codes must not be invented. Only observed status codes must appear; `default` must not be added.
- Request bodies must not be invented. A `requestBody` must appear only when a request body was observed, and it must not be marked required.
- Response schemas must not be invented. A non-JSON or absent response body must not get a schema.
- Success must not be assumed. An operation with only error responses observed must list only those responses.
- Inferred information must be marked through `x-archaeologist` and in descriptions.
- Uncertainty must be preserved: "Uncertain" inferences and `oneOf` types must be exported as they are, not simplified.

### Feature 9: Markdown Documentation Export

- The app must export one Markdown document per host.
- Files must be written only to a location the user chooses through a save dialog.
- The document must make sense to a reader who has never used the app: it must explain at the top that it was generated from recorded browser traffic, what "observed" and "inferred" mean, and what the four indicators (Feature 7) mean.
- It must contain redacted values in place of secrets (§5).
- It must use this heading skeleton:

```markdown
# <host>

## Overview

## Base URLs

## Endpoints

### <METHOD> <normalized path>

#### Description

#### Path Parameters

#### Query Parameters

#### Request Headers

#### Request Body

#### Responses

#### Observed Examples
```

Section requirements:

- **Overview**: source file name, number of entries analysed, number of skipped entries, number of endpoints, and the observed-versus-inferred explanation.
- **Base URLs**: observed scheme, host and port combinations only.
- **Description**: a factual, template-generated summary (method, path, request count, status codes observed, whether the path was normalized). It must not contain invented purpose statements.
- **Path Parameters**, **Query Parameters**, **Request Headers**: a table with name, inferred type, observed values, seen in all requests, evidence count and indicator. Header rows must not say "required".
- **Request Body** and **Responses**: content type, schema (when inferred) as a code block, and indicator; "no body observed" or "schema inference unavailable" when applicable. Responses must be listed per observed status code.
- **Observed Examples**: the original paths and at least one redacted example request and response, in code blocks.
- Sections with nothing to show must state that nothing was observed rather than being omitted.

---

## 5. Privacy and Security

### 5.1 Local processing

- All parsing, analysis and export must run on the user's machine.
- The app must make no network requests. The app's content security policy must not allow outbound connections.
- The app must not store HAR contents anywhere other than in memory, except in export files the user explicitly saves.
- Fonts and other assets must be bundled with the app.

### 5.2 Redaction

- The values of these headers must be redacted before display or export, matched case-insensitively: `Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`.
- The values of parameters with these names must be redacted before display or export, matched case-insensitively against the whole name: `token`, `access_token`, `refresh_token`, `api_key`, `apikey`, `password`, `secret`, `session`.
- Name-based redaction must apply to query parameters (including inside displayed URLs), form-encoded body fields, JSON body properties at any depth, and request and response cookies.
- A redacted value must be replaced by the fixed text `[REDACTED]`. The name must remain visible.
- Redaction must be applied before values reach the UI and before exports are generated, so no code path displays or writes an unredacted secret by default.
- Schema inference may use the type of a redacted value but must not store or export its content.

### 5.3 Viewing original values

- The user must be able to view an original redacted value only through a deliberate action on that single value, labelled "Reveal original value".
- A revealed value must be hidden again when the user leaves the endpoint or closes the app. The reveal state must not be persisted.
- Secrets must never appear in exports by default. An export option to include original values must be off by default, must show a warning, and must reset to off after each export.

### 5.4 Untrusted input

All HAR content is untrusted.

- Captured content must never be executed, evaluated or rendered as HTML, Markdown, SVG or any other active format inside the app. It must be displayed as plain text only.
- URLs from the capture must not be clickable and must not be opened.
- The app must never replay, resend or modify a captured request.
- Size and depth limits:
  - HAR files larger than 500 MB must be rejected with a clear message.
  - Bodies larger than 10 MB must not be parsed or displayed; the app must show the size and state that the body is too large to analyse.
  - JSON nesting deeper than 64 levels must not be parsed; the body must be reported as too deeply nested, without crashing.
  - Schema inference limits are defined in Feature 6.
- Exceeding a limit must never crash the app or freeze the UI. Long-running analysis must not block the user interface.
- Strings from the capture that are written into exports must be escaped for the target format (JSON, YAML, Markdown) so captured content cannot change the document structure.

---

## 6. User Interface

### 6.1 Main layout

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Top bar: [Import HAR]  capture.har · 412 entries · 3 skipped  [Export ▾] │
├────────────────────────┬─────────────────────────────────────────────┤
│ Sidebar                │ Main panel                                  │
│ [ Search path…       ] │ GET  /users/{id}   api.example.com          │
│ Method: GET POST …     │ 14 requests · 200, 404 · path normalized    │
│ Host:   api.example…   │ ─────────────────────────────────────────── │
│ Sort: Requests ▾       │ Original paths │ Parameters │ Request body  │
│ 37 of 42 endpoints     │ Responses │ Evidence                         │
│ ────────────────────── │                                             │
│ GET  /users/{id}    14 │ (content of the selected tab)               │
│ POST /users          6 │                                             │
│ GET  /products       5 │                                             │
│ …                      │                                             │
└────────────────────────┴─────────────────────────────────────────────┘
```

### 6.2 Top bar

- Import action (file picker; drag and drop should also work).
- Current file name, number of entries analysed and number of skipped entries (opening a list of skipped entries with reasons).
- Export action offering OpenAPI JSON, OpenAPI YAML and Markdown, and host selection when several hosts exist.

### 6.3 Sidebar

- Search field, method filter, host filter and sort control (Feature 3).
- The count of matching endpoints out of the total.
- The endpoint list (Feature 3 row contents).

### 6.4 Main panel: endpoint detail

For the selected endpoint the main panel must show:

- method, normalized path, host, request count, observed status codes, and whether the path was normalized;
- the original paths and full URLs the endpoint was built from;
- parameters grouped by location, with the per-parameter information from Feature 4;
- request body: content type, formatted body or the applicable message (Feature 5), and the inferred schema;
- responses per observed status code: content type, formatted body or message, and the inferred schema;
- for every inference, its indicator, observation count and a way to see the underlying samples (Feature 7);
- redacted values with the "Reveal original value" action (§5.3).

### 6.5 General

- All features must be usable with the keyboard alone.
- Status, method and indicator information must not rely on colour alone.
- The UI must stay responsive while a file is analysed and must show progress for long imports.

### 6.6 Empty states

- **No HAR imported**: explains what a HAR file is, how to export one from a browser, and offers the import action.
- **Invalid HAR**: shows the specific failure from Feature 1 and offers to import another file.
- **No endpoints discovered**: states that the file was read but contained no usable entries, and lists skipped entries with reasons when there are any.
- **No JSON body**: states "no body observed", "schema inference unavailable" or "body not captured in the HAR", as applicable (Feature 5).
- **No schema inferred**: states why (no JSON samples, malformed JSON, or a limit was reached).
- **No endpoint selected**: prompts the user to choose an endpoint from the list.

---

## 7. Logical Modules

- **Import**: reads the file, validates the HAR structure, extracts entries and reports skipped entries (Feature 1).
- **Analysis**: groups entries and normalizes paths, extracts parameters, analyses bodies, infers schemas and attaches evidence (Features 2, 4, 5, 6, 7).
- **Redaction**: applies the rules in §5.2 and §5.3 to everything passed to the UI or to export.
- **Export**: generates OpenAPI JSON, OpenAPI YAML and Markdown from the analysis results (Features 8, 9).
- **UI**: presents the results and handles user interaction (Feature 3, §6).

File and folder layout is defined by the build prompts, not by this document.

---

## 8. Core Data Model

The interfaces below are a conceptual starting point only. The build prompts may refine, rename or extend them.

```ts
interface Capture {
  fileName: string;
  harVersion: string;
  creator?: { name: string; version: string };
  entries: Entry[];
  skippedEntries: { index: number; reason: string }[];
}

interface Entry {
  index: number;            // position in log.entries
  startedDateTime?: string;
  time?: number;
  serverIPAddress?: string;
  request: Request;
  response?: Response;      // absent when no response was observed
}

interface Request {
  method: string;
  url: string;
  scheme: string;
  host: string;             // hostname plus non-default port
  path: string;
  query: { name: string; value: string }[];
  headers: { name: string; value: string }[];
  cookies: { name: string; value: string }[];
  body?: Body;
}

interface Response {
  status: number;
  statusText: string;
  headers: { name: string; value: string }[];
  cookies: { name: string; value: string }[];
  body?: Body;
}

interface Body {
  mimeType?: string;
  size?: number;
  text?: string;
  encoding?: string;        // e.g. "base64"
  kind: "json" | "malformed-json" | "text" | "binary" | "not-captured" | "too-large";
}

interface EndpointCandidate {
  host: string;
  method: string;
  normalizedPath: string;
  originalPaths: string[];
  entryIndexes: number[];
  pathWasNormalized: boolean;
  parameters: InferredParameter[];
  requestSchema?: JsonSchema;
  responseSchemas: Record<number, JsonSchema | undefined>;
}

type Indicator =
  | "Observed once"
  | "Observed multiple times"
  | "Inferred from multiple samples"
  | "Uncertain";

interface InferredParameter {
  name: string;
  location: "path" | "query" | "header";
  observedValues: { value: string; count: number; redacted: boolean }[];
  inferredType: "string" | "integer" | "number" | "boolean";
  seenInAllRequests: boolean;
  evidenceCount: number;
  indicator: Indicator;
}

interface JsonSchema {
  type?: "string" | "integer" | "number" | "boolean" | "null" | "object" | "array";
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  oneOf?: JsonSchema[];
  evidence: { samples: number; indicator: Indicator; limitReached?: string };
}
```

---

## 9. Testing Requirements

### 9.1 HAR import

- A valid HAR 1.2 file with multiple entries imports and extracts every field listed in Feature 1.
- A file that is not valid JSON produces the "invalid HAR" state with the failing line and column.
- A JSON file without `log` or without `log.entries` produces the "invalid HAR" state naming the missing part.
- A HAR with zero entries produces the "no endpoints discovered" state.
- Entries missing optional fields import without errors.
- Entries missing `request`, `request.method` or `request.url`, or with an unparseable URL, are skipped and reported with index and reason.
- An entry with no response is kept and labelled as having no observed response.
- A JSON-typed body that fails to parse is kept, labelled "malformed JSON" and produces no schema.
- A file above the size limit is rejected with a message naming the limit.

### 9.2 Endpoint grouping

- Every normalization example in Feature 2 produces exactly the listed result.
- Requests with the same path and different methods form separate candidates.
- Requests with the same path on different hosts, or on the same hostname with different ports, form separate candidates.
- Query strings do not affect grouping.
- `/users` and `/users/` form separate candidates.
- A path with two normalized segments uses `{id}` and `{id2}`.
- Every candidate keeps all of its original paths.
- Search, method filter, host filter and request-count sort return the expected endpoints, alone and combined.

### 9.3 Schema inference

- Each of the 12 rules in Feature 6 has at least one test.
- The one-object and two-sample examples in Feature 6 produce exactly the listed schemas.
- Integer plus non-integer numbers produce `number`; string plus integer produce `oneOf`.
- A property with value `null` in one sample counts as present for `required`.
- The depth, sample-count and array-element limits stop inference, label the result and mark it "Uncertain".
- Property names such as `userId` produce no references or relationships.
- Binary and non-JSON bodies are never parsed as JSON and report "schema inference unavailable".
- Each indicator in Feature 7 is assigned under exactly its stated condition.

### 9.4 Redaction

- Each header and parameter name in §5.2 is redacted in every case variant (for example `authorization`, `AUTHORIZATION`).
- Redaction applies to query strings, displayed URLs, form fields, nested JSON properties and cookies.
- Names that only contain a listed word (for example `tokenizer`) are not redacted.
- No exported file contains a redacted value by default.
- "Reveal original value" shows only the selected value and the state is not persisted.
- The include-original-values export option is off by default and resets after each export.

### 9.5 Export

- `openapi.json` and `openapi.yaml` for the same host describe the same document and both validate as OpenAPI 3.1.
- Exports contain only observed hosts, endpoints and status codes, no `securitySchemes`, no `default` response and no invented request bodies or response schemas.
- Inferred items carry `x-archaeologist` with classification, indicator and observation count.
- The Markdown export follows the heading skeleton in Feature 9 and states "nothing observed" for empty sections.
- Captured strings containing YAML, JSON or Markdown control characters do not change the structure of the exported documents.
- A capture with several hosts requires a host choice and exports only that host.

### 9.6 Reliability

- A HAR containing malformed entries, malformed JSON bodies, binary bodies, very large bodies and deeply nested JSON imports without crashing.
- A HAR near the file size limit imports without freezing the UI.
- Captured HTML or script content is displayed as text and never executed.
- The app makes no network requests during import, analysis, display or export.
- The app works with networking disabled.

---

## 10. Explicitly Out of Scope

The following must not be built:

- live crawling;
- browser instrumentation;
- request replay;
- authentication bypass;
- fuzzing;
- vulnerability scanning;
- GraphQL introspection;
- WebSocket analysis;
- gRPC;
- pagination discovery;
- relationship detection;
- AI-generated descriptions;
- cloud sync;
- collaboration;
- hosted documentation;
- version comparison.

---

## 11. Schedule

The schedule is defined by the build prompts, not by this document.

---

## 12. Definition of Done

- [ ] The app launches as a desktop application.
- [ ] The user can import a `.har` file.
- [ ] Invalid files are rejected with a useful error.
- [ ] Requests, responses and metadata are extracted per Feature 1.
- [ ] Entries are grouped by host, method and conservatively normalized path per Feature 2.
- [ ] Original paths are preserved and visible for every endpoint.
- [ ] Endpoints can be searched by path, filtered by method and host, and sorted by request count.
- [ ] Each endpoint can be inspected in a detail view.
- [ ] Path, query and header parameters are extracted per Feature 4.
- [ ] Request and response bodies can be inspected per Feature 5.
- [ ] JSON schemas are inferred per the 12 rules in Feature 6.
- [ ] Every item is labelled as observed or inferred with the Feature 7 indicators.
- [ ] Secrets are redacted by default in the UI and in exports.
- [ ] OpenAPI 3.1 JSON export works and validates.
- [ ] OpenAPI 3.1 YAML export works and validates.
- [ ] Markdown export works and follows the Feature 9 skeleton.
- [ ] Malformed entries do not crash the app.
- [ ] No paid service, cloud service, LLM or network access is used.
- [ ] A README explains what the app does, how to export a HAR, how to install and run the app, and the observed-versus-inferred principle.

---

## 13. Build Workflow

The build workflow is defined by the build prompts; this document defines product behaviour only.
