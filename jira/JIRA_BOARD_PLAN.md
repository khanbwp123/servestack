# ServeStack — Jira Board & Team Task Division Plan

**Course:** CS-301L Full Stack Web Development Lab (Fall 2026)  
**Instructor:** Sir. Hafiz Obaidullah Khan *(must be added as collaborator on Jira Board & GitHub Repo)*

---

## 1. Team Ownership Breakdown (Whole Project)

| Group Member | Roll No. | Primary Owned Epics & Modules | GitHub Feature Branch |
| :--- | :--- | :--- | :--- |
| **Hammad Mehmood** | `241795` | Core NestJS Setup, JWT Auth & RBAC, Users CRUD, POS & Online Orders, Restaurant Panel (Accept/Reject/Re-order), Admin Reports (Weekly/Monthly/Yearly Graphs, Most/Worst-Selling Products), POS & Analytics Frontend, Deployment | `hammad/orders-auth-reports` |
| **Muhammad Abdullah Khan** | `241921` | PostgreSQL Schema & Cloud DB (Neon/Supabase), Categories & Menu Items + Recipes, Inventory Management & Auto-Reorder (`Qty < 5`), Suppliers, Transactional Purchases, Expenses, Promotions, Admin Inventory/CRUD Frontend, Postman & QA Testing | `abdullah/menu-inventory-db` |
| **Muhammad Zunoorain Haider** | `241918` | Rider Module & Live Order Tracking, Stripe Payments, Pre-trained BERT Reviews & Ratings, Personalized Product Recommendations, In-App Chatbot, Google Maps (Restaurant + Customer Location), Customer Storefront & Rider Portal Frontend | `zunoorain/riders-stripe-ai-chatbot` |

---

## 2. Sprint-by-Sprint Jira Roadmap (5 Sprints — 33 Issues Total)

### Sprint 1 — Planning, Design & Database Setup *(Done)*
- **[Hammad]** Project Proposal (Deliverable 1) & Figma Mockups
- **[Abdullah]** Requirement & Design Document (Deliverable 2): UML, ERD, Architecture
- **[Abdullah]** PostgreSQL Schema & Cloud DB Connection (Neon/Supabase) + Seed Script

### Sprint 2 — Core Backend Foundation *(Done)*
- **[Hammad]** NestJS Bootstrap, Swagger Docs, DTO Validation & Global Error Filter
- **[Hammad]** JWT Authentication, `bcrypt` Password Hashing & RBAC Guards (`ADMIN`, `STAFF`, `RIDER`, `CUSTOMER`)
- **[Hammad]** Users CRUD & Safe Deactivation
- **[Abdullah]** Categories & Menu Items CRUD + Recipe Ingredients
- **[Abdullah]** Suppliers CRUD & Search

### Sprint 3 — Complete Backend Modules & Integrations *(Deliverable 3 — Done)*
- **[Abdullah]** Inventory Management, Low-Stock Alerts & Auto-Reorder (`Qty < 5`)
- **[Abdullah]** Transactional Purchases & Auto-Order Receiving
- **[Abdullah]** Expenses & Promotions CRUD
- **[Hammad]** Transactional POS & Online Orders + Unit-Price Snapshots + WhatsApp Handoff
- **[Hammad]** Restaurant Side Panel (Accept/Reject), Status Transitions & Re-order
- **[Hammad]** Admin Reports: Sales/Expense Summary, Weekly/Monthly/Yearly Graphs, Most/Worst-Selling Products
- **[Zunoorain]** Rider Module, Delivery Dispatch & Live Order Tracking
- **[Zunoorain]** Stripe Payment Gateway (PaymentIntent, Confirm, Webhook, Refund)
- **[Zunoorain]** Google Maps Location & Customer Directions Endpoint
- **[Zunoorain]** Reviews & Ratings with Pre-trained BERT Sentiment Analysis
- **[Zunoorain]** Personalized Product Recommendations (Order & Review-Based)
- **[Zunoorain]** In-App Chatbot (Menu Search, Order Tracking, Deals, Recommendations)

### Sprint 4 — Full React Frontend Integration *(To Do)*
- **[Zunoorain]** Customer Storefront (Menu, Cart, Chatbot, Maps, Stripe Checkout, Reviews)
- **[Hammad]** POS Dashboard, Restaurant Accept/Reject Panel & Kitchen Display
- **[Abdullah]** Inventory, Low-Stock Auto-Reorder, Suppliers, Purchases, Expenses & Promotions UI
- **[Hammad]** Admin Analytics Dashboard (Weekly/Monthly/Yearly Charts & Product Performance)
- **[Zunoorain]** Rider Portal UI (Assigned Deliveries, Location & Status Updates)

### Sprint 5 — Testing, Security & Final Deployment *(To Do)*
- **[Abdullah]** Postman API Testing Suite & Jest Unit/Integration Tests
- **[Hammad]** Security Audit, Production Deployment & Final Demonstration

---

## 3. How to Import Directly into Jira (2 Minutes)
1. Go to [Atlassian Jira](https://www.atlassian.com/software/jira) and create a **Scrum** project named **ServeStack** (Key: `SS`).
2. Invite all 3 group members + **Sir. Hafiz Obaidullah Khan** via **Project Settings → Access → Add people**.
3. Go to **Project Settings → External System Import → CSV** (or **Filters → Import issues from CSV**).
4. Upload `jira/servestack-jira-import.csv` and map the columns (`Summary`, `Issue Type`, `Epic Name`, `Epic Link`, `Assignee`, `Priority`, `Story Points`, `Sprint`, `Status`, `Description`).
5. Start **Sprint 3** on your Scrum board and share the board link with your instructor!
