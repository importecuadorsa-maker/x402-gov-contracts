# x402 Gov Contracts (`v0.1.0`)

**Paid Remote MCP Server & Public US Federal Procurement / Federal Register Oracle (`eip155:8453`, Base Mainnet USDC)**

Live endpoint: `https://x402-gov-contracts.xiaolin-tools.workers.dev`
Remote MCP (Streamable HTTP): `https://x402-gov-contracts.xiaolin-tools.workers.dev/mcp`

## Endpoints & Pricing (Base Mainnet Native USDC)

| Route | MCP Tool | Price | Description |
| :--- | :--- | :---: | :--- |
| `GET /v1/gov/federal-register` | `search_federal_register` | **FREE** | Recent Federal Register rules, proposed rules, and presidential executive orders |
| `GET /v1/gov/contract-awards` | `search_federal_contracts` | `$0.020` | USAspending.gov prime federal contract awards by recipient/contractor |
| `GET /v1/gov/agency-spending` | `get_agency_spending` | `$0.030` | USAspending.gov toptier federal agency obligations, outlays & budget share |
| `GET /v1/gov/regulatory-brief` | `get_gov_regulatory_brief` | `$0.050` | Combined USAspending prime contracts + Federal Register regulatory brief |

## Settlement & Resilience
- **Network**: Base Mainnet (`eip155:8453`) · **Asset**: Native USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- **Payee**: `0x2433dAA9832b62AA506C3691EE40141b549a2f96` (ERC-8004 `#1241949`, ERC-8021 `bc_x8zpkdrf`)
- **Facilitator Failover**: Primary PayAI (`https://facilitator.payai.network`) with automatic failover to Ultravioleta DAO (`https://facilitator.ultravioletadao.xyz`) on transient `429`/`5xx`/`free_tier_exhausted`.

> **Disclaimer**: Objective extraction of public US federal procurement and Federal Register open-data archives only; NOT legal, compliance, or investment advice.
