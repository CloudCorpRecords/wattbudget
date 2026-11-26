/**
 * wattbudget core: a forwarding client for the hosted
 * kwhmate MCP server, a set of nineteen compute-only
 * estimators — household electricity bills and LED
 * replacement savings for Korea, Taiwan, the Philippines
 * and Japan, Seoul and Busan taxi fares, a Korean tourist
 * VAT refund estimate, CSAT / class-rank / GPA
 * conversions, a student loan repayment schedule
 * estimator, an education tax-credit estimate, a Korean
 * "gap" investment cash-needed calculator, a statutory
 * report-reward estimate, and a Korea domestic travel
 * budget estimator.
 *
 * No rate tables live on this machine. tools/list is
 * answered from the literal definitions below, which
 * reproduce a live capture of the upstream server word
 * for word (name, title, description and inputSchema
 * exactly as captured — several captured inputSchemas
 * carry an explicit empty `required: []`, served
 * verbatim). A tools/call travels upstream over a
 * streamable-HTTP JSON-RPC session: an initialize POST,
 * a notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * Every tool only estimates from caller-supplied
 * figures: nothing is sent, booked, bought, originated
 * or submitted by a call.
 *
 * The endpoint is pinned to https://kwhmate.com/api/mcp
 * and may be replaced with the KWHMATE_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch that
 * throws or times out — become an isError result whose
 * text begins with `wattbudget error:` (that rendering
 * is a labelled reconstruction). Replies may be plain
 * JSON or SSE (`data:` lines); the JSON-RPC message
 * whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://kwhmate.com/api/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/kwhmate-tools-original.json;            */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

