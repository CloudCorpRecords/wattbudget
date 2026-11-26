import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import {
  WattbudgetClient,
  callTool,
  createClient,
  DEFAULT_ENDPOINT_URL,
  isKnownTool,
  parseRpcBody,
  PROTOCOL_VERSION,
  TOOL_DEFS,
  TOOL_NAMES,
  VERSION,
} from "../src/forward.js";
import { createServer, handleCallTool } from "../src/mcp.js";
import type {
  FetchFn,
  FetchResponseLike,
  ToolDef,
  ToolResult,
} from "../src/types.js";

/**
 * Every test runs against a stubbed JSON-RPC upstream that
 * implements the streamable-HTTP session flow
 * (initialize -> notifications/initialized -> tools/call):
 * no live network, and the real kwhmate endpoint is never
 * contacted.
 */

const FIXTURE_URL = new URL(
  "../../../harness/fixtures/kwhmate-tools-original.json",
  import.meta.url,
);
const FIXTURE_AVAILABLE = existsSync(FIXTURE_URL);
const fixture = (
  FIXTURE_AVAILABLE
    ? JSON.parse(readFileSync(FIXTURE_URL, "utf-8"))
    : { tools: [] }
) as {
  tools: ToolDef[];
};
/**
 * Ruling 1 (extended fleet-wide, Rene 2026-11-15): the registration
 * comparison strips `description` fields recursively on both sides, so
 * truthful parameter descriptions added under the ruling do not break
 * the deep-equal against the captured fixture; everything else is
 * compared exactly as before.
 */
function stripDescriptions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripDescriptions);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "description") continue;
      out[k] = stripDescriptions(v);
    }
    return out;
  }
  return value;
}

/**
 * Publish-survival guard (Wave 29 P1 preflight, proven Wave 24 pattern):
 * the parity fixture lives in the build harness, outside the published
 * repo tree, so fixture-dependent tests skip cleanly when it is absent;
 * with the fixture present they run in full, with no skips.
 */
function skipWithoutFixture(t: {
  skip: (message: string) => void;
}): boolean {
  if (FIXTURE_AVAILABLE) return false;
  t.skip("parity fixture lives in the build harness, not the repo tree");
  return true;
}


const KR_ELEC = "kr_electricity";
const KR_LED = "kr_led_savings";
const TW_ELEC = "tw_electricity";
const TW_LED = "tw_led_savings";
const PH_MERALCO = "ph_meralco";
const PH_LED = "ph_led_savings";
const JP_ELEC = "jp_electricity";
const JP_LED = "jp_led_savings";
const SEOUL_TAXI = "seoul_taxi";
const BUSAN_TAXI = "busan_taxi";
const TAX_REFUND = "korea_tax_refund";
const SUNEUNG = "suneung_score";
const NAESIN = "naesin_grade";
const GPA = "gpa_converter";
const LOAN = "student_loan";
const TAX_CREDIT = "education_tax_credit";
const GAP = "gap_investment";
const REWARD = "report_reward";
const TRAVEL = "travel_budget";

const ALL_TOOLS = [
  KR_ELEC,
  KR_LED,
  TW_ELEC,
  TW_LED,
  PH_MERALCO,
  PH_LED,
  JP_ELEC,
  JP_LED,
  SEOUL_TAXI,
  BUSAN_TAXI,
  TAX_REFUND,
  SUNEUNG,
  NAESIN,
  GPA,
  LOAN,
  TAX_CREDIT,
  GAP,
  REWARD,
  TRAVEL,
];

const SAMPLE_RESULT = {
  content: [
    { type: "text", text: "{\"bill_krw\":41230,\"kwh\":300}" },
  ],
  structuredContent: { bill_krw: 41230, kwh: 300 },
};

const SAMPLE_ARGS = { kwh: 300 };

