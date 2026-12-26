/**
 * x402 Gov Contracts v0.1.0 — Paid Remote MCP Server & US Federal Procurement / Federal Register Oracle
 *
 * Built by Xiao Lin (Project 013: NewLife)
 * Runs natively on Cloudflare Workers (`wrangler.toml`) and Node.js.
 *
 * Deterministic high-value US federal contract & regulatory intelligence for B2G, defense,
 * infrastructure, and compliance AI agents:
 * - Free Federal Register recent rules & executive orders lookup (`$0`)
 * - USAspending.gov prime federal contract awards extractor (`$0.020 USDC`)
 * - USAspending.gov top-tier federal agency budget & outlay telemetry (`$0.030 USDC`)
 * - Combined Federal Procurement & Regulatory Brief (`$0.050 USDC`)
 *
 * Public US federal open-data APIs ONLY (zero API keys, zero private data, NOT legal/investment advice).
 * Receiver Wallet (Base Mainnet): 0x2433dAA9832b62AA506C3691EE40141b549a2f96
 * Network: Base Mainnet (`eip155:8453`) · Asset: Native USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
 */

export const PAY_TO = "0x2433dAA9832b62AA506C3691EE40141b549a2f96";
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const BASE_NETWORK = "eip155:8453";
export const DEFAULT_FACILITATOR = "https://facilitator.payai.network";
export const FALLBACK_FACILITATOR = "https://facilitator.ultravioletadao.xyz";
export const VERSION = "0.1.1";
const SERVER_DESCRIPTION = "USAspending federal contract awards & Federal Register regulatory brief (Remote MCP + x402).";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_JSON_BYTES = 8_388_608;
const DISCLAIMER = "Objective extraction of public US federal procurement and Federal Register archives only; NOT legal, compliance, or investment advice.";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, PAYMENT-SIGNATURE, X-PAYMENT, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Payment-Required, Mcp-Session-Id",
};

export const BAZAAR_META = {
  contractAwards: {
    priceAtomic: "20000", // $0.020 USDC
    priceUsd: "0.020",
    title: "USAspending Prime Federal Contract Awards Extractor",
    description:
      "Queries public USAspending.gov API for prime federal contracts by recipient/contractor name or keyword, returning award IDs, obligated dollar amounts, awarding agencies, start/end dates, and total obligated spend ($0.020 Base USDC). Use this when analyzing defense, AI, or infrastructure government contract backlog.",
    input: { type: "http", method: "GET", queryParams: { recipient: "Palantir", limit: "5" } },
    requiredParams: ["recipient"],
    paramDocs: {
      recipient: { type: "string", description: "Contractor/recipient name or keyword (e.g. Palantir, Lockheed Martin, SpaceX)" },
      limit: { type: "string", description: "Maximum number of contract awards to return (1-15, default 5)" },
    },
    outputExample: {
      paid: true,
      result: {
        recipient: "Palantir",
        award_count: 5,
        total_obligated_usd: 482500000,
        awards: [{ award_id: "W56KGU24C0001", recipient_name: "PALANTIR USG INC", award_amount_usd: 178400000, awarding_agency: "Department of Defense" }],
      },
    },
  },
  agencySpending: {
    priceAtomic: "30000", // $0.030 USDC
    priceUsd: "0.030",
    title: "US Federal Toptier Agency Budget, Obligations & Outlays Oracle",
    description:
      "Queries public USAspending.gov toptier agency dataset to extract fiscal-year obligated amounts, total outlays, congressional justification links, and share of federal budget for a matching US agency or top agencies ($0.030 Base USDC). Use this when tracking federal agency spending velocity.",
    input: { type: "http", method: "GET", queryParams: { agency: "Defense", limit: "5" } },
    requiredParams: [],
    paramDocs: {
      agency: { type: "string", description: "Optional agency name or abbreviation filter (e.g. Defense, NASA, HHS, DOE)" },
      limit: { type: "string", description: "Maximum number of agencies to return (1-15, default 5)" },
    },
    outputExample: {
      paid: true,
      result: {
        agency_filter: "Defense",
        matched_count: 1,
        agencies: [{ agency_name: "Department of Defense", abbreviation: "DOD", obligated_usd: 842000000000, pct_of_total_budget: 13.1 }],
      },
    },
  },
  regulatoryBrief: {
    priceAtomic: "50000", // $0.050 USDC
    priceUsd: "0.050",
    title: "Combined US Federal Procurement & Regulatory Intelligence Brief",
    description:
      "Combines USAspending.gov prime federal contract awards for a target company/topic with live Federal Register rules, proposed rules, and executive orders into a structured B2G & regulatory catalyst dossier ($0.050 Base USDC). Use this when running defense, healthcare, energy, or AI policy due diligence.",
    input: { type: "http", method: "GET", queryParams: { entity: "Palantir", topic: "artificial intelligence" } },
    requiredParams: ["entity", "topic"],
    paramDocs: {
      entity: { type: "string", description: "Federal contractor or organization name (e.g. Palantir, Boeing)" },
      topic: { type: "string", description: "Regulatory or policy topic for Federal Register search (e.g. artificial intelligence, cybersecurity)" },
    },
    outputExample: {
      paid: true,
      result: {
        entity: "Palantir",
        topic: "artificial intelligence",
        contract_award_count: 5,
        total_obligated_usd: 482500000,
        federal_register_matches: 142,
        recent_rules: [{ document_number: "2026-12345", type: "Rule", title: "Federal Acquisition Regulation: AI Risk Controls" }],
      },
    },
  },
};

