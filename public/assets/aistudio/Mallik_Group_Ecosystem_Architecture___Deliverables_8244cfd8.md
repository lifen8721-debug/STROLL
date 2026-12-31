# MALLIK GROUP — GLOBAL HUMANITY INTELLIGENCE ECOSYSTEM
## Master Architectural Blueprint & First Deliverables (G7 Framework)

**Parent Organization:** Mallik Group  
**Flagship Platform:** Mallik Global Marketplace (MGM)  
**Operating System:** Mallik Group Operating System (MGOS)  
**Mission:** Technology for Humanity — *One World. One Humanity. Infinite Possibilities.*  
**Copyright:** © 2026 Niraj Malik

---

## 1. Complete Ecosystem Architecture

The Mallik Group Ecosystem is engineered as a **modular, event-driven, zero-trust, multi-region microservices architecture** decoupled from the frontend experience layer. This guarantees that basic commerce remains fast and accessible on low-bandwidth smartphones while supporting rich spatial computing (3D/WebXR) and autonomous AI orchestration.

```text
+-----------------------------------------------------------------------+
|                       PRESENTATION & ACCESS LAYER                     |
|  [2D Responsive Web/PWA]  [3D Spatial Mall (WebGL/WebGPU)]  [Mobile]  |
|  [Universal Language UI (RTL/LTR, Voice, Accessibility)]              |
+-----------------------------------+-----------------------------------+
                                    | (HTTPS / WSS / GraphQL / REST)
+-----------------------------------v-----------------------------------+
|                   EDGE, SECURITY & API GATEWAY LAYER                  |
|  [WAF & DDoS Protection] [Rate Limiter] [OAuth2/OIDC & MFA]           |
|  [Geo-Routing & CDN]     [API Gateway]  [Language Detection Proxy]    |
+-----------------------------------+-----------------------------------+
                                    |
        +---------------------------+---------------------------+
        |                           |                           |
+-------v-------+           +-------v-------+           +-------v-------+
|   MGM CORE    |           |   MGOS CORE   |           |   AI AGENT    |
|  (Marketplace)|           |  (Operating   |           |    NETWORK    |
|  - Catalog    |           |    System)    |           | - Orchestrator|
|  - Cart/Order |<--------->| - IAM / Org   |<--------->| - 12 Special  |
|  - Seller Hub |   Event   | - CRM / HR    |   gRPC /  |   Agents      |
|  - 3D Assets  |    Bus    | - Finance/BI  |   Async   | - Tool Sandbox|
|  - Logistics  |  (Kafka/  | - Workflows   |   Queues  | - Audit Log   |
+-------+-------+   Redis)  +-------+-------+           +-------+-------+
        |                           |                           |
+-------v---------------------------v---------------------------v-------+
|                       DATA & PERSISTENCE LAYER                        |
|  [PostgreSQL Cluster (Multi-AZ)] [Redis (Cache/Sessions/Queues)]      |
|  [Object Storage S3/R2 (glTF/GLB, Media)] [Vector DB (RAG/Search)]    |
|  [Immutable Audit Ledger]                                             |
+-----------------------------------------------------------------------+
```

### Core Architectural Principles
* **Progressive Enhancement:** 2D commerce is the baseline; 3D spatial computing is an optional, lazily-loaded enhancement.
* **Domain-Driven Design (DDD):** Bounded contexts isolate Identity, Marketplace, Finance, Logistics, MGOS, and AI Agents.
* **Zero-Trust Security:** Every internal service-to-service call requires mutual TLS (mTLS) and short-lived scoped tokens.
* **Human-in-the-Loop Governance:** Autonomous agents propose and execute low-risk workflows; financial transfers, legal filings, production deployments, and high-value disputes require explicit human authorization.

---

## 2. Mallik Group Seventh-Generation (G7) Technology Framework

*Note: G7 is Mallik Group's internal evolutionary architecture taxonomy for generational software longevity. It is **not** an official telecommunications standard (such as 5G/6G).*