interface Captured {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

interface FakeOptions {
  callResult?: Record<string, unknown>;
  callBodyText?: string;
  callError?: Record<string, unknown>;
  callStatus?: number;
  initError?: Record<string, unknown>;
  throwOn?: "initialize" | "tools/call";
  sessionId?: string | null;
  hangOnCall?: boolean;
  sse?: boolean;
}

function makeResponse(
  status: number,
  bodyText: string,
  headers: Record<string, string> = {},
): FetchResponseLike {
  const lowered = new Map(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => lowered.get(name.toLowerCase()) ?? null },
    text: async () => bodyText,
  };
}

function jsonResponse(
  status: number,
  payload: unknown,
  headers: Record<string, string> = {},
) {
  return makeResponse(status, JSON.stringify(payload), headers);
}

function makeUpstream(options: FakeOptions = {}): {
  fetchFn: FetchFn;
  calls: Captured[];
} {
  const calls: Captured[] = [];
  const fetchFn: FetchFn = async (url, init) => {
    const body = JSON.parse(init?.body ?? "{}") as Record<string, unknown>;
    calls.push({ url, headers: init?.headers ?? {}, body });
    const method = body.method as string;
    if (options.throwOn === method) throw new Error("socket hang up");
    if (method === "initialize") {
      if (options.initError !== undefined) {
        return jsonResponse(200, {
          jsonrpc: "2.0",
          id: body.id,
          error: options.initError,
        });
      }
      const headers: Record<string, string> = {};
      const sessionId =
        options.sessionId === undefined ? "sess-abc" : options.sessionId;
      if (sessionId !== null) headers["mcp-session-id"] = sessionId;
      return jsonResponse(
        200,
        {
          jsonrpc: "2.0",
          id: body.id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {},
            serverInfo: { name: "kwhmate", version: "1.0.0" },
          },
        },
        headers,
      );
    }
    if (method === "notifications/initialized") {
      return makeResponse(202, "");
    }
    if (method === "tools/call") {
      if (options.hangOnCall) {
        return new Promise<FetchResponseLike>((_resolve, reject) => {
          const signal = init?.signal;
          if (signal) {
            if (signal.aborted) {
              reject(new Error("aborted"));
              return;
            }
            signal.addEventListener("abort", () => reject(new Error("aborted")));
          }
        });
      }
      if (options.callBodyText !== undefined) {
        return makeResponse(options.callStatus ?? 200, options.callBodyText);
      }
      if (options.callError !== undefined) {
        return jsonResponse(200, {
          jsonrpc: "2.0",
          id: body.id,
          error: options.callError,
        });
      }
      const result = options.callResult ?? SAMPLE_RESULT;
      const payload = { jsonrpc: "2.0", id: body.id, result };
      if (options.sse) {
        return makeResponse(
          200,
          `event: message\ndata: ${JSON.stringify(payload)}\n\n`,
        );
      }
      return jsonResponse(options.callStatus ?? 200, payload);
    }
    return jsonResponse(200, {});
  };
  return { fetchFn, calls };
}

function stubClient(options: FakeOptions = {}, extra: Record<string, unknown> = {}) {
  const upstream = makeUpstream(options);
  const c = new WattbudgetClient({
    fetchFn: upstream.fetchFn,
    env: {},
    ...extra,
  });
  return { client: c, calls: upstream.calls };
}

function textOf(result: ToolResult): string {
  const content = result.content as Array<{ type: string; text: string }>;
  return content[0].text;
}

function methods(calls: Captured[]): string[] {
  return calls.map((c) => c.body.method as string);
}

function schemaOf(tool: ToolDef): Record<string, any> {
  return tool.inputSchema as Record<string, any>;
}

function defOf(name: string): ToolDef {
  const def = TOOL_DEFS.find((t) => t.name === name);
  assert.ok(def !== undefined, `missing tool def ${name}`);
  return def;
}

/* CLI helpers. */

const CLI_ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI_PATH = fileURLToPath(new URL("../src/cli.ts", import.meta.url));

function runCli(args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", CLI_PATH, ...args], {
    cwd: CLI_ROOT,
    encoding: "utf8",
    timeout: 30000,
  });
}

/* MCP client over an in-memory transport, for tools/list and
 * tools/call assertions at the MCP layer itself. */
