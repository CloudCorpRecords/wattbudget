# BUILD REPORT — wattbudget

Clean-room rebuild of `com.kwhmate/calculators` v1.0.0
(remote-only MCP server at `https://kwhmate.com/api/mcp`),
built 2026-10-28 as a forwarding client. Package:
`@reneturcios/wattbudget` 0.1.0, registry name
`io.github.CloudCorpRecords/wattbudget`.

## Surface built

**Full surface: all 19 captured tools built**, none omitted.

| Tool | Required fields as served |
|------|---------------------------|
| `kr_electricity` | `kwh` |
| `kr_led_savings` | *(explicit `"required": []`, served verbatim)* |
| `tw_electricity` | `kwh` |
| `tw_led_savings` | *(explicit `"required": []`, served verbatim)* |
| `ph_meralco` | `kwh` |
| `ph_led_savings` | *(explicit `"required": []`, served verbatim)* |
| `jp_electricity` | `kwh` |
| `jp_led_savings` | *(explicit `"required": []`, served verbatim)* |
| `seoul_taxi` | `km` |
| `busan_taxi` | `km` |
| `korea_tax_refund` | `amounts` |
| `suneung_score` | *(explicit `"required": []`, served verbatim)* |
| `naesin_grade` | `rank`, `students` |
| `gpa_converter` | `score` |
| `student_loan` | *(explicit `"required": []`, served verbatim)* |
| `education_tax_credit` | `items` |
| `gap_investment` | `price`, `jeonse` |
| `report_reward` | `amount` |
| `travel_budget` | *(explicit `"required": []`, served verbatim)* |

Each served tool carries exactly the keys `name`, `title`,
`description`, `inputSchema`, exactly as captured. No
inputSchema carries a `$schema` marker or
`additionalProperties` — none was captured, none was
invented. Every tool is a compute-only estimator over
caller-supplied figures (electricity bills and LED
savings; Seoul/Busan taxi fares; tourist VAT refund;
CSAT/grade/GPA conversions; a student loan REPAYMENT
schedule estimator — not a loan application, nothing is
submitted or originated; an education tax-credit
estimate; a gap-investment cash-needed estimate — not a
trade or purchase; a report-reward estimate; a domestic
travel budget). Nothing is sent, booked, bought or
submitted by any tool. The tool literals were generated
programmatically from
`harness/fixtures/kwhmate-tools-original.json` by the
script at `/tmp/laneb7-wattbudget-scratch/gen.py` (parse
+ re-serialise, spliced into `src/forward.ts` between
the TOOL_DEFS_GENERATED markers) — never retyped — and
the generator's round-trip check confirmed the spliced
block deep-equals the fixture's 19 tool objects, in
order. Tools are registered via the MCP SDK low-level
Server API (`ListToolsRequestSchema` /
`CallToolRequestSchema` handlers), not McpServer+zod.

## Fixture conflicts

**None.** The spec and the fixture agree on the tools'
names, titles, descriptions, the `required` arrays
(`kwh` / `km` / `amounts` / `rank`+`students` / `score` /
`items` / `price`+`jeonse` / `amount`, and the explicit
empty `"required": []` on the seven tools listed above),
and the property shapes.

## Labelled reconstructions (from the spec's Wire section)

- Upstream endpoint pinned: `https://kwhmate.com/api/mcp`.
- Env override `KWHMATE_MCP_URL` — labelled reconstruction.
- The registry record declares NO headers on the remote:
  no auth header is ever sent, under any environment.
  Tests assert that no `Authorization` header (and no
  `X-API-Key` header) is sent with an empty environment,
  with a `KWHMATE_API_KEY`-style variable present, and
  with `AUTHORIZATION` / `API_KEY` / `KWHMATE_TOKEN`
  variables present.
- Error rendering `wattbudget error:` text for upstream
  failures — labelled reconstruction.
- Upstream results pass through verbatim, including
  `isError` and extra fields. tools/call is forwarded as
  streamable-HTTP JSON-RPC: initialize (protocolVersion
  `2025-03-26`) → notifications/initialized → tools/call,
  honouring `Mcp-Session-Id` when issued; plain-JSON and
  SSE replies are both parsed. The forwarding core takes
  an injectable fetch; tests stub the upstream — no live
  network calls in tests, and no live call is claimed
  beyond the coordinator's tools/list capture.

## Deviations

**None.** The lockfile, build, test suite and parity run
all completed in this builder session by the prescribed
routes (see Lockfile and Verification); no write-guard
workaround was needed.

## Lockfile

Generated CLEAN Route 3 from birth, in the clean build
dir (no `node_modules`, no pre-existing lockfile):

1. `npm install --package-lock-only --ignore-scripts --offline`
   → success. Parses as JSON; `name` ==
   `@reneturcios/wattbudget`; exactly **128** package
   entries; sha256
   `e317d6275018fdb4774ee4ecacb3087a87df63fb619b3341cd0a6b0a50c19898`.
2. `npm ci --ignore-scripts --offline` → success; lockfile
   sha256 re-verified **unchanged** afterwards.

## server.json

- Description exactly: "Electricity, taxi, tax and study calculators for Korea, Taiwan, the Philippines and Japan." — **90 characters**.
- npm package entry carries `"version": "0.1.0"`; the OCI
  entry (`ghcr.io/cloudcorprecords/wattbudget:0.1.0`)
  carries **no** `version` field. Both entries carry
  packageArguments `[{type: positional, value: mcp}]` and
  transport stdio. Dockerfile (node:20-alpine, both
  stages) carries the label
  `io.modelcontextprotocol.server.name="io.github.CloudCorpRecords/wattbudget"`.
  Container workflow `IMAGE` is
  `ghcr.io/cloudcorprecords/wattbudget` and its smoke test
  asserts the server name `wattbudget`.

## Verification (run 2026-10-28, builder session)

1. `tsc --noEmit` (direct `node_modules/.bin/tsc`) → exit 0.
2. `tsc` build → exit 0; `node dist/cli.js --version` →
   `0.1.0`.
3. Full test suite (`tsx --test test/*.test.ts`) →
   **69 tests, 69 pass, 0 fail** (registration-integrity
   suite deep-equals the served tools/list against the
   fixture's 19 tools, in order, including a per-tool
   required-array table and the explicit empty
   `"required": []` arrays served verbatim; an
   in-memory-transport MCP `tools/list` deep-equals the
   fixture; plus session handling/reuse, env override, the
   no-Authorization-header assertions under every
   environment, verbatim argument forwarding and result
   pass-through including upstream isError, SSE parsing,
   error rendering, MCP-layer validation, and CLI
   behaviour).
4. Parity (harness, tools-file mode):
   `python3 /home/hatch/workspace/mcp-rebuild-100/harness/parity.py --original /home/hatch/workspace/mcp-rebuild-100/harness/fixtures/kwhmate-tools-original.json --rebuild "stdio:node /home/hatch/workspace/mcp-rebuild-100/builds/wattbudget/dist/cli.js mcp" --out /home/hatch/workspace/mcp-rebuild-100/builds/wattbudget/parity-out`
   → **verdict PASS, parity 100.0** (19/19 identical,
   0 missing, 0 extra, no schema diffs, no errors).
   Output in `parity-out/`.