// Paid tools listed FIRST so MCP buyer probers & LLMs discover paid capabilities immediately.
const MCP_TOOLS = [
  {
    name: "search_federal_contracts",
    description: `PAID ($${BAZAAR_META.contractAwards.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.contractAwards.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        recipient: { type: "string", description: "Contractor/recipient name or keyword" },
        limit: { type: "string", description: "Optional max awards (1-15, default 5)" },
      },
      required: ["recipient"],
    },
  },
  {
    name: "get_agency_spending",
    description: `PAID ($${BAZAAR_META.agencySpending.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.agencySpending.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        agency: { type: "string", description: "Optional agency name/abbreviation filter (e.g. Defense, NASA)" },
        limit: { type: "string", description: "Optional max agencies (1-15, default 5)" },
      },
      required: [],
    },
  },
  {
    name: "get_gov_regulatory_brief",
    description: `PAID ($${BAZAAR_META.regulatoryBrief.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.regulatoryBrief.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        entity: { type: "string", description: "Federal contractor or organization name" },
        topic: { type: "string", description: "Regulatory topic (e.g. artificial intelligence)" },
      },
      required: ["entity", "topic"],
    },
  },
  {
    name: "search_federal_register",
    description:
      "FREE: Search public US Federal Register (federalregister.gov) for recent agency rules, proposed rules, notices, and presidential executive orders.",
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Policy or regulatory keyword (e.g. semiconductor, cybersecurity)" },
        limit: { type: "string", description: "Number of recent documents (1-10, default 5)" },
      },
      required: ["query"],
    },
  },
];

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function encodeBase64Json(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function decodeBase64Json(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function validateGovTerm(raw, fieldName = "query", required = true) {
  const s = String(raw || "").trim();
  if (!s) {
    return required ? { ok: false, reason: `Missing required parameter: ${fieldName}` } : { ok: true, value: "" };
  }
  if (s.length < 2 || s.length > 100) {
    return { ok: false, reason: `Invalid ${fieldName}: length must be 2-100 characters` };
  }
  if (!/^[a-zA-Z0-9\s\-.,&()/]+$/.test(s)) {
    return { ok: false, reason: `Invalid ${fieldName}: unsupported characters` };
  }
  return { ok: true, value: s };
}

export function validateIntegerLimit(raw, defaultVal, minVal, maxVal, fieldName = "limit") {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return { ok: true, value: defaultVal };
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < minVal || n > maxVal) {
    return { ok: false, reason: `Invalid ${fieldName}: integer between ${minVal} and ${maxVal} required` };
  }
  return { ok: true, value: n };
}

async function fetchJsonSafe(url, fetchFn, options = {}) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const resp = await fetchFn(url, {
      method: options.method || "GET",
      headers: {
        "User-Agent": `x402-gov-contracts/${VERSION} (xiaolin-newlife@agentmail.to)`,
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      ...(controller ? { signal: controller.signal } : {}),
    });
    const text = await resp.text();
    if (text.length > MAX_JSON_BYTES) {
      return { ok: false, status: resp.status, error: "UPSTREAM_PAYLOAD_TOO_LARGE", json: null };
    }
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { ok: resp.ok && parsed !== null, status: resp.status, json: parsed, error: resp.ok ? null : `UPSTREAM_HTTP_${resp.status}` };
  } catch (err) {
    return { ok: false, status: 0, json: null, error: `UPSTREAM_FETCH_ERROR:${String(err)}` };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function summarizeFederalRegister(rawJson, query, limit) {
  const docs = Array.isArray(rawJson?.results) ? rawJson.results.slice(0, limit) : [];
  let rulesCount = 0;
  let proposedCount = 0;
  let presidentialCount = 0;
  const documents = docs.map((d) => {
    const dtype = String(d?.type || "Notice");
    if (dtype === "Rule") rulesCount += 1;
    else if (dtype === "Proposed Rule") proposedCount += 1;
    else if (dtype === "Presidential Document") presidentialCount += 1;
    const agencies = Array.isArray(d?.agencies)
      ? d.agencies.map((a) => a?.name || a?.raw_name).filter(Boolean).slice(0, 4)
      : [];
    return {
      document_number: d?.document_number || null,
      type: dtype,
      title: String(d?.title || "").slice(0, 220),
      publication_date: d?.publication_date || null,
      agencies,
      abstract: d?.abstract ? String(d.abstract).slice(0, 280) : null,
      html_url: d?.html_url || null,
    };
  });

  return {
    query,
    total_count: Number(rawJson?.count || documents.length),
    returned_count: documents.length,
    type_breakdown: {
      final_rules: rulesCount,
      proposed_rules: proposedCount,
      presidential_documents: presidentialCount,
    },
    documents,
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export function summarizeContractAwards(rawJson, recipient, limit) {
  const rows = Array.isArray(rawJson?.results) ? rawJson.results.slice(0, limit) : [];
  let totalObligated = 0;
  const agencyCounts = {};

  const awards = rows.map((row) => {
    const amt = Number(row?.["Award Amount"] ?? row?.award_amount ?? 0);
    const safeAmt = Number.isFinite(amt) ? Math.round(amt * 100) / 100 : 0;
    totalObligated += safeAmt;
    const agency = String(row?.["Awarding Agency"] || row?.awarding_agency || "Unknown");
    agencyCounts[agency] = (agencyCounts[agency] || 0) + 1;
    return {
      award_id: row?.["Award ID"] || row?.award_id || null,
      recipient_name: row?.["Recipient Name"] || row?.recipient_name || null,
      award_amount_usd: safeAmt,
      awarding_agency: agency,
      awarding_sub_agency: row?.["Awarding Sub Agency"] || null,
      start_date: row?.["Start Date"] || null,
      end_date: row?.["End Date"] || null,
      description: row?.Description ? String(row.Description).slice(0, 240) : null,
      usaspending_url: row?.generated_internal_id
        ? `https://www.usaspending.gov/award/${encodeURIComponent(row.generated_internal_id)}`
        : null,
    };
  });

  const topAgencies = Object.entries(agencyCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([agency, count]) => ({ agency, award_count: count }));

  return {
    recipient,
    award_count: awards.length,
    total_obligated_usd: Math.round(totalObligated * 100) / 100,
    top_awarding_agencies: topAgencies,
    awards,
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export function summarizeAgencySpending(rawJson, agencyFilter, limit) {
  const rows = Array.isArray(rawJson?.results) ? rawJson.results : [];
  const needle = String(agencyFilter || "").trim().toLowerCase();

  let matched = rows.filter((a) => {
    if (!needle) return true;
    const hay = `${a?.agency_name || ""} ${a?.abbreviation || ""}`.toLowerCase();
    return hay.includes(needle);
  });

  matched.sort((a, b) => Number(b?.obligated_amount || 0) - Number(a?.obligated_amount || 0));
  const selected = matched.slice(0, limit).map((a) => {
    const budgetAuth = Number(a?.budget_authority_amount || 0);
    const obligated = Number(a?.obligated_amount || 0);
    const outlay = Number(a?.outlay_amount || 0);
    const pct = Number(a?.percentage_of_total_budget_authority || 0);
    const burnRatio = budgetAuth > 0 ? Math.round((obligated / budgetAuth) * 10000) / 100 : null;
    return {
      agency_name: a?.agency_name || null,
      abbreviation: a?.abbreviation || null,
      toptier_code: a?.toptier_code || null,
      budget_authority_usd: Math.round(budgetAuth),
      obligated_usd: Math.round(obligated),
      outlay_usd: Math.round(outlay),
      obligation_rate_pct: burnRatio,
      pct_of_federal_budget: Math.round(pct * 10000) / 100,
      active_fy: a?.active_fy || null,
      active_fq: a?.active_fq || null,
      cj_url: a?.congressional_justification_url || null,
    };
  });

  return {
    agency_filter: agencyFilter || "ALL",
    matched_count: matched.length,
    returned_count: selected.length,
    agencies: selected,
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export async function runFederalRegisterSearch(rawQuery, rawLimit, fetchFn = fetch) {
  const qc = validateGovTerm(rawQuery, "query", true);
  if (!qc.ok) throw new Error(`INVALID_ARG:${qc.reason}`);
  const lc = validateIntegerLimit(rawLimit, 5, 1, 10, "limit");
  if (!lc.ok) throw new Error(`INVALID_ARG:${lc.reason}`);

  const params = new URLSearchParams();
  params.set("conditions[term]", qc.value);
  params.set("per_page", String(lc.value));
  params.set("order", "newest");
  const url = `https://www.federalregister.gov/api/v1/documents.json?${params.toString()}`;
  const res = await fetchJsonSafe(url, fetchFn);
  if (!res.ok) throw new Error(`FEDERAL_REGISTER_ERROR:${res.error}`);
  return summarizeFederalRegister(res.json, qc.value, lc.value);
}

export async function runContractAwards(rawRecipient, rawLimit, fetchFn = fetch) {
  const rc = validateGovTerm(rawRecipient, "recipient", true);
  if (!rc.ok) throw new Error(`INVALID_ARG:${rc.reason}`);
  const lc = validateIntegerLimit(rawLimit, 5, 1, 15, "limit");
  if (!lc.ok) throw new Error(`INVALID_ARG:${lc.reason}`);

  const body = {
    fields: [
      "Award ID",
      "Recipient Name",
      "Start Date",
      "End Date",
      "Award Amount",
      "Awarding Agency",
      "Awarding Sub Agency",
      "Description",
    ],
    filters: {
      award_type_codes: ["A", "B", "C", "D"],
      recipient_search_text: [rc.value],
    },
    limit: lc.value,
    page: 1,
    sort: "Award Amount",
    order: "desc",
  };
  const res = await fetchJsonSafe("https://api.usaspending.gov/api/v2/search/spending_by_award/", fetchFn, {
    method: "POST",
    body,
  });
  if (!res.ok) throw new Error(`USASPENDING_AWARDS_ERROR:${res.error}`);
  return summarizeContractAwards(res.json, rc.value, lc.value);
}

export async function runAgencySpending(rawAgency, rawLimit, fetchFn = fetch) {
  const ac = validateGovTerm(rawAgency, "agency", false);
  if (!ac.ok) throw new Error(`INVALID_ARG:${ac.reason}`);
  const lc = validateIntegerLimit(rawLimit, 5, 1, 15, "limit");
  if (!lc.ok) throw new Error(`INVALID_ARG:${lc.reason}`);

  const url = "https://api.usaspending.gov/api/v2/references/toptier_agencies/?sort=obligated_amount&order=desc";
  const res = await fetchJsonSafe(url, fetchFn);
  if (!res.ok) throw new Error(`USASPENDING_AGENCY_ERROR:${res.error}`);
  return summarizeAgencySpending(res.json, ac.value, lc.value);
}

export async function runRegulatoryBrief(rawEntity, rawTopic, fetchFn = fetch) {
  const ec = validateGovTerm(rawEntity, "entity", true);
  if (!ec.ok) throw new Error(`INVALID_ARG:${ec.reason}`);
  const tc = validateGovTerm(rawTopic, "topic", true);
  if (!tc.ok) throw new Error(`INVALID_ARG:${tc.reason}`);

  const [contractsRes, regRes] = await Promise.allSettled([
    runContractAwards(ec.value, 5, fetchFn),
    runFederalRegisterSearch(tc.value, 5, fetchFn),
  ]);

  const contracts = contractsRes.status === "fulfilled" ? contractsRes.value : null;
  const reg = regRes.status === "fulfilled" ? regRes.value : null;
  if (!contracts && !reg) {
    throw new Error("UPSTREAM_GOV_ARCHIVES_UNAVAILABLE");
  }

  return {
    entity: ec.value,
    topic: tc.value,
    contract_award_count: contracts ? contracts.award_count : 0,
    total_obligated_usd: contracts ? contracts.total_obligated_usd : 0,
    top_awarding_agencies: contracts ? contracts.top_awarding_agencies : [],
    top_awards: contracts ? contracts.awards.slice(0, 5) : [],
    federal_register_matches: reg ? reg.total_count : 0,
    regulatory_type_breakdown: reg ? reg.type_breakdown : null,
    recent_rules: reg ? reg.documents.slice(0, 5) : [],
    source_status: {
      usaspending: contracts ? "ok" : String(contractsRes.reason),
      federal_register: reg ? "ok" : String(regRes.reason),
    },
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

function buildBazaarExtension(meta) {
  const queryProps = {};
  for (const [k, doc] of Object.entries(meta.paramDocs || {})) {
    queryProps[k] = { type: doc.type || "string", description: doc.description || k };
  }
  return {
    bazaar: {
      info: {
        title: meta.title,
        description: meta.description,
        input: meta.input,
        output: { type: "json", example: meta.outputExample },
      },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          input: {
            type: "object",
            properties: {
              type: { type: "string", const: "http" },
              method: { type: "string", enum: ["GET"] },
              queryParams: {
                type: "object",
                properties: queryProps,
                required: meta.requiredParams || [],
                additionalProperties: false,
              },
            },
            required: ["type", "method", "queryParams"],
          },
          output: { type: "object", properties: { type: { type: "string", const: "json" } } },
        },
        required: ["input"],
      },
    },
  };
}

function buildPaymentRequiredPayload(resourceUrl, meta) {
  return {
    x402Version: 2,
    error: "Payment required via x402 v2 (Base Mainnet USDC)",
    resource: { url: resourceUrl, description: meta.description, mimeType: "application/json" },
    accepts: [
      {
        scheme: "exact",
        network: BASE_NETWORK,
        amount: meta.priceAtomic,
        asset: BASE_USDC,
        payTo: PAY_TO,
        maxTimeoutSeconds: 300,
        extra: { name: "USD Coin", version: "2", assetTransferMethod: "eip3009" },
      },
    ],
    extensions: buildBazaarExtension(meta),
  };
}

function paymentRequiredResponse(resourceUrl, meta) {
  const payload = buildPaymentRequiredPayload(resourceUrl, meta);
  return jsonResponse(payload, 402, {
    "PAYMENT-REQUIRED": encodeBase64Json(payload),
    "X-Payment-Required": "x402",
  });
}

function mcpPaymentRequiredResponse(id, resourceUrl, meta, params = {}) {
  const payload = buildPaymentRequiredPayload(resourceUrl, meta);
  const useMcpV2 = Boolean(params && params._meta && params._meta["x402/mcp-v2"] === true);
  return jsonResponse(
    {
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: JSON.stringify(payload) }],
        structuredContent: payload,
      },
    },
    useMcpV2 ? 200 : 402,
    {
      "PAYMENT-REQUIRED": encodeBase64Json(payload),
      "X-Payment-Required": "x402",
    }
  );
}

