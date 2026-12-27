# Twiggy Genie - System Architecture

## 1. Project Overview

Twiggy Genie is an AI-powered food ordering platform
built using Next.js, React, TypeScript and Supabase.

The platform supports customers, administrators,
restaurant discovery, menu filtering, AI recommendations,
cart management, online payments and order tracking.

## 2. Technology Stack

- Frontend: Next.js 16, React 19, TypeScript
- Backend: Next.js App Router API routes
- Database: Supabase PostgreSQL
- Storage: Supabase Storage
- AI: Ollama with Qwen model
- Payments: Razorpay
- Deployment: Vercel
- Integration: MCP endpoint

## 3. System Architecture

```mermaid
flowchart TD
    A[Customer Website] --> B[Next.js Application]
    C[Admin Dashboard] --> B
    B --> D[Menu API]
    B --> E[Orders API]
    B --> F[AI Chat API]
    B --> G[Payment API]
    B --> H[Evaluation API]
    D --> I[Supabase]
    E --> I
    H --> I
    G --> J[Razorpay]
    F --> K[Ollama AI]
    I --> L[120 Restaurants]
    I --> M[3000 Dishes]
    B --> N[MCP Endpoint]
```

## 4. Main Modules

### Customer Website
- Restaurant discovery
- Restaurant search and filtering
- Cuisine and food category filtering
- Vegetarian and non-vegetarian filtering
- Cart and checkout
- Customer order tracking
- AI food recommendations

### Admin Dashboard
- Secure administrator login
- Order management
- Order status updates
- Payment and order monitoring

### Backend APIs
- /api/menu
- /api/chat
- /api/orders
- /api/order
- /api/payments
- /api/payments/verify
- /api/admin/login
- /api/admin/logout
- /api/admin/session
- /api/eval
- /mcp

## 5. Database

Supabase PostgreSQL stores restaurant,
dish and order information.

Target competition dataset:
- 120 restaurants
- 3000 dishes
- 1500 vegetarian dishes
- 1500 non-vegetarian dishes

Dish images are stored in Supabase Storage.

## 6. AI Recommendation System

The AI assistant uses the menu data to provide
food recommendations and answer customer queries.

Ollama runs the configured Qwen model locally.

## 7. Payment Architecture

Razorpay handles online payments.

Server-side verification validates payment signatures,
payment capture, amount and currency before confirmation.

Cash on Delivery is also supported.

## 8. Deployment

The Next.js application is deployed using Vercel.
Supabase provides database and storage services.

Production URL:
https://twiggy-genie-xi-self.vercel.app

## 9. Security

- Server-side Supabase credentials
- Protected admin session
- Server-side order validation
- Razorpay signature verification
- Payment amount and currency validation
- No secret keys exposed to browser clients

## 10. Evaluation

The /api/eval endpoint provides aggregate
database health and dataset verification.

No customer personal information or secret credentials
are returned by the evaluation endpoint.