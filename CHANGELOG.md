# Changelog

## 0.1.0 (2026-10-28)

- First release: a forwarding client for the hosted kwhmate MCP server, a set of nineteen compute-only calculators for Korea, Taiwan, the Philippines and Japan. All 19 captured tools are answered locally for tools/list, exactly as captured — including the explicit empty `required: []` carried by the LED savings calculators, `suneung_score`, `student_loan` and `travel_budget` — and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `kr_electricity`, `kr_led_savings`, `tw_electricity`, `tw_led_savings`, `ph_meralco`, `ph_led_savings`, `jp_electricity`, `jp_led_savings`, `seoul_taxi`, `busan_taxi`, `korea_tax_refund`, `suneung_score`, `naesin_grade`, `gpa_converter`, `student_loan`, `education_tax_credit`, `gap_investment`, `report_reward`, `travel_budget`. Every tool only estimates from caller-supplied figures; nothing is sent, booked, bought, originated or submitted.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `wattbudget error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The upstream endpoint can be overridden via `KWHMATE_MCP_URL`. The registry record declares no headers on the remote, so no auth header is ever sent.