async function withMcpClient<T>(
  upstream: { fetchFn: FetchFn },
  fn: (client: Client) => Promise<T>,
): Promise<T> {
  const server = createServer({ fetchFn: upstream.fetchFn, env: {} });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client(
    { name: "wattbudget-test", version: "0.0.0" },
    { capabilities: {} },
  );
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

/* ------------------------------------------------------------------ */

describe("registration integrity (captured surface)", () => {
  it("serves exactly the fixture's 19 tools, deep-equal, in order", (t) => {
    if (skipWithoutFixture(t)) return;
    assert.equal(fixture.tools.length, 19);
    assert.deepEqual(stripDescriptions(TOOL_DEFS), stripDescriptions(fixture.tools));
  });

  it("serves the 19 tool names in fixture order", () => {
    assert.deepEqual(TOOL_NAMES, ALL_TOOLS);
  });

  it("carries exactly the fixture's keys on every tool", (t) => {
    if (skipWithoutFixture(t)) return;
    for (let i = 0; i < TOOL_DEFS.length; i++) {
      assert.deepEqual(
        Object.keys(TOOL_DEFS[i]).sort(),
        Object.keys(fixture.tools[i]).sort(),
      );
      assert.deepEqual(Object.keys(TOOL_DEFS[i]).sort(), [
        "description",
        "inputSchema",
        "name",
        "title",
      ]);
    }
  });

  it("carries the fixture's titles verbatim", (t) => {
    if (skipWithoutFixture(t)) return;
    for (let i = 0; i < TOOL_DEFS.length; i++) {
      assert.equal(TOOL_DEFS[i].title, fixture.tools[i].title);
    }
    assert.equal(
      defOf(KR_ELEC).title,
      "Korea household electricity bill (KEPCO residential low-voltage, progressive tiers)",
    );
    assert.match(defOf(SUNEUNG).title ?? "", /수능/);
    assert.match(defOf(TRAVEL).title ?? "", /국내 여행 예산/);
  });

  it("carries the fixture's descriptions verbatim", (t) => {
    if (skipWithoutFixture(t)) return;
    for (let i = 0; i < TOOL_DEFS.length; i++) {
      assert.equal(TOOL_DEFS[i].description, fixture.tools[i].description);
    }
    assert.match(defOf(KR_ELEC).description, /KEPCO residential low-voltage/);
    assert.match(defOf(PH_MERALCO).description, /Meralco rate announcement/);
    assert.match(defOf(SEOUL_TAXI).description, /Seoul Metropolitan Government/);
    assert.match(
      defOf(TAX_CREDIT).description,
      /Returns an estimate with the source and page URL/,
    );
  });

  it("carries the required array exactly as captured on each tool", () => {
    const expected: Record<string, string[]> = {
      [KR_ELEC]: ["kwh"],
      [KR_LED]: [],
      [TW_ELEC]: ["kwh"],
      [TW_LED]: [],
      [PH_MERALCO]: ["kwh"],
      [PH_LED]: [],
      [JP_ELEC]: ["kwh"],
      [JP_LED]: [],
      [SEOUL_TAXI]: ["km"],
      [BUSAN_TAXI]: ["km"],
      [TAX_REFUND]: ["amounts"],
      [SUNEUNG]: [],
      [NAESIN]: ["rank", "students"],
      [GPA]: ["score"],
      [LOAN]: [],
      [TAX_CREDIT]: ["items"],
      [GAP]: ["price", "jeonse"],
      [REWARD]: ["amount"],
      [TRAVEL]: [],
    };
    for (const name of ALL_TOOLS) {
      assert.equal("required" in schemaOf(defOf(name)), true, name);
      assert.deepEqual(schemaOf(defOf(name)).required, expected[name], name);
    }
  });

  it("serves the explicit empty required arrays verbatim (not omitted, not undefined)", () => {
    for (const name of [KR_LED, TW_LED, PH_LED, JP_LED, SUNEUNG, LOAN, TRAVEL]) {
      const required = schemaOf(defOf(name)).required;
      assert.ok(Array.isArray(required), name);
      assert.equal(required.length, 0, name);
    }
  });

  it("carries type object on every inputSchema and no $schema marker (none was captured)", () => {
    for (const tool of TOOL_DEFS) {
      assert.equal(schemaOf(tool).type, "object");
      assert.equal("$schema" in schemaOf(tool), false);
    }
  });

  it("carries every fixture property, in order, for every tool", (t) => {
    if (skipWithoutFixture(t)) return;
    for (let i = 0; i < TOOL_DEFS.length; i++) {
      const served = Object.keys(schemaOf(TOOL_DEFS[i]).properties);
      const expected = Object.keys(schemaOf(fixture.tools[i]).properties);
      assert.deepEqual(served, expected);
    }
  });

  it("no tool carries additionalProperties (none was captured)", () => {
    for (const tool of TOOL_DEFS) {
      assert.equal("additionalProperties" in schemaOf(tool), false);
    }
  });

  it("carries the captured kr_electricity kwh and season properties", () => {
    const props = schemaOf(defOf(KR_ELEC)).properties;
    assert.deepEqual(Object.keys(props), ["kwh", "season"]);
    assert.equal(props.kwh.type, "number");
    assert.equal(props.kwh.minimum, 0);
    assert.equal(props.kwh.maximum, 100000);
    assert.equal(props.kwh.default, 300);
    assert.equal(props.kwh.description, "Monthly usage in kWh");
    assert.deepEqual(props.season.enum, ["normal", "summer"]);
    assert.equal(props.season.default, "normal");
  });

  it("carries the captured jp_electricity amperes enum and fuel adjustment default", () => {
    const props = schemaOf(defOf(JP_ELEC)).properties;
    assert.deepEqual(props.amperes.enum, [10, 15, 20, 30, 40, 50, 60]);
    assert.equal(props.amperes.default, 30);
    assert.equal(props.fuel_adjustment.default, -9.3);
    assert.equal(props.fuel_adjustment.minimum, -100);
  });

  it("carries the captured korea_tax_refund amounts array shape", () => {
    const props = schemaOf(defOf(TAX_REFUND)).properties;
    assert.equal(props.amounts.type, "array");
    assert.equal(props.amounts.maxItems, 50);
    assert.equal(props.amounts.items.type, "number");
    assert.equal(props.amounts.items.maximum, 1000000000);
    assert.deepEqual(props.store.enum, ["instant", "regular"]);
  });

  it("carries the captured gpa_converter scale enums as numbers", () => {
    const props = schemaOf(defOf(GPA)).properties;
    assert.deepEqual(props.from_scale.enum, [4.5, 4.3, 4]);
    assert.deepEqual(props.to_scale.enum, [4.5, 4.3, 4]);
    assert.equal(props.score.maximum, 4.5);
  });

  it("carries the captured education_tax_credit nested item schema", () => {
    const items = schemaOf(defOf(TAX_CREDIT)).properties.items;
    assert.equal(items.type, "array");
    assert.equal(items.maxItems, 30);
    assert.deepEqual(items.items.required, ["kind", "spend"]);
    assert.deepEqual(items.items.properties.kind.enum, [
      "self",
      "preschool",
      "school",
      "college",
      "disabled",
    ]);
  });

  it("carries the captured travel_budget Korean city enums", () => {
    const props = schemaOf(defOf(TRAVEL)).properties;
    assert.equal(props.from.default, "서울");
    assert.equal(props.to.default, "부산");
    assert.ok(props.from.enum.includes("대전"));
    assert.ok(props.to.enum.includes("제주"));
    assert.deepEqual(props.mode.enum, ["ktx", "bus", "car", "other"]);
  });

  it("carries the captured naesin_grade rank and students as integers", () => {
    const props = schemaOf(defOf(NAESIN)).properties;
    assert.equal(props.rank.type, "integer");
    assert.equal(props.rank.minimum, 1);
    assert.equal(props.students.type, "integer");
    assert.deepEqual(props.system.enum, ["five", "nine"]);
  });

  it("isKnownTool recognises all 19 built tools and rejects others", () => {
    for (const name of ALL_TOOLS) assert.equal(isKnownTool(name), true);
    assert.equal(isKnownTool("electricity"), false);
    assert.equal(isKnownTool("kr_electricity_bill"), false);
    assert.equal(isKnownTool(""), false);
  });
});

/* ------------------------------------------------------------------ */

describe("session establishment and reuse", () => {
  it("runs initialize, notifications/initialized, then tools/call in order", async () => {
    const { client: c, calls } = stubClient();
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, undefined);
    assert.deepEqual(methods(calls), [
      "initialize",
      "notifications/initialized",
      "tools/call",
    ]);
    assert.ok(calls.every((call) => call.url === DEFAULT_ENDPOINT_URL));
    assert.equal(DEFAULT_ENDPOINT_URL, "https://kwhmate.com/api/mcp");
    for (const call of calls) {
      assert.equal(call.headers["Content-Type"], "application/json");
      assert.equal(call.headers["Accept"], "application/json, text/event-stream");
    }
    assert.equal(calls[0].headers["Mcp-Session-Id"], undefined);
    assert.equal(calls[1].headers["Mcp-Session-Id"], "sess-abc");
    assert.equal(calls[2].headers["Mcp-Session-Id"], "sess-abc");
  });

  it("sends clientInfo name wattbudget and the pinned protocol version on initialize", async () => {
    const { client: c, calls } = stubClient();
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    const initParams = calls[0].body.params as Record<string, unknown>;
    assert.equal(initParams.protocolVersion, PROTOCOL_VERSION);
    assert.equal(PROTOCOL_VERSION, "2025-03-26");
    assert.deepEqual(initParams.capabilities, {});
    assert.deepEqual(initParams.clientInfo, { name: "wattbudget", version: VERSION });
  });

  it("establishes the session lazily once and reuses it on later calls", async () => {
    const { client: c, calls } = stubClient();
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    await c.callTool(TRAVEL, {});
    assert.deepEqual(methods(calls), [
      "initialize",
      "notifications/initialized",
      "tools/call",
      "tools/call",
    ]);
    assert.equal(calls[3].headers["Mcp-Session-Id"], "sess-abc");
    assert.notEqual(calls[2].body.id, calls[3].body.id);
  });

  it("sends no session header when the upstream issues none", async () => {
    const { client: c, calls } = stubClient({ sessionId: null });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, undefined);
    assert.ok(calls.every((call) => call.headers["Mcp-Session-Id"] === undefined));
  });

  it("honours the KWHMATE_MCP_URL env override", async () => {
    const upstream = makeUpstream();
    const c = new WattbudgetClient({
      fetchFn: upstream.fetchFn,
      env: { KWHMATE_MCP_URL: "https://staging.example.com/api/mcp" },
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(
      upstream.calls.every((call) => call.url === "https://staging.example.com/api/mcp"),
    );
  });

  it("honours an explicit url override over the default endpoint", async () => {
    const upstream = makeUpstream();
    const c = createClient({
      fetchFn: upstream.fetchFn,
      env: {},
      url: "https://alt.example.com/mcp",
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(upstream.calls.every((call) => call.url === "https://alt.example.com/mcp"));
  });

  it("prefers an explicit url override over the env override", async () => {
    const upstream = makeUpstream();
    const c = createClient({
      fetchFn: upstream.fetchFn,
      env: { KWHMATE_MCP_URL: "https://env.example.com/mcp" },
      url: "https://explicit.example.com/mcp",
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(
      upstream.calls.every((call) => call.url === "https://explicit.example.com/mcp"),
    );
  });

  it("falls back to the pinned endpoint when the env override is blank", async () => {
    const upstream = makeUpstream();
    const c = new WattbudgetClient({
      fetchFn: upstream.fetchFn,
      env: { KWHMATE_MCP_URL: "   " },
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(upstream.calls.every((call) => call.url === DEFAULT_ENDPOINT_URL));
  });
});

/* ------------------------------------------------------------------ */

describe("no auth header is ever sent (record declares NO headers)", () => {
  it("sends no Authorization header when the environment is empty", async () => {
    const { client: c, calls } = stubClient();
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(calls.length, 3);
    assert.ok(calls.every((call) => call.headers["Authorization"] === undefined));
  });

  it("sends no Authorization header even when a KWHMATE_API_KEY-style env var is present", async () => {
    const upstream = makeUpstream();
    const c = new WattbudgetClient({
      fetchFn: upstream.fetchFn,
      env: { KWHMATE_API_KEY: "some-key-42" },
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(
      upstream.calls.every((call) => call.headers["Authorization"] === undefined),
    );
  });

  it("sends no Authorization header even when AUTHORIZATION / API_KEY env vars are present", async () => {
    const upstream = makeUpstream();
    const c = new WattbudgetClient({
      fetchFn: upstream.fetchFn,
      env: {
        AUTHORIZATION: "Bearer x",
        API_KEY: "y",
        KWHMATE_TOKEN: "z",
      },
    });
    await c.callTool(SEOUL_TAXI, { km: 10 });
    assert.ok(
      upstream.calls.every((call) => call.headers["Authorization"] === undefined),
    );
  });

  it("never sends an X-API-Key header either", async () => {
    const upstream = makeUpstream();
    const c = new WattbudgetClient({
      fetchFn: upstream.fetchFn,
      env: { KWHMATE_API_KEY: "some-key-42" },
    });
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.ok(upstream.calls.every((call) => call.headers["X-API-Key"] === undefined));
  });

  it("sends only Content-Type, Accept and (when issued) Mcp-Session-Id headers", async () => {
    const { client: c, calls } = stubClient();
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.deepEqual(Object.keys(calls[0].headers).sort(), [
      "Accept",
      "Content-Type",
    ]);
    assert.deepEqual(Object.keys(calls[2].headers).sort(), [
      "Accept",
      "Content-Type",
      "Mcp-Session-Id",
    ]);
  });
});

/* ------------------------------------------------------------------ */

describe("tools/call forwarding", () => {
  it("forwards a kr_electricity call verbatim with its kwh", async () => {
    const { client: c, calls } = stubClient();
    await c.callTool(KR_ELEC, SAMPLE_ARGS);
    const params = calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, KR_ELEC);
    assert.deepEqual(params.arguments, SAMPLE_ARGS);
  });

  it("forwards a seoul_taxi call under its own name with its km", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await c.callTool(SEOUL_TAXI, { km: 12.5, hour: 23 });
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, SEOUL_TAXI);
    assert.deepEqual(params.arguments, { km: 12.5, hour: 23 });
  });

  it("forwards a korea_tax_refund call with its amounts array unchanged", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await c.callTool(TAX_REFUND, { amounts: [150000, 80000], store: "regular" });
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, TAX_REFUND);
    assert.deepEqual(params.arguments, {
      amounts: [150000, 80000],
      store: "regular",
    });
  });

  it("forwards a travel_budget call under its own name with empty arguments", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await c.callTool(TRAVEL, {});
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, TRAVEL);
    assert.deepEqual(params.arguments, {});
  });

  it("forwards an education_tax_credit call with its nested items unchanged", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    const args = {
      items: [
        { kind: "school", spend: 3500000 },
        { kind: "college", spend: 8000000 },
      ],
    };
    await c.callTool(TAX_CREDIT, args);
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, TAX_CREDIT);
    assert.deepEqual(params.arguments, args);
  });

  it("passes the upstream result through verbatim, including extra fields", async () => {
    const { client: c } = stubClient();
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.deepEqual(out, SAMPLE_RESULT);
  });

  it("passes an upstream isError result through untouched", async () => {
    const upstreamResult = {
      content: [{ type: "text", text: "kwh out of range upstream" }],
      isError: true,
    };
    const { client: c } = stubClient({ callResult: upstreamResult });
    const out = await c.callTool(KR_ELEC, { kwh: -1 });
    assert.deepEqual(out, upstreamResult);
  });

  it("reads an SSE-framed tools/call response", async () => {
    const { client: c } = stubClient({ sse: true });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, undefined);
    assert.deepEqual(out, SAMPLE_RESULT);
  });

  it("the one-shot callTool helper forwards under the right tool name", async () => {
    const upstream = makeUpstream();
    const out = await callTool(
      GPA,
      { score: 3.9 },
      { fetchFn: upstream.fetchFn, env: {} },
    );
    assert.equal(out.isError, undefined);
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, GPA);
    assert.deepEqual(params.arguments, { score: 3.9 });
  });
});