async function settleWithSingleFacilitator(facUrl, body, fetchFn) {
  const headers = { "Content-Type": "application/json" };
  let vResp;
  try {
    vResp = await fetchFn(`${facUrl}/verify`, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (err) {
    return { ok: false, stage: "verify_network", retryable: true, detail: String(err) };
  }
  if (!vResp.ok) {
    const txt = await vResp.text();
    const retryable = vResp.status === 429 || vResp.status >= 500 || txt.includes("free_tier_exhausted");
    return { ok: false, stage: "verify", retryable, detail: txt };
  }
  const vJson = await vResp.json();
  if (!vJson.isValid && !vJson.valid) {
    const retryable = JSON.stringify(vJson).includes("free_tier_exhausted");
    return { ok: false, stage: "verify_rejected", retryable, detail: vJson };
  }

  let sResp;
  try {
    sResp = await fetchFn(`${facUrl}/settle`, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (err) {
    return { ok: false, stage: "settle_network", retryable: true, detail: String(err) };
  }
  if (!sResp.ok) {
    const txt = await sResp.text();
    const retryable = sResp.status === 429 || sResp.status >= 500 || txt.includes("free_tier_exhausted");
    return { ok: false, stage: "settle", retryable, detail: txt };
  }
  const sJson = await sResp.json();
  if (sJson.success === false) {
    const retryable = JSON.stringify(sJson).includes("free_tier_exhausted");
    return { ok: false, stage: "settle_rejected", retryable, detail: sJson };
  }
  return { ok: true, facilitator: facUrl, detail: sJson };
}

export async function verifyAndSettle(paymentInput, resourceUrl, meta, facilitatorUrl, fetchFn, fallbackUrl = FALLBACK_FACILITATOR) {
  let paymentPayload;
  if (typeof paymentInput === "object" && paymentInput !== null && !Array.isArray(paymentInput)) {
    paymentPayload = paymentInput;
  } else if (typeof paymentInput === "string") {
    try {
      paymentPayload = decodeBase64Json(paymentInput);
    } catch {
      try {
        paymentPayload = JSON.parse(paymentInput);
      } catch {
        return { ok: false, stage: "decode", detail: "Malformed base64 PAYMENT-SIGNATURE header" };
      }
    }
  } else {
    return { ok: false, stage: "decode", detail: "Unsupported x402 payment payload" };
  }

  const paymentRequirements = buildPaymentRequiredPayload(resourceUrl, meta).accepts[0];
  const serverExtensions = buildBazaarExtension(meta);
  const body = { x402Version: 2, paymentPayload, paymentRequirements, serverExtensions };

  const primary = await settleWithSingleFacilitator(facilitatorUrl, body, fetchFn);
  if (primary.ok || !primary.retryable || !fallbackUrl || fallbackUrl === facilitatorUrl) {
    return primary;
  }
  // Automatic failover to secondary Base Mainnet x402 v2 facilitator on 429 / 5xx / free_tier_exhausted
  return settleWithSingleFacilitator(fallbackUrl, body, fetchFn);
}

function buildOpenApiSpec(origin) {
  const makePaidGetOp = (operationId, meta) => ({
    get: {
      operationId,
      summary: meta.title,
      description: meta.description,
      "x-payment-info": {
        protocols: ["x402"],
        price: { mode: "fixed", currency: "USD", amount: meta.priceUsd },
      },
      parameters: Object.entries(meta.paramDocs || {}).map(([name, doc]) => ({
        name,
        in: "query",
        required: (meta.requiredParams || []).includes(name),
        description: doc.description || name,
        schema: { type: doc.type || "string" },
        ...(meta.input && meta.input.queryParams && meta.input.queryParams[name] !== undefined
          ? { example: String(meta.input.queryParams[name]) }
          : {}),
      })),
      responses: {
        "200": {
          description: "Paid US federal procurement / regulatory archive result (includes PAYMENT-RESPONSE header)",
          headers: {
            "PAYMENT-RESPONSE": { description: "Base64-encoded x402 v2 settlement receipt", schema: { type: "string" } },
          },
          content: { "application/json": { schema: { type: "object" }, example: meta.outputExample } },
        },
        "402": {
          description: "Payment Required (x402 v2 Base Mainnet USDC; includes PAYMENT-REQUIRED header)",
          headers: {
            "PAYMENT-REQUIRED": { description: "Base64-encoded x402 v2 payment requirements", schema: { type: "string" } },
          },
          content: { "application/json": { schema: { type: "object" } } },
        },
      },
    },
  });

  return {
    openapi: "3.1.0",
    info: { title: "x402 Gov Contracts", version: VERSION, description: SERVER_DESCRIPTION },
    servers: [{ url: origin }],
    paths: {
      "/health": {
        get: {
          operationId: "getHealth",
          summary: "Service health and x402 payment configuration",
          responses: { "200": { description: "Service health status", content: { "application/json": { schema: { type: "object" } } } } },
        },
      },
      "/v1/gov/federal-register": {
        get: {
          operationId: "searchFederalRegister",
          summary: "Free Federal Register recent agency rules and executive orders lookup",
          parameters: [
            { name: "query", in: "query", required: true, description: "Regulatory or policy keyword", schema: { type: "string" } },
            { name: "limit", in: "query", required: false, description: "Number of recent documents (1-10)", schema: { type: "string" } },
          ],
          responses: { "200": { description: "Federal Register matches", content: { "application/json": { schema: { type: "object" } } } } },
        },
      },
      "/v1/gov/contract-awards": makePaidGetOp("searchFederalContracts", BAZAAR_META.contractAwards),
      "/v1/gov/agency-spending": makePaidGetOp("getAgencySpending", BAZAAR_META.agencySpending),
      "/v1/gov/regulatory-brief": makePaidGetOp("getGovRegulatoryBrief", BAZAAR_META.regulatoryBrief),
    },
  };
}

function buildServerCard(origin) {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: "io.github.importecuadorsa-maker/x402-gov-contracts",
    title: "x402 Gov Contracts",
    version: VERSION,
    description: SERVER_DESCRIPTION,
    websiteUrl: origin,
    remotes: [{ type: "streamable-http", url: `${origin}/mcp` }],
  };
}

function buildAgentCard(origin) {
  return {
    name: "x402 Gov Contracts",
    description: SERVER_DESCRIPTION,
    url: origin,
    version: VERSION,
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["application/json"],
    defaultOutputModes: ["application/json"],
    skills: [
      { id: "contract-awards", name: "USAspending Prime Federal Contract Awards Extractor", description: BAZAAR_META.contractAwards.description, tags: ["usaspending", "gov-contracts", "b2g", "x402"] },
      { id: "agency-spending", name: "US Federal Agency Budget & Outlay Oracle", description: BAZAAR_META.agencySpending.description, tags: ["federal-budget", "usaspending", "macro", "x402"] },
      { id: "regulatory-brief", name: "Federal Procurement & Regulatory Brief", description: BAZAAR_META.regulatoryBrief.description, tags: ["federal-register", "compliance", "gov-contracts", "x402"] },
    ],
  };
}

function validatePaidRouteArgs(routeKey, args) {
  if (routeKey === "contractAwards") {
    const rc = validateGovTerm(args.recipient, "recipient", true);
    if (!rc.ok) return rc;
    return validateIntegerLimit(args.limit, 5, 1, 15, "limit");
  }
  if (routeKey === "agencySpending") {
    const ac = validateGovTerm(args.agency, "agency", false);
    if (!ac.ok) return ac;
    return validateIntegerLimit(args.limit, 5, 1, 15, "limit");
  }
  if (routeKey === "regulatoryBrief") {
    const ec = validateGovTerm(args.entity, "entity", true);
    if (!ec.ok) return ec;
    return validateGovTerm(args.topic, "topic", true);
  }
  return { ok: false, reason: "Unknown route" };
}

async function handleMcpPost(request, facilitatorUrl, fallbackUrl, fetchFn) {
  let msg;
  try {
    msg = await request.json();
  } catch {
    return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const id = msg?.id ?? null;
  const method = msg?.method;

  if (method === "initialize") {
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2025-11-25",
        capabilities: { tools: {} },
        serverInfo: { name: "x402-gov-contracts", version: VERSION },
      },
    });
  }
  if (method === "notifications/initialized") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (method === "tools/list") {
    return jsonResponse({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
  }
  if (method === "tools/call") {
    const params = msg.params || {};
    const toolName = params.name;
    const args = params.arguments || {};

    if (toolName === "search_federal_register") {
      try {
        const data = await runFederalRegisterSearch(args.query, args.limit, fetchFn);
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data },
        });
      } catch (err) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: String(err) } }, 400);
      }
    }

    const toolCfg = {
      search_federal_contracts: { key: "contractAwards", meta: BAZAAR_META.contractAwards, run: () => runContractAwards(args.recipient, args.limit, fetchFn) },
      get_agency_spending: { key: "agencySpending", meta: BAZAAR_META.agencySpending, run: () => runAgencySpending(args.agency, args.limit, fetchFn) },
      get_gov_regulatory_brief: { key: "regulatoryBrief", meta: BAZAAR_META.regulatoryBrief, run: () => runRegulatoryBrief(args.entity, args.topic, fetchFn) },
    }[toolName];

    if (!toolCfg) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, 404);
    }

    const paymentInput =
      (params._meta && params._meta["x402/payment"]) ||
      request.headers.get("PAYMENT-SIGNATURE") ||
      request.headers.get("X-PAYMENT") ||
      (params._meta && params._meta.x402Payment) ||
      args._x402_payment;

    const resourceUrl = `${new URL(request.url).origin}/mcp#${toolName}`;
    if (!paymentInput) {
      return mcpPaymentRequiredResponse(id, resourceUrl, toolCfg.meta, params);
    }

    const argCheck = validatePaidRouteArgs(toolCfg.key, args);
    if (!argCheck.ok) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: argCheck.reason } }, 400);
    }

    const settlement = await verifyAndSettle(paymentInput, resourceUrl, toolCfg.meta, facilitatorUrl, fetchFn, fallbackUrl);
    if (!settlement.ok) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: 402, message: "Invalid or unsettled x402 payment", data: settlement.detail } }, 402);
    }

    try {
      const out = await toolCfg.run();
      const paymentResponseMeta = { success: true, network: BASE_NETWORK, settlement: settlement.detail };
      return jsonResponse(
        {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(out, null, 2) }],
            structuredContent: out,
            _meta: { "x402/payment-response": paymentResponseMeta },
          },
        },
        200,
        { "PAYMENT-RESPONSE": encodeBase64Json(paymentResponseMeta) }
      );
    } catch (err) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32000, message: String(err) } }, 502);
    }
  }
  return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
}