| Generation | Layer Name | Core Capabilities | Future-Readiness Extensions |
| :--- | :--- | :--- | :--- |
| **G1** | **Digital Services** | Core web/mobile apps, accessible 2D e-commerce, digital identity, basic CRUD services. | Offline-first PWAs, low-bandwidth edge rendering. |
| **G2** | **Connected Cloud Infrastructure** | Multi-region cloud orchestration, CDN, automated backups, containerized microservices. | Edge computing nodes, future high-speed network protocols. |
| **G3** | **Artificial Intelligence** | Multilingual NLP, semantic search, demand forecasting, fraud anomaly detection. | Hybrid on-device/cloud inference, multimodal foundation models. |
| **G4** | **Autonomous Agent Coordination** | Central Coordinator + 12 specialist agents operating within strict RBAC sandboxes. | Multi-agent negotiation, robotics warehouse API integrations. |
| **G5** | **Immersive 3D & Spatial Computing** | Interactive 3D malls, WebGL/WebGPU virtual stores, glTF/GLB 360° product inspection, WebXR. | Digital twins for logistics/factories, AR try-on standards. |
| **G6** | **Interconnected Global Intelligence** | Cross-border commerce routing, universal language translation preserving originals, global telemetry. | Decentralized identity verification, cross-platform data federation. |
| **G7** | **Adaptive, Human-Governed Intelligence** | Self-improving system proposals with immutable audit logs, human-governed ethical alignment, Humanity Division impact tracking. | Post-quantum cryptography readiness when commercially practical. |

---

## 3. System Dependency Map

```text
[Identity & IAM (MGOS)]
   ├──> [MGM Marketplace] (Users, Sellers, Admins)
   ├──> [AI Agent Network] (Agent Identities & Scoped Permissions)
   └──> [Audit & Compliance Log] (Immutable Event Recording)

[MGM Product Catalog]
   ├──> [3D Asset Pipeline] (glTF/GLB + LOD Optimization)
   ├──> [Universal Language Engine] (Original + Translated Descriptions)
   └──> [Vector Search Index] (Buyer Discovery & Chatbot RAG)

[Order & Checkout Service]
   ├──> [Payment Gateway Adapter] (Sandbox/Licensed PSPs; Zero raw card storage)
   ├──> [Logistics & Customs Adapter] (Rates, Tracking, Returns)
   ├──> [MGOS Accounting & Ledger] (Escrow separation, Seller Settlements)
   └──> [Customer Support Chatbot & Logistics Agent] (Real-time Status)
```

---

## 4. AI Agent Organization Chart & Governance

All 12 specialist agents operate under the **Central Coordinator Agent**. Agents communicate through typed JSON schemas over an internal message bus, never share unrestricted database credentials, and log every action to an append-only audit trail.

```text
                    [HUMAN GOVERNANCE BOARD & ESCALATION DESK]
                                        |
                          [A. CENTRAL COORDINATOR AGENT]
             (Task Decomposition, Routing, Verification, Circuit Breaker)
                                        |
   +--------------------+---------------+---------------+--------------------+
   |                    |                               |                    |
[COMMERCE & OPS]    [FINANCE & RISK]              [INTELLIGENCE]      [HUMANITY & GROWTH]
- B. Support Agent  - F. Finance Agent            - K. Research Agent - J. Marketing Agent
- C. Seller Agent   - G. Security Agent           - E. Sales Agent    - L. Humanity Agent
- D. Buyer Assist   - H. Legal Research Agent*    - I. Logistics Agent
```
*\*Legal Research Agent prepares compliance checklists only; it never impersonates legal counsel or issues binding legal decisions.*

### Mandatory Agent Controls
1. **Least-Privilege RBAC:** Agents invoke explicit API tools (e.g., `get_order_status(order_id)`), never raw SQL.
2. **Anti-Hallucination Grounding:** Product, price, stock, and order responses must cite verified database IDs. Agents are strictly prohibited from fabricating completed actions or financial metrics.
3. **Human Escalation Triggers:** Confidence score $< 0.75$, refund request above policy threshold, security alert severity `HIGH`, legal/regulatory ambiguity, or explicit user request for a human.

---

## 5. Central Customer Chatbot & Support Workflows

```text
[Customer Message (Text/Voice)]
        |
        v
[1. Language Detection & PII Redaction Proxy]
        |
        v
[2. Central Customer Chatbot (Natural Language Intent Classifier)]
        |
        +---> [Product Discovery] ---> Buyer Assistant Agent ---> Verified Catalog API
        +---> [Order/Return Query] --> Auth Check --> Support/Logistics Agent --> Order API
        +---> [Complex / Disputed] --> Create Support Ticket --> Human Agent Queue
        +---> [Consent Check] -------> Load/Save Preferences (Only if explicit opt-in)
        |
        v
[3. Response Translation (Preserving Original Reference) + Citation Check]
        |
        v
[Deliver to Customer (Web/Mobile/3D Mall)]
```