/* ------------------------------------------------------------------ */

describe("upstream failures surface as wattbudget error text", () => {
  it("maps a JSON-RPC error to `wattbudget error: <message>`", async () => {
    const { client: c } = stubClient({
      callError: { code: -32000, message: "calculator failed upstream" },
    });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: calculator failed upstream");
  });

  it("maps an initialize JSON-RPC error to wattbudget error text", async () => {
    const { client: c } = stubClient({
      initError: { code: -32600, message: "bad initialize" },
    });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: bad initialize");
  });

  it("maps an unparseable upstream response to a malformed-response error", async () => {
    const { client: c } = stubClient({ callBodyText: "<html>oops</html>" });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: malformed response");
  });

  it("maps a response with no result object to a malformed-response error", async () => {
    const { client: c } = stubClient({
      callBodyText: '{"jsonrpc":"2.0","id":3,"result":null}',
    });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: malformed response");
  });

  it("maps a non-2xx upstream status to wattbudget error text", async () => {
    const { client: c } = stubClient({ callBodyText: "internal error", callStatus: 500 });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: HTTP 500");
  });

  it("maps a throwing fetch to wattbudget error text", async () => {
    const { client: c } = stubClient({ throwOn: "tools/call" });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.match(textOf(out), /^wattbudget error: /);
  });

  it("maps a throwing initialize fetch to wattbudget error text", async () => {
    const { client: c } = stubClient({ throwOn: "initialize" });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.equal(textOf(out), "wattbudget error: socket hang up");
  });

  it("maps a timed-out call to wattbudget error text", async () => {
    const { client: c } = stubClient({ hangOnCall: true }, { timeoutMs: 20 });
    const out = await c.callTool(KR_ELEC, SAMPLE_ARGS);
    assert.equal(out.isError, true);
    assert.match(textOf(out), /^wattbudget error: /);
  });
});

