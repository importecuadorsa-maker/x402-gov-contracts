import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BASE_NETWORK,
  BASE_USDC,
  FALLBACK_FACILITATOR,
  PAY_TO,
  VERSION,
  handleRequest,
  summarizeAgencySpending,
  summarizeContractAwards,
  summarizeFederalRegister,
  validateGovTerm,
} from "./worker.js";

function b64Json(obj) {
  return btoa(JSON.stringify(obj));
}

async function runTests() {
  // 1. Health & /llms.txt
  const rHealth = await handleRequest(new Request("https://gov.example/health"));
  assert.equal(rHealth.status, 200);
  const hJson = await rHealth.json();
  assert.equal(hJson.service, "x402-gov-contracts");
  assert.equal(hJson.network, BASE_NETWORK);
  assert.equal(hJson.payTo, PAY_TO);
  assert.equal(BASE_USDC, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");

  const rLlms = await handleRequest(new Request("https://gov.example/llms.txt"));
  assert.equal(rLlms.status, 200);
  assert.ok((await rLlms.text()).includes("/v1/gov/regulatory-brief"));

  // 2. Input validation
  assert.equal(validateGovTerm("Palantir", "recipient").ok, true);
  assert.equal(validateGovTerm("a", "recipient").ok, false);
  assert.equal(validateGovTerm("http://127.0.0.1/ssrf", "recipient").ok, false);
  assert.equal(validateGovTerm("", "agency", false).ok, true);

  // 3. Deterministic parsers
  const fr = summarizeFederalRegister(
    {
      count: 42,
      results: [
        { document_number: "2026-01", type: "Rule", title: "AI Procurement Rule", publication_date: "2026-12-20", agencies: [{ name: "Department of Defense" }] },
        { document_number: "2026-02", type: "Proposed Rule", title: "Cloud Security Standard", publication_date: "2026-12-18", agencies: [{ name: "GSA" }] },
      ],
    },
    "AI",
    5
  );
  assert.equal(fr.total_count, 42);
  assert.equal(fr.type_breakdown.final_rules, 1);
  assert.equal(fr.type_breakdown.proposed_rules, 1);

  const ca = summarizeContractAwards(
    {
      results: [
        { "Award ID": "W1", "Recipient Name": "PALANTIR USG INC", "Award Amount": 120000000.5, "Awarding Agency": "Department of Defense", generated_internal_id: "CONT_AWD_W1" },
        { "Award ID": "W2", "Recipient Name": "PALANTIR USG INC", "Award Amount": 30000000, "Awarding Agency": "Department of Defense" },
      ],
    },
    "Palantir",
    5
  );
  assert.equal(ca.award_count, 2);
  assert.equal(ca.total_obligated_usd, 150000000.5);
  assert.equal(ca.top_awarding_agencies[0].agency, "Department of Defense");

  const ag = summarizeAgencySpending(
    {
      results: [
        { agency_name: "Department of Defense", abbreviation: "DOD", budget_authority_amount: 900e9, obligated_amount: 810e9, outlay_amount: 760e9, percentage_of_total_budget_authority: 0.132, active_fy: "2026", active_fq: "4" },
        { agency_name: "NASA", abbreviation: "NASA", budget_authority_amount: 25e9, obligated_amount: 22e9, outlay_amount: 20e9, percentage_of_total_budget_authority: 0.004, active_fy: "2026", active_fq: "4" },
      ],
    },
    "Defense",
    5
  );
  assert.equal(ag.matched_count, 1);
  assert.equal(ag.agencies[0].abbreviation, "DOD");
  assert.equal(ag.agencies[0].obligation_rate_pct, 90);

  // 4. Bare URL 402 discovery + pre-settlement 400 validation
  for (const [path, amt] of [
    ["/v1/gov/contract-awards", "20000"],
    ["/v1/gov/agency-spending", "30000"],
    ["/v1/gov/regulatory-brief", "50000"],
  ]) {
    const rBare = await handleRequest(new Request(`https://gov.example${path}`));
    assert.equal(rBare.status, 402);
    assert.ok(rBare.headers.get("PAYMENT-REQUIRED"));
    const body = await rBare.json();
    assert.equal(body.x402Version, 2);
    assert.equal(body.accepts[0].amount, amt);
    assert.equal(body.accepts[0].asset, BASE_USDC);
    assert.equal(body.accepts[0].payTo, PAY_TO);
    assert.ok(body.extensions.bazaar.info.description.includes("Use this when"));
  }
  const rPaidMissing = await handleRequest(
    new Request("https://gov.example/v1/gov/contract-awards", { headers: { "PAYMENT-SIGNATURE": b64Json({ sig: "mock" }) } })
  );
  assert.equal(rPaidMissing.status, 400);

  // 5. MCP tools/list puts PAID tools first & unpaid MCP probe returns 402 even with empty args
  const rList = await handleRequest(
    new Request("https://gov.example/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
  );
  const listJson = await rList.json();
  assert.equal(listJson.result.tools.length, 4);
  assert.equal(listJson.result.tools[0].name, "search_federal_contracts");

  const rMcpEmptyUnpaid = await handleRequest(
    new Request("https://gov.example/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search_federal_contracts", arguments: {} } }),
    })
  );
  assert.equal(rMcpEmptyUnpaid.status, 402);

  // 6. Full paid REST + automatic PayAI -> Ultravioleta DAO facilitator failover test
  let seenFacilitators = [];
  const mockFetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith("https://facilitator.payai.network/verify")) {
      seenFacilitators.push("payai");
      return new Response(JSON.stringify({ error: "free_tier_exhausted" }), { status: 429 });
    }
    if (u === `${FALLBACK_FACILITATOR}/verify`) {
      seenFacilitators.push("ultravioleta_verify");
      return new Response(JSON.stringify({ isValid: true }), { status: 200 });
    }
    if (u === `${FALLBACK_FACILITATOR}/settle`) {
      seenFacilitators.push("ultravioleta_settle");
      return new Response(JSON.stringify({ success: true, transaction: "0xmockfallbacktx" }), { status: 200 });
    }
    if (u.startsWith("https://api.usaspending.gov/api/v2/search/spending_by_award/")) {
      return new Response(
        JSON.stringify({
          results: [{ "Award ID": "W99", "Recipient Name": "PALANTIR USG INC", "Award Amount": 55000000, "Awarding Agency": "Department of Defense" }],
        }),
        { status: 200 }
      );
    }
    if (u.startsWith("https://www.federalregister.gov/api/v1/documents.json")) {
      return new Response(
        JSON.stringify({
          count: 15,
          results: [{ document_number: "2026-99", type: "Rule", title: "Federal AI Acquisition Framework", publication_date: "2026-12-22", agencies: [{ name: "DOD" }] }],
        }),
        { status: 200 }
      );
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  const rBrief = await handleRequest(
    new Request("https://gov.example/v1/gov/regulatory-brief?entity=Palantir&topic=artificial+intelligence", {
      headers: { "PAYMENT-SIGNATURE": b64Json({ sig: "mock" }) },
    }),
    {},
    mockFetch
  );
  assert.equal(rBrief.status, 200);
  assert.deepEqual(seenFacilitators, ["payai", "ultravioleta_verify", "ultravioleta_settle"]);
  const briefJson = await rBrief.json();
  assert.equal(briefJson.paid, true);
  assert.equal(briefJson.result.total_obligated_usd, 55000000);
  assert.equal(briefJson.result.federal_register_matches, 15);

  // 7. Discovery manifests & server.json <= 100 chars
  const rOpenapi = await handleRequest(new Request("https://gov.example/openapi.json"));
  assert.equal(rOpenapi.status, 200);
  assert.equal((await rOpenapi.json()).paths["/v1/gov/regulatory-brief"].get["x-payment-info"].price.amount, "0.050");

  const rCard = await handleRequest(new Request("https://gov.example/.well-known/mcp/server-card.json"));
  assert.equal(rCard.status, 200);
  assert.equal((await rCard.json()).tools, undefined);

  const rMcpGet = await handleRequest(new Request("https://gov.example/mcp", { method: "GET" }));
  assert.equal(rMcpGet.status, 405);

  const srvJson = JSON.parse(readFileSync(new URL("./server.json", import.meta.url), "utf8"));
  assert.ok(srvJson.description.length <= 100);
  assert.equal(srvJson.version, VERSION);

  console.log("ALL 7 x402-gov-contracts TESTS PASSED");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