---

## 6. Immersive 3D Marketplace Design

To ensure ordinary smartphones can browse without crashing or overheating, the 3D engine follows a **Mobile-First Performance Budget**.

### Technology Stack
* **Core Renderer:** Three.js + React Three Fiber (R3F) + Drei.
* **Graphics API:** WebGPU (where supported) with automatic fallback to WebGL 2.0.
* **Asset Format:** Compressed `glTF 2.0` / `GLB` utilizing **Draco** (geometry compression) and **KTX2/Basis Universal** (GPU texture compression).
* **AR/VR Extension:** WebXR Device API (opt-in button; never blocks initial load).

### Performance Budgets (Mobile Baseline)
* **Max Asset Size per Product:** $\le 3\text{ MB}$ (LOD0 high-detail), $\le 500\text{ KB}$ (LOD1 mobile preview).
* **Target Frame Rate:** $60\text{ fps}$ desktop, $30\text{ fps}$ mid-range mobile.
* **Draw Calls:** $\le 100$ per virtual mall sector via instanced meshes and texture atlases.
* **Graceful Fallback:** Automatic switch to 2D high-res image carousel if GPU context is lost, battery-saver mode is active, or device memory is constrained.

---

## 7. Database Architecture (Core Schema Domains)

Primary Engine: **PostgreSQL 16+** (with `pgvector` for semantic search and `uuid-ossp` for non-sequential IDs).  
Caching & Queues: **Redis 7+**.  
Object Storage: **S3-Compatible Storage** for 3D models and documents.

### Core Domain Tables (Simplified ERD Outline)
1. **Identity & Organizations (`iam_*`):** `users`, `roles`, `permissions`, `mfa_devices`, `consent_records`, `organizations`, `org_members`.
2. **Marketplace & Products (`mkt_*`):** `shops`, `seller_verifications`, `products`, `product_translations` (`lang_code`, `is_original`, `title`, `description`), `product_variants`, `product_3d_assets` (`glb_url`, `lod_level`, `polygon_count`), `inventory_ledger`.
3. **Orders & Logistics (`ord_*`, `log_*`):** `carts`, `orders`, `order_items`, `shipments`, `tracking_events`, `returns_rma`, `customs_declarations`.
4. **Financials (`fin_*`):** `payment_intents` (tokenized PSP references only—**zero raw card numbers**), `wallets_escrow`, `ledger_entries` (double-entry bookkeeping), `invoices`, `seller_payouts`.
5. **AI & Conversations (`ai_*`):** `agents`, `agent_tasks`, `agent_audit_logs`, `chat_sessions`, `chat_messages`, `support_tickets`.
6. **Humanity Division (`hum_*`):** `initiatives`, `volunteer_opportunities`, `impact_metrics`, `grant_allocations`.

---

## 8. API Architecture

All APIs are documented via **OpenAPI 3.1** (REST) with strict versioning (`/api/v1/...`), idempotency keys for financial/order mutations, and cursor-based pagination.

| Domain | Endpoint Example | Method | Auth Scope | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Auth** | `/api/v1/auth/login` | `POST` | Public + RateLimit | Issue JWT + Refresh token (triggers MFA if enabled). |
| **Catalog** | `/api/v1/products?lang=ar` | `GET` | Public | Fetch products with original + Arabic translated fields. |
| **3D Assets** | `/api/v1/products/{id}/3d-manifest` | `GET` | Public | Return LOD-tiered GLB URLs based on client device hints. |
| **Orders** | `/api/v1/orders` | `POST` | `buyer:write` + Idempotency | Create order, reserve inventory, initialize PSP sandbox intent. |
| **Agents** | `/api/v1/agents/chat` | `POST` | `user:chat` | Route message through Central Coordinator & PII proxy. |
| **MGOS** | `/api/v1/mgos/workflows/approve` | `POST` | `admin:approve` | Human approval gate for agent-proposed actions. |

---

## 9. Cybersecurity, Privacy & Compliance Plan