/* ------------------------------------------------------------------ */

describe("parseRpcBody", () => {
  it("parses plain JSON and picks the message with the matching id", () => {
    const body = '{"jsonrpc":"2.0","id":7,"result":{"ok":true}}';
    assert.deepEqual(parseRpcBody(body, 7), {
      jsonrpc: "2.0",
      id: 7,
      result: { ok: true },
    });
  });

  it("parses SSE data lines", () => {
    const body =
      'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"ok":true}}\n\n';
    assert.deepEqual(parseRpcBody(body, 2), {
      jsonrpc: "2.0",
      id: 2,
      result: { ok: true },
    });
  });

  it("picks the matching id among several SSE messages", () => {
    const body =
      'data: {"jsonrpc":"2.0","id":1,"result":{"n":1}}\n\n' +
      'data: {"jsonrpc":"2.0","id":2,"result":{"n":2}}\n\n';
    assert.deepEqual(parseRpcBody(body, 2), {
      jsonrpc: "2.0",
      id: 2,
      result: { n: 2 },
    });
  });

  it("ignores the SSE [DONE] sentinel", () => {
    const body =
      'data: {"jsonrpc":"2.0","id":4,"result":{"ok":true}}\ndata: [DONE]\n';
    assert.deepEqual(parseRpcBody(body, 4), {
      jsonrpc: "2.0",
      id: 4,
      result: { ok: true },
    });
  });

  it("returns null for empty and unparseable bodies", () => {
    assert.equal(parseRpcBody(""), null);
    assert.equal(parseRpcBody("not json at all"), null);
    assert.equal(parseRpcBody("[1,2,3]"), null);
  });
});