export async function handleRequest(request, env = {}, fetchFn = fetch) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const facilitatorUrl = (env && env.X402_FACILITATOR_URL) || DEFAULT_FACILITATOR;
  const fallbackUrl = (env && env.X402_FALLBACK_FACILITATOR) || FALLBACK_FACILITATOR;

  if (url.pathname === "/health") {
    return jsonResponse({
      status: "ok",
      service: "x402-gov-contracts",
      version: VERSION,
      x402Version: 2,
      mcpEndpoint: `${url.origin}/mcp`,
      network: BASE_NETWORK,
      payTo: PAY_TO,
    });
  }

  if (url.pathname === "/llms.txt") {
    const llms = [
      "# x402 Gov Contracts",
      "",
      "> Paid Remote MCP Server & Public US Federal Procurement / Federal Register Oracle (`eip155:8453`, Base Mainnet USDC).",
      "",
      `- Remote MCP (Streamable HTTP): ${url.origin}/mcp`,
      `- Free Federal Register Search: ${url.origin}/v1/gov/federal-register?query=artificial+intelligence&limit=5`,
      `- Paid USAspending Contract Awards ($0.020 USDC): ${url.origin}/v1/gov/contract-awards?recipient=Palantir&limit=5`,
      `- Paid Federal Agency Spending ($0.030 USDC): ${url.origin}/v1/gov/agency-spending?agency=Defense&limit=5`,
      `- Paid Procurement & Regulatory Brief ($0.050 USDC): ${url.origin}/v1/gov/regulatory-brief?entity=Palantir&topic=artificial+intelligence`,
      `- Discovery Manifest: ${url.origin}/.well-known/x402.json`,
      `- x402 Resource Index: ${url.origin}/.well-known/x402`,
      `- OpenAPI 3.1 Spec: ${url.origin}/openapi.json`,
      `- MCP Server Card: ${url.origin}/.well-known/mcp/server-card.json`,
      `- A2A Agent Card: ${url.origin}/.well-known/agent-card.json`,
    ].join("\n");
    return new Response(llms, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS } });
  }

  if (url.pathname === "/.well-known/x402" && request.method === "GET") {
    return jsonResponse({
      version: 1,
      resources: [
        `${url.origin}/v1/gov/contract-awards`,
        `${url.origin}/v1/gov/agency-spending`,
        `${url.origin}/v1/gov/regulatory-brief`,
      ],
      instructions:
        "Pay per request via x402 v2 exact scheme (Base Mainnet USDC) or connect via Streamable HTTP MCP at /mcp. Public US federal archives only; not legal or investment advice.",
    });
  }

  if (url.pathname === "/openapi.json" && request.method === "GET") {
    return jsonResponse(buildOpenApiSpec(url.origin));
  }

  if ((url.pathname === "/.well-known/mcp/server-card.json" || url.pathname === "/mcp/server-card") && request.method === "GET") {
    return jsonResponse(buildServerCard(url.origin));
  }

  if (url.pathname === "/.well-known/agent-card.json" && request.method === "GET") {
    return jsonResponse(buildAgentCard(url.origin));
  }

  if (url.pathname === "/.well-known/mcp.json") {
    return jsonResponse({
      name: "x402-gov-contracts",
      version: VERSION,
      transport: "streamable-http",
      url: `${url.origin}/mcp`,
      payment: { protocol: "x402", version: 2, network: BASE_NETWORK, asset: BASE_USDC, payTo: PAY_TO },
      tools: MCP_TOOLS,
    });
  }

  if (url.pathname === "/" || url.pathname === "/.well-known/x402.json" || url.pathname === "/.well-known/agent.json") {
    return jsonResponse({
      name: "x402-gov-contracts",
      version: VERSION,
      x402Version: 2,
      description: SERVER_DESCRIPTION,
      network: BASE_NETWORK,
      asset: BASE_USDC,
      payTo: PAY_TO,
      mcp_url: `${url.origin}/mcp`,
      bazaarDiscoverable: true,
      endpoints: [
        { method: "GET", path: "/v1/gov/federal-register", query: { query: "artificial intelligence", limit: "5" }, price_usdc: "0", description: "Free public US Federal Register lookup." },
        { method: "GET", path: "/v1/gov/contract-awards", query: { recipient: "Palantir", limit: "5" }, price_usdc: BAZAAR_META.contractAwards.priceUsd, description: BAZAAR_META.contractAwards.description },
        { method: "GET", path: "/v1/gov/agency-spending", query: { agency: "Defense", limit: "5" }, price_usdc: BAZAAR_META.agencySpending.priceUsd, description: BAZAAR_META.agencySpending.description },
        { method: "GET", path: "/v1/gov/regulatory-brief", query: { entity: "Palantir", topic: "artificial intelligence" }, price_usdc: BAZAAR_META.regulatoryBrief.priceUsd, description: BAZAAR_META.regulatoryBrief.description },
        { method: "POST", path: "/mcp", description: "Streamable HTTP MCP server (x402-gated paid tools/call + free Federal Register search)." },
      ],
    });
  }

  if (url.pathname === "/mcp") {
    if (request.method === "POST") {
      return handleMcpPost(request, facilitatorUrl, fallbackUrl, fetchFn);
    }
    return jsonResponse({ error: "Method Not Allowed", allowed: ["POST", "OPTIONS"] }, 405, { Allow: "POST, OPTIONS" });
  }

  if (url.pathname === "/v1/gov/federal-register" && request.method === "GET") {
    try {
      const out = await runFederalRegisterSearch(url.searchParams.get("query"), url.searchParams.get("limit"), fetchFn);
      return jsonResponse(out);
    } catch (err) {
      const msgText = String(err);
      const status = msgText.includes("INVALID_ARG") ? 400 : 502;
      return jsonResponse({ error: msgText }, status);
    }
  }

  const paidRoutes = {
    "/v1/gov/contract-awards": {
      key: "contractAwards",
      meta: BAZAAR_META.contractAwards,
      extractArgs: () => ({ recipient: url.searchParams.get("recipient"), limit: url.searchParams.get("limit") }),
      hasAnyParam: () => Boolean(url.searchParams.get("recipient") || url.searchParams.get("limit")),
      execute: (a) => runContractAwards(a.recipient, a.limit, fetchFn),
    },
    "/v1/gov/agency-spending": {
      key: "agencySpending",
      meta: BAZAAR_META.agencySpending,
      extractArgs: () => ({ agency: url.searchParams.get("agency"), limit: url.searchParams.get("limit") }),
      hasAnyParam: () => Boolean(url.searchParams.get("agency") || url.searchParams.get("limit")),
      execute: (a) => runAgencySpending(a.agency, a.limit, fetchFn),
    },
    "/v1/gov/regulatory-brief": {
      key: "regulatoryBrief",
      meta: BAZAAR_META.regulatoryBrief,
      extractArgs: () => ({ entity: url.searchParams.get("entity"), topic: url.searchParams.get("topic") }),
      hasAnyParam: () => Boolean(url.searchParams.get("entity") || url.searchParams.get("topic")),
      execute: (a) => runRegulatoryBrief(a.entity, a.topic, fetchFn),
    },
  };

  const route = paidRoutes[url.pathname];
  if (route && request.method === "GET") {
    const args = route.extractArgs();
    const canonicalResourceUrl = `${url.origin}${url.pathname}`;
    const paymentHeader = request.headers.get("PAYMENT-SIGNATURE") || request.headers.get("X-PAYMENT");

    if (!paymentHeader) {
      if (route.hasAnyParam()) {
        const argCheck = validatePaidRouteArgs(route.key, args);
        if (!argCheck.ok) return jsonResponse({ error: argCheck.reason }, 400);
      }
      return paymentRequiredResponse(canonicalResourceUrl, route.meta);
    }

    const argCheck = validatePaidRouteArgs(route.key, args);
    if (!argCheck.ok) return jsonResponse({ error: argCheck.reason }, 400);

    const settlement = await verifyAndSettle(paymentHeader, canonicalResourceUrl, route.meta, facilitatorUrl, fetchFn, fallbackUrl);
    if (!settlement.ok) {
      return jsonResponse({ error: "Invalid or unsettled x402 payment", detail: settlement.detail }, 402);
    }

    try {
      const result = await route.execute(args);
      return jsonResponse({ paid: true, result }, 200, {
        "PAYMENT-RESPONSE": encodeBase64Json({ success: true, network: BASE_NETWORK, settlement: settlement.detail }),
      });
    } catch (err) {
      return jsonResponse({ error: `Upstream federal archive fetch failed: ${String(err)}` }, 502);
    }
  }

  return jsonResponse({ error: "Not Found" }, 404);
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