* **Zero-Trust & Encryption:** TLS 1.3 in transit; AES-256-GCM at rest. Application-level envelope encryption for PII (passport/KYC docs).
* **Secrets Management:** HashiCorp Vault / cloud KMS; zero secrets committed to Git repositories.
* **PCI-DSS Scope Reduction:** All card data is tokenized client-side directly with licensed Payment Service Providers (Stripe, Checkout.com, Telr/PayTabs depending on UAE/regional availability).
* **Funds Segregation:** Customer escrow/settlement funds are strictly separated from Mallik Group operating accounts at the ledger and banking levels.
* **UAE & Global Privacy Alignment:** Designed to support UAE Federal Decree-Law No. 45 of 2021 (PDPL), GDPR (EU), and consumer protection laws via data minimization, explicit cookie/AI memory consent, and right-to-erasure workflows.
* **Disaster Recovery:** Automated daily encrypted PostgreSQL snapshots + Write-Ahead Logging (WAL) targeting $\text{RPO} \le 15\text{ minutes}$ and $\text{RTO} \le 1\text{ hour}$.

---

## 10. Development Timeline (12-Phase Roadmap)

| Phase | Milestone | Est. Duration | Primary Exit Criteria |
| :--- | :--- | :--- | :--- |
| **1** | Audit Existing Repos & Infra | Weeks 1–2 | Inventory of reusable code, APIs, and tech debt. |
| **2** | Architecture & DB Finalization | Weeks 3–4 | Signed-off OpenAPI specs & PostgreSQL migrations. |
| **3** | Auth, IAM & Core Marketplace | Weeks 5–8 | RBAC, MFA, product catalog, cart, 2D checkout (sandbox). |
| **4** | Buyer & Seller Dashboards | Weeks 9–12 | Store creation, KYC workflow, inventory, order tracking. |
| **5** | 3D Shopping Experiences | Weeks 13–16 | R3F 360° viewer + virtual showroom with 2D fallback. |
| **6** | Multilingual AI Customer Support | Weeks 17–19 | Chatbot UI, RTL Arabic support, verified RAG lookup. |
| **7** | Specialist AI Agent Network | Weeks 20–24 | Coordinator + 12 agents in RBAC sandbox with audit logs. |
| **8** | Payment & Logistics Sandboxes | Weeks 25–27 | End-to-end test transactions & mock tracking events. |
| **9** | MGOS Enterprise Modules | Weeks 28–34 | CRM, BI, Document Mgmt, Workflow Automation. |
| **10** | Security Testing & Optimization | Weeks 35–38 | Penetration test, load test, mobile 3D FPS tuning. |
| **11** | Controlled Pilot | Weeks 39–42 | Invite-only sellers/buyers in initial launch region (UAE). |
| **12** | Country-by-Country Expansion | Month 11+ | Localized PSPs, logistics carriers, and compliance packs. |

---

## 11. Infrastructure & Operating Cost Estimates (Planning Ranges)

*Note: Actual costs depend on cloud provider selection, traffic volume, and AI token consumption. Zero services are purchased without explicit approval.*

| Stage | Environment Profile | Est. Monthly Infra (Cloud + DB + CDN) | Est. Monthly AI / LLM API |
| :--- | :--- | :--- | :--- |
| **MVP / Sandbox** | Single-region containers, managed Postgres (small), Redis, S3/R2 CDN | $\$150 - \$450 / \text{mo}$ | $\$100 - \$300 / \text{mo}$ |
| **Controlled Pilot** | Multi-AZ Postgres, autoscaling API nodes, WAF, observability stack | $\$800 - \$2,200 / \text{mo}$ | $\$500 - \$1,500 / \text{mo}$ |
| **Regional Scale** | Multi-region failover, dedicated GPU/inference optimization, enterprise WAF | $\$4,000 - \$12,000+ / \text{mo}$ | Usage-based (tiered caching) |

---

## 12. MVP Implementation Plan (First Functional Milestone)

The **MVP (Minimum Viable Product)** validates the core loop safely without live financial risk:
1. **Repository & Tech Stack:** Next.js (App Router, TypeScript, Tailwind CSS) + Node.js/FastAPI + PostgreSQL + Prisma/Drizzle.
2. **Core Commerce Loop:** Buyer browsing (2D grid + toggleable 3D product inspector), Seller listing upload (text + optional `.glb`), shopping cart, and mock sandbox checkout.
3. **Universal Language:** Instant English / Arabic (RTL) toggle preserving original product text alongside translations.
4. **Central Customer Chatbot:** Grounded Q&A over live catalog items with one-click ticket escalation.
5. **Observability & Safety:** Automated unit/integration tests, audit logging table for all agent actions, and zero raw card handling.

---
*End of Deliverable Document — Prepared for Authorization to proceed to Phase 1 Audit & MVP Scaffolding.*