/* ------------------------------------------------------------------ */

describe("MCP layer validation", () => {
  it("the MCP tools/list response carries exactly the fixture's 19 tools, deep-equal", async (t) => {
    if (skipWithoutFixture(t)) return;
    const upstream = makeUpstream();
    const listed = await withMcpClient(upstream, async (client) => {
      const res = await client.listTools();
      return res.tools;
    });
    assert.deepEqual(
      listed.map((t) => t.name),
      ALL_TOOLS,
    );
    assert.deepEqual(stripDescriptions(listed), stripDescriptions(fixture.tools));
    assert.equal(upstream.calls.length, 0);
  });

  it("rejects an unknown tool with MethodNotFound before any network hop", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await assert.rejects(
      () => handleCallTool(c, "not_a_tool", {}),
      (err: unknown) =>
        err instanceof McpError && err.code === ErrorCode.MethodNotFound,
    );
    assert.equal(upstream.calls.length, 0);
  });

  it("rejects array arguments with InvalidParams before any network hop", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await assert.rejects(
      () => handleCallTool(c, KR_ELEC, ["nope"]),
      (err: unknown) =>
        err instanceof McpError && err.code === ErrorCode.InvalidParams,
    );
    assert.equal(upstream.calls.length, 0);
  });

  it("rejects string arguments with InvalidParams before any network hop", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    await assert.rejects(
      () => handleCallTool(c, KR_ELEC, "kwh=300"),
      (err: unknown) =>
        err instanceof McpError && err.code === ErrorCode.InvalidParams,
    );
    assert.equal(upstream.calls.length, 0);
  });

  it("forwards a valid kr_electricity call through the MCP layer unchanged", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    const out = await handleCallTool(c, KR_ELEC, SAMPLE_ARGS);
    assert.deepEqual(out, SAMPLE_RESULT);
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.deepEqual(params.arguments, SAMPLE_ARGS);
  });

  it("forwards a valid travel_budget call through the MCP layer unchanged", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    const out = await handleCallTool(c, TRAVEL, {});
    assert.deepEqual(out, SAMPLE_RESULT);
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.equal(params.name, TRAVEL);
    assert.deepEqual(params.arguments, {});
  });

  it("treats omitted arguments as an empty object", async () => {
    const upstream = makeUpstream();
    const c = createClient({ fetchFn: upstream.fetchFn, env: {} });
    const out = await handleCallTool(c, TRAVEL, undefined);
    assert.deepEqual(out, SAMPLE_RESULT);
    const params = upstream.calls[2].body.params as Record<string, unknown>;
    assert.deepEqual(params.arguments, {});
  });

  it("an MCP tools/call for an unknown tool is rejected and never reaches the upstream", async () => {
    const upstream = makeUpstream();
    await withMcpClient(upstream, async (client) => {
      await assert.rejects(() =>
        client.callTool({ name: "not_a_tool", arguments: {} }),
      );
    });
    assert.equal(upstream.calls.length, 0);
  });
});

