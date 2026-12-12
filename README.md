# ServeStack — Full-Stack Fast-Food Ordering, POS & Inventory Management System

**Course:** Full Stack Web Development Lab (CS-301L) — Air University Islamabad Campus (Fall 2026)  
**Instructor:** Sir. Hafiz Obaidullah Khan  
**Group Members:**
- **Hammad Mehmood** (`241795`) — Team Lead, Auth/RBAC, Orders & POS, Restaurant Panel, Admin Reports & Analytics
- **Muhammad Abdullah Khan** (`241921`) — Menu & Categories, Inventory & Auto-Reorder, Suppliers, Purchases, Expenses, Promotions, Database Schema
- **Muhammad Zunoorain Haider** (`241918`) — Rider Module & Live Tracking, Stripe Payments, Pre-trained BERT Reviews & Personalized Recommendations, In-App Chatbot, Google Maps

---

## Architecture & Tech Stack
- **Backend:** Node.js + **NestJS** (Modular REST API with `class-validator` DTOs, Swagger OpenAPI, Rate Limiting, Global Exception Filter)
- **Database:** **PostgreSQL** + **TypeORM** (supports Cloud PostgreSQL via `DATABASE_URL` on Neon/Supabase OR local PostgreSQL / Docker Compose)
- **Authentication:** **JWT** + Role-Based Access Control (`ADMIN`, `STAFF`, `RIDER`, `CUSTOMER`) with `bcryptjs` password hashing
- **Integrations:** Stripe PaymentIntents & Webhooks, Pre-trained BERT Sentiment Analysis (`nlptown/bert-base-multilingual-uncased-sentiment` with offline fallback), Google Maps Directions & Distance, WhatsApp Click-to-Chat, In-App Chatbot

---

## Quick Start (Connect Cloud PostgreSQL — Neon or Supabase)

1. **Create a free PostgreSQL database** on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy your connection string (`postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require`).
2. **Configure environment variables:**
   ```bash
   cd backend
   copy .env.example .env
   ```
   Paste your `DATABASE_URL` into `backend/.env` and set a strong `JWT_SECRET`.
3. **Install dependencies & seed sample data:**
   ```bash
   npm install
   npm run seed
   ```
4. **Run the API server:**
   ```bash
   npm run start:dev
   ```
5. **Explore Interactive API Docs & Health Check:**
   - Swagger UI: `http://localhost:3000/api/docs`
   - Health / DB status: `http://localhost:3000/api/health`
   - Postman Collection: `postman/ServeStack.postman_collection.json`

### Demo Accounts (created by `npm run seed`)
| Role | Email | Password |
| :--- | :--- | :--- |
| Admin | `admin@servestack.pk` | `Admin123!` |
| Staff | `staff@servestack.pk` | `Staff123!` |
| Rider | `rider@servestack.pk` | `Rider123!` |
| Customer | `customer@servestack.pk` | `Customer123!` |

---

## Implemented Modules & Endpoints

| Module | Base Route | Key Capabilities |
| :--- | :--- | :--- |
| **Auth** | `/api/auth` | Register, Login (JWT), Current Profile (`/me`) |
| **Users** | `/api/users` | Admin CRUD, RBAC role assignment, safe deactivation |
| **Categories & Menu** | `/api/categories`, `/api/menu-items` | Full CRUD, search/filter, recipe-to-ingredient links |
| **Orders & POS** | `/api/orders`, `/api/order-items` | Server-side price lookup, unit-price snapshots, transactional creation, Accept/Reject panel, validated status transitions, Rider dispatch, Live Tracking, Re-order, WhatsApp handoff |
| **Rider Module** | `/api/riders` | Rider profiles, availability toggle, live GPS location updates, delivery status sync |
| **Inventory & Auto-Reorder** | `/api/inventory` | CRUD, stock adjustments, low-stock alerts (`qty < 5`), automatic purchase order generation |
| **Suppliers & Purchases** | `/api/suppliers`, `/api/purchases` | Searchable suppliers, transactional stock-updating purchases, receiving auto-reorders |
| **Expenses & Promotions** | `/api/expenses`, `/api/promotions` | Validated expenses (void instead of delete), percentage/fixed promo codes with date checks |
| **Stripe Payments** | `/api/payments` | Create PaymentIntent, Confirm, Refund, Webhook handler (auto-simulates if no Stripe key) |
| **Reviews (Pre-trained BERT)** | `/api/reviews` | 1–5 star ratings, Hugging Face BERT sentiment classification + local fallback, item summaries |
| **Recommendations** | `/api/recommendations` | Hybrid order-history co-occurrence + category affinity + BERT sentiment ranking |
| **In-App Chatbot** | `/api/chatbot` | Menu & price search, order tracking, deals, personalized suggestions, location, persistent history |
| **Google Maps** | `/api/maps/location` | Restaurant + customer coordinates, directions URL, embed URL, Haversine distance & ETA |
| **Admin Reports & Graphs** | `/api/reports` | Date-range sales/expenses/net profit, Weekly/Monthly/Yearly graph series, most-selling & worst-selling products |

---

## Daily GitHub Workflow (All 3 Group Members)

Each member works on their own feature branch and pushes daily commits:
- `hammad/orders-auth-reports` — Hammad Mehmood
- `abdullah/menu-inventory-db` — Muhammad Abdullah Khan
- `zunoorain/riders-stripe-ai-chatbot` — Muhammad Zunoorain Haider

```bash
git checkout -b <your-branch>
git add .
git commit -m "feat(<module>): <short description>"
git push origin <your-branch>
```

---

## Jira Board Setup
See `jira/JIRA_BOARD_PLAN.md` for the full team task breakdown across Sprints 1–5 and import `jira/servestack-jira-import.csv` directly in Jira (**Project Settings → External System Import → CSV**).