// TOOL_DEFS_GENERATED_START
export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "kr_electricity",
    "title": "Korea household electricity bill (KEPCO residential low-voltage, progressive tiers)",
    "description": "Korea household electricity bill (KEPCO residential low-voltage, progressive tiers). Same code as https://kwhmate.com/ko/electricity-bill/. Reference: 기준: 2026년 4분기 요금 · 출처: 한국전력공사 주택용 전력(저압) 요금표. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kwh": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "description": "Monthly usage in kWh",
          "default": 300
        },
        "season": {
          "type": "string",
          "enum": [
            "normal",
            "summer"
          ],
          "description": "summer = July–August tiers",
          "default": "normal"
        }
      },
      "required": [
        "kwh"
      ]
    }
  },
  {
    "name": "kr_led_savings",
    "title": "Korea LED replacement savings (household tiers or shop unit price)",
    "description": "Korea LED replacement savings (household tiers or shop unit price). Same code as https://kwhmate.com/ko/led-savings/. Reference: 기준: 2026년 한전 주택용 저압 요금표(기타 계절) · 가게·사무실은 고지서 단가 직접 입력. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "count": {
          "description": "Number of lamps being replaced",
          "type": "integer",
          "minimum": 1,
          "maximum": 10000,
          "default": 10
        },
        "hours_per_day": {
          "description": "Hours of use per day",
          "type": "number",
          "minimum": 0,
          "maximum": 24,
          "default": 8
        },
        "old_watts": {
          "description": "Wattage of each existing lamp",
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "default": 64
        },
        "new_watts": {
          "description": "Wattage of each replacement LED lamp",
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "default": 30
        },
        "mode": {
          "type": "string",
          "enum": [
            "home",
            "shop"
          ],
          "description": "home = KEPCO progressive tiers, shop = unit_price × kWh",
          "default": "home"
        },
        "other_kwh": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "description": "home: monthly use without these lights",
          "default": 250
        },
        "unit_price": {
          "type": "number",
          "minimum": 0,
          "maximum": 10000,
          "description": "shop: KRW per kWh",
          "default": 200
        },
        "led_cost": {
          "description": "Total cost of the LED replacements",
          "type": "number",
          "minimum": 0,
          "maximum": 10000000000,
          "default": 0
        }
      },
      "required": []
    }
  },
  {
    "name": "tw_electricity",
    "title": "Taiwan electricity bill (Taipower residential progressive rates)",
    "description": "Taiwan electricity bill (Taipower residential progressive rates). Same code as https://kwhmate.com/tw/electricity-bill/. Reference: 依據：台灣電力公司 2025年10月1日起實施之住宅用累進電價（2026年電價審議會凍漲）. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kwh": {
          "description": "Electricity consumption in kilowatt-hours",
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "default": 300
        },
        "summer": {
          "type": "boolean",
          "description": "June–September rates",
          "default": false
        },
        "bimonthly": {
          "type": "boolean",
          "description": "two-month bill (brackets doubled)",
          "default": false
        }
      },
      "required": [
        "kwh"
      ]
    }
  },
  {
    "name": "tw_led_savings",
    "title": "Taiwan LED replacement savings (Taipower non-summer, monthly brackets)",
    "description": "Taiwan LED replacement savings (Taipower non-summer, monthly brackets). Same code as https://kwhmate.com/tw/led-savings/. Reference: 依據：台電住宅用累進電價（非夏月、單月級距）. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "count": {
          "type": "integer",
          "minimum": 1,
          "maximum": 10000,
          "description": "Number of lights",
          "default": 10
        },
        "hours_per_day": {
          "description": "Hours of use per day",
          "type": "number",
          "minimum": 0,
          "maximum": 24,
          "default": 8
        },
        "old_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one old bulb/tube",
          "default": 60
        },
        "new_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one LED",
          "default": 9
        },
        "other_kwh": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "description": "Other monthly household use without these lights (kWh)",
          "default": 300
        },
        "led_cost": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000,
          "description": "Total cost of the LEDs (optional, for payback)",
          "default": 0
        }
      },
      "required": []
    }
  },
  {
    "name": "ph_meralco",
    "title": "Philippines Meralco bill (this month's residential rate)",
    "description": "Philippines Meralco bill (this month's residential rate). Same code as https://kwhmate.com/ph/meralco-bill-calculator/. Reference: Source: Meralco rate announcement for October 2026 · lifeline discounts and local taxes not included. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kwh": {
          "description": "Electricity consumption in kilowatt-hours",
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "default": 200
        }
      },
      "required": [
        "kwh"
      ]
    }
  },
  {
    "name": "ph_led_savings",
    "title": "Philippines LED replacement savings (Meralco rates)",
    "description": "Philippines LED replacement savings (Meralco rates). Same code as https://kwhmate.com/ph/led-savings/. Reference: Rates: Meralco residential rates, October 2026. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "count": {
          "type": "integer",
          "minimum": 1,
          "maximum": 10000,
          "description": "Number of lights",
          "default": 10
        },
        "hours_per_day": {
          "description": "Hours of use per day",
          "type": "number",
          "minimum": 0,
          "maximum": 24,
          "default": 8
        },
        "old_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one old bulb/tube",
          "default": 60
        },
        "new_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one LED",
          "default": 9
        },
        "other_kwh": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "description": "Other monthly household use without these lights (kWh)",
          "default": 200
        },
        "led_cost": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000,
          "description": "Total cost of the LEDs (optional, for payback)",
          "default": 0
        }
      },
      "required": []
    }
  },
  {
    "name": "jp_electricity",
    "title": "Japan electricity bill (TEPCO Juryo Dento B)",
    "description": "Japan electricity bill (TEPCO Juryo Dento B). Same code as https://kwhmate.com/jp/electricity-bill/. Reference: 出典：東京電力エナジーパートナー「従量電灯B・C」・燃料費調整単価等一覧、経済産業省「2026年度の賦課金単価」. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kwh": {
          "description": "Electricity consumption in kilowatt-hours",
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "default": 260
        },
        "amperes": {
          "description": "Contract amperage of the service",
          "type": "integer",
          "enum": [
            10,
            15,
            20,
            30,
            40,
            50,
            60
          ],
          "minimum": 10,
          "maximum": 60,
          "default": 30
        },
        "fuel_adjustment": {
          "type": "number",
          "minimum": -100,
          "maximum": 100,
          "description": "Fuel cost adjustment, yen per kWh (default: this month)",
          "default": -9.3
        }
      },
      "required": [
        "kwh"
      ]
    }
  },
  {
    "name": "jp_led_savings",
    "title": "Japan LED replacement savings (TEPCO Juryo Dento B, 30 A)",
    "description": "Japan LED replacement savings (TEPCO Juryo Dento B, 30 A). Same code as https://kwhmate.com/jp/led-savings/. Reference: 出典：東京電力エナジーパートナー「従量電灯B」. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "count": {
          "type": "integer",
          "minimum": 1,
          "maximum": 10000,
          "description": "Number of lights",
          "default": 10
        },
        "hours_per_day": {
          "description": "Hours of use per day",
          "type": "number",
          "minimum": 0,
          "maximum": 24,
          "default": 8
        },
        "old_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one old bulb/tube",
          "default": 60
        },
        "new_watts": {
          "type": "number",
          "minimum": 0,
          "maximum": 5000,
          "description": "Watts of one LED",
          "default": 9
        },
        "other_kwh": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000,
          "description": "Other monthly household use without these lights (kWh)",
          "default": 260
        },
        "led_cost": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000,
          "description": "Total cost of the LEDs (optional, for payback)",
          "default": 0
        }
      },
      "required": []
    }
  },
  {
    "name": "seoul_taxi",
    "title": "Seoul taxi fare (regular mid-size taxi meter estimate)",
    "description": "Seoul taxi fare (regular mid-size taxi meter estimate). Same code as https://koreasurvivalkit.com/taxi-fare-calculator/. Reference: Source: Seoul Metropolitan Government, mid-size taxi fares in effect since 1 February 2023 (checked September 2026). Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "km": {
          "description": "Trip distance in kilometres",
          "type": "number",
          "minimum": 0,
          "maximum": 500,
          "default": 10
        },
        "slow_traffic_minutes": {
          "type": "number",
          "minimum": 0,
          "maximum": 600,
          "description": "Minutes at 15 km/h or less",
          "default": 10
        },
        "hour": {
          "type": "integer",
          "minimum": 0,
          "maximum": 23,
          "description": "Departure hour (late-night surcharge)",
          "default": 14
        },
        "outside_seoul": {
          "description": "Whether the trip ends outside Seoul",
          "type": "boolean",
          "default": false
        }
      },
      "required": [
        "km"
      ]
    }
  },
  {
    "name": "busan_taxi",
    "title": "Busan taxi fare (regular mid-size taxi meter estimate)",
    "description": "Busan taxi fare (regular mid-size taxi meter estimate). Same code as https://koreasurvivalkit.com/busan-taxi-fare-calculator/. Reference: Source: Busan Metropolitan City, taxi fares in effect since 1 June 2023 (checked September 2026). Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "km": {
          "description": "Trip distance in kilometres",
          "type": "number",
          "minimum": 0,
          "maximum": 500,
          "default": 10
        },
        "slow_traffic_minutes": {
          "description": "Minutes spent in slow traffic",
          "type": "number",
          "minimum": 0,
          "maximum": 600,
          "default": 10
        },
        "hour": {
          "description": "Hour of day the trip starts (0-23)",
          "type": "integer",
          "minimum": 0,
          "maximum": 23,
          "default": 14
        },
        "outside_busan": {
          "description": "Whether the trip ends outside Busan",
          "type": "boolean",
          "default": false
        }
      },
      "required": [
        "km"
      ]
    }
  },
  {
    "name": "korea_tax_refund",
    "title": "Korea tourist tax (VAT) refund estimate",
    "description": "Korea tourist tax (VAT) refund estimate. Same code as https://koreasurvivalkit.com/tax-refund-calculator/. Reference: Sources checked October 2026: VISITKOREA, Korea.net, Incheon Airport, Visit Seoul. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "amounts": {
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1000000000
          },
          "maxItems": 50,
          "description": "Receipt amounts in KRW (one per store receipt)"
        },
        "store": {
          "type": "string",
          "enum": [
            "instant",
            "regular"
          ],
          "description": "instant = store offers instant refund at the till",
          "default": "instant"
        },
        "stay_days": {
          "description": "Length of stay in days",
          "type": "integer",
          "minimum": 1,
          "maximum": 3650,
          "default": 7
        }
      },
      "required": [
        "amounts"
      ]
    }
  },
  {
    "name": "suneung_score",
    "title": "수능 표준점수·등급 (Korean CSAT standard score and grade)",
    "description": "수능 표준점수·등급 (Korean CSAT standard score and grade). Same code as https://gyesanmate.com/suneung-score/. Reference: 기준: 2027학년도 수능(한국교육과정평가원) · 실제 등급컷은 해마다 채점 결과로 달라짐. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "subject": {
          "type": "string",
          "enum": [
            "main",
            "inquiry"
          ],
          "description": "main = 국어·수학, inquiry = 탐구·제2외국어/한문",
          "default": "main"
        },
        "raw": {
          "description": "Raw score achieved",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "mean": {
          "description": "Mean raw score for the cohort",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "sd": {
          "description": "Standard deviation of the cohort raw scores",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "percentile": {
          "description": "Percentile rank achieved",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "english_raw": {
          "description": "Raw English-section score",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        }
      },
      "required": []
    }
  },
  {
    "name": "naesin_grade",
    "title": "내신 등급 (Korean high-school class rank → grade, 5- or 9-grade system)",
    "description": "내신 등급 (Korean high-school class rank → grade, 5- or 9-grade system). Same code as https://gyesanmate.com/naesin-grade/. Reference: 기준: 고교 내신 상대평가 누적 비율 · 최종 등급은 학교 성적표 기준. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "system": {
          "type": "string",
          "enum": [
            "five",
            "nine"
          ],
          "description": "five = 2025 입학생부터, nine = 2024 이전",
          "default": "five"
        },
        "rank": {
          "description": "Class rank of the student",
          "type": "integer",
          "minimum": 1,
          "maximum": 100000
        },
        "ties": {
          "type": "integer",
          "minimum": 1,
          "maximum": 100000,
          "description": "동석차 수(본인 포함)",
          "default": 1
        },
        "students": {
          "description": "Total number of students in the class",
          "type": "integer",
          "minimum": 1,
          "maximum": 100000
        }
      },
      "required": [
        "rank",
        "students"
      ]
    }
  },
  {
    "name": "gpa_converter",
    "title": "학점 비례 환산 (GPA scale conversion 4.5 / 4.3 / 4.0)",
    "description": "학점 비례 환산 (GPA scale conversion 4.5 / 4.3 / 4.0). Same code as https://gyesanmate.com/gpa-converter/. Reference: 기준: 단순 비례 환산(참고용) · 학교·기업마다 환산식이 다르므로 지원처 기준이 우선. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "score": {
          "description": "GPA score to convert",
          "type": "number",
          "minimum": 0,
          "maximum": 4.5
        },
        "from_scale": {
          "description": "GPA scale the score is on",
          "type": "number",
          "enum": [
            4.5,
            4.3,
            4
          ],
          "minimum": 4,
          "maximum": 4.5,
          "default": 4.5
        },
        "to_scale": {
          "description": "GPA scale to convert to",
          "type": "number",
          "enum": [
            4.5,
            4.3,
            4
          ],
          "minimum": 4,
          "maximum": 4.5,
          "default": 4.3
        }
      },
      "required": [
        "score"
      ]
    }
  },
  {
    "name": "student_loan",
    "title": "학자금대출 상환 (Korean student loan: standard repayment or income-contingent ICL)",
    "description": "학자금대출 상환 (Korean student loan: standard repayment or income-contingent ICL). Same code as https://gyesanmate.com/student-loan-repayment/. Reference: 출처: 교육부고시 제2026-12호(2026학년도 2학기, 시행 2026.7.1) · 상환율은 최신 공지 확인. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "type": {
          "description": "Loan type: general or icl (income-contingent)",
          "type": "string",
          "enum": [
            "general",
            "icl"
          ],
          "default": "general"
        },
        "principal": {
          "description": "Loan principal amount",
          "type": "number",
          "minimum": 1,
          "maximum": 10000000000,
          "default": 10000000
        },
        "rate_percent": {
          "description": "Annual interest rate, in percent",
          "type": "number",
          "minimum": 0,
          "maximum": 30,
          "default": 1.7
        },
        "defer_years": {
          "description": "Years of deferment before repayment starts",
          "type": "integer",
          "minimum": 0,
          "maximum": 30,
          "default": 2
        },
        "repay_years": {
          "description": "Years over which the loan is repaid",
          "type": "integer",
          "minimum": 1,
          "maximum": 30,
          "default": 10
        },
        "gross_salary": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000000000,
          "description": "icl: annual gross salary",
          "default": 35000000
        },
        "degree": {
          "description": "Degree level: undergrad or grad",
          "type": "string",
          "enum": [
            "undergrad",
            "grad"
          ],
          "default": "undergrad"
        }
      },
      "required": []
    }
  },
  {
    "name": "education_tax_credit",
    "title": "교육비 세액공제 (Korean education expense tax credit, 2026 spending)",
    "description": "교육비 세액공제 (Korean education expense tax credit, 2026 spending). Same code as https://gyesanmate.com/education-tax-credit/. Reference: 출처: 소득세법 제59조의4, 2025년 세법개정(2025.12 국회 통과). Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "kind": {
                "type": "string",
                "enum": [
                  "self",
                  "preschool",
                  "school",
                  "college",
                  "disabled"
                ]
              },
              "spend": {
                "type": "number",
                "minimum": 0
              }
            },
            "required": [
              "kind",
              "spend"
            ]
          },
          "maxItems": 30,
          "description": "Per person: \"kind:spend\" in GET (e.g. school:3500000,college:8000000) or [{kind, spend}] in JSON"
        },
        "decided_tax": {
          "type": "number",
          "minimum": 0,
          "maximum": 100000000000,
          "description": "Expected decided tax (credit is capped at this)"
        }
      },
      "required": [
        "items"
      ]
    }
  },
  {
    "name": "gap_investment",
    "title": "갭투자 실투자금 (Korean \"gap\" investment: acquisition tax, brokerage, cash needed)",
    "description": "갭투자 실투자금 (Korean \"gap\" investment: acquisition tax, brokerage, cash needed). Same code as https://gyesanmate.com/gap-investment/. Reference: 출처: 지방세법 제13조의2(시행 2026.1.1)·제151조 · 1주택 세율·중개보수는 최신 공지 확인 · 투자 권유 아님. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "price": {
          "description": "Purchase price of the property",
          "type": "number",
          "minimum": 1,
          "maximum": 1000000000000
        },
        "jeonse": {
          "description": "Jeonse deposit amount",
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000000
        },
        "houses": {
          "type": "integer",
          "minimum": 1,
          "maximum": 99,
          "description": "Number of homes after buying",
          "default": 1
        },
        "adjusted_area": {
          "description": "Whether the property is in a designated adjusted area",
          "type": "boolean",
          "default": false
        },
        "over_85m2": {
          "description": "Whether the property exceeds 85 square metres",
          "type": "boolean",
          "default": false
        },
        "other_costs": {
          "description": "Other acquisition costs to include",
          "type": "number",
          "minimum": 0,
          "maximum": 100000000000,
          "default": 0
        },
        "growth_percent": {
          "description": "Assumed annual price growth, in percent",
          "type": "number",
          "minimum": -50,
          "maximum": 50,
          "default": 0
        },
        "years": {
          "description": "Holding period in years",
          "type": "number",
          "minimum": 0,
          "maximum": 50,
          "default": 0
        }
      },
      "required": [
        "price",
        "jeonse"
      ]
    }
  },
  {
    "name": "report_reward",
    "title": "신고 포상금·보상금 (Korean whistleblower rewards: tax evasion, hidden assets, card refusal, public interest, corruption)",
    "description": "신고 포상금·보상금 (Korean whistleblower rewards: tax evasion, hidden assets, card refusal, public interest, corruption). Same code as https://gyesanmate.com/reward/calculator/. Reference: 확인일 2026-10-12 · 출처: 국세기본법 시행령 제65조의4, 공익신고자 보호법 시행령 제22조, 부패방지권익위법 시행령 제77조 · 참고용 추정치. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "kind": {
          "type": "string",
          "enum": [
            "evasion",
            "hidden",
            "card",
            "public",
            "corruption"
          ],
          "description": "evasion = 탈세 제보(탈루세액등), hidden = 은닉재산(징수금액), card = 카드 결제 거부·현금영수증 미발급(거부금액), public = 공익신고, corruption = 부패신고(회복·증대 금액)",
          "default": "evasion"
        },
        "amount": {
          "type": "number",
          "minimum": 0,
          "maximum": 1000000000000000,
          "description": "KRW amount the reward is based on"
        }
      },
      "required": [
        "amount"
      ]
    }
  },
  {
    "name": "travel_budget",
    "title": "국내 여행 예산 (Korea domestic trip budget: transport, stay, food, admission ranges)",
    "description": "국내 여행 예산 (Korea domestic trip budget: transport, stay, food, admission ranges). Same code as https://gyesanmate.com/travel-budget/. Reference: 확인일 KTX 2026-10-12·고속버스 2026-10-13 · 출처: 국토교통부 발표(KTX), KOBUS 시간표조회(고속버스) · 결과는 추정치. Returns an estimate with the source and page URL.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "from": {
          "description": "Departure city",
          "type": "string",
          "enum": [
            "서울",
            "부산",
            "대구",
            "대전",
            "광주",
            "인천",
            "기타"
          ],
          "default": "서울"
        },
        "to": {
          "description": "Destination city",
          "type": "string",
          "enum": [
            "부산",
            "광주",
            "강릉",
            "경주",
            "전주",
            "여수",
            "대구",
            "대전",
            "목포",
            "제주",
            "기타"
          ],
          "default": "부산"
        },
        "nights": {
          "description": "Number of nights of the trip",
          "type": "integer",
          "minimum": 0,
          "maximum": 30,
          "default": 1
        },
        "people": {
          "description": "Number of travellers",
          "type": "integer",
          "minimum": 1,
          "maximum": 30,
          "default": 2
        },
        "mode": {
          "description": "Transport mode: ktx, bus, car or other",
          "type": "string",
          "enum": [
            "ktx",
            "bus",
            "car",
            "other"
          ],
          "default": "ktx"
        },
        "bus_grade": {
          "type": "string",
          "enum": [
            "normal",
            "deluxe",
            "premium"
          ],
          "description": "Express bus class (normal / deluxe 우등 / premium 프리미엄) for the built-in Seoul routes",
          "default": "normal"
        },
        "fare": {
          "type": "number",
          "minimum": 0,
          "maximum": 10000000,
          "description": "One-way fare per person you checked (empty = built-in fare: KTX Seoul–Busan and Yongsan–Gwangju-Songjeong base fares, and 9 Seoul express-bus routes from KOBUS)"
        },
        "car_km": {
          "description": "Driving distance in kilometres (car mode)",
          "type": "number",
          "minimum": 0,
          "maximum": 5000
        },
        "car_km_per_l": {
          "description": "Car fuel efficiency in kilometres per litre",
          "type": "number",
          "minimum": 0,
          "maximum": 100
        },
        "fuel_price": {
          "description": "Fuel price per litre",
          "type": "number",
          "minimum": 0,
          "maximum": 10000
        },
        "toll": {
          "description": "Road toll cost for the trip",
          "type": "number",
          "minimum": 0,
          "maximum": 1000000
        },
        "rooms": {
          "description": "Number of rooms booked",
          "type": "integer",
          "minimum": 1,
          "maximum": 30
        },
        "stay_min": {
          "description": "Minimum nightly stay cost",
          "type": "number",
          "minimum": 0,
          "maximum": 100000000
        },
        "stay_max": {
          "description": "Maximum nightly stay cost",
          "type": "number",
          "minimum": 0,
          "maximum": 100000000
        },
        "food_min": {
          "description": "Minimum daily food cost per person",
          "type": "number",
          "minimum": 0,
          "maximum": 10000000
        },
        "food_max": {
          "description": "Maximum daily food cost per person",
          "type": "number",
          "minimum": 0,
          "maximum": 10000000
        },
        "admission_min": {
          "description": "Minimum admission cost per person",
          "type": "number",
          "minimum": 0,
          "maximum": 100000000
        },
        "admission_max": {
          "description": "Maximum admission cost per person",
          "type": "number",
          "minimum": 0,
          "maximum": 100000000
        }
      },
      "required": []
    }
  }
];
// TOOL_DEFS_GENERATED_END

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `wattbudget error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class WattbudgetClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).KWHMATE_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "wattbudget", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): WattbudgetClient {
  return new WattbudgetClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new WattbudgetClient(deps).callTool(name, args);
}