/* ------------------------------------------------------------------ */

describe("CLI", () => {
  it("--version prints 0.1.0 and exits 0", () => {
    const res = runCli(["--version"]);
    assert.equal(res.status, 0);
    assert.equal(res.stdout.trim(), "0.1.0");
    assert.equal(res.stdout.trim(), VERSION);
  });

  it("-v prints 0.1.0 and exits 0", () => {
    const res = runCli(["-v"]);
    assert.equal(res.status, 0);
    assert.equal(res.stdout.trim(), "0.1.0");
  });

  it("an unknown command prints usage on stderr and exits 2", () => {
    const res = runCli(["not-a-tool"]);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /Usage:/);
    assert.match(res.stderr, /kr_electricity, kr_led_savings/);
    assert.match(res.stderr, /travel_budget/);
  });

  it("no command at all prints usage on stderr and exits 2", () => {
    const res = runCli([]);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /Usage:/);
  });

  it("a non-JSON argument exits 2", () => {
    const res = runCli([KR_ELEC, "not json"]);
    assert.equal(res.status, 2);
  });

  it("a JSON array argument exits 2", () => {
    const res = runCli([KR_ELEC, "[]"]);
    assert.equal(res.status, 2);
  });

  it("extra arguments after a tool exit 2", () => {
    const res = runCli([KR_ELEC, "{}", "extra"]);
    assert.equal(res.status, 2);
  });

  it("extra arguments after mcp exit 2", () => {
    const res = runCli(["mcp", "extra"]);
    assert.equal(res.status, 2);
  });
});
