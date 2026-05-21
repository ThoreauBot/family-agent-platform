# Phase 1: Accounts — Implementation Plan

## Stack
- Next.js 15 App Router (TypeScript)
- Supabase (Vercel provider — Postgres + Auth)
- Tailwind CSS for UI

## Steps

### 1. Project Scaffold
- `npx create-next-app@latest` with TypeScript, App Router, Tailwind
- `npm install @supabase/supabase-js @supabase/ssr`
- Set env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 2. Database Schema (SQL migrations)
- `families` — id, name, invite_code, created_at, creator_id
- `profiles` — id (uuid FK→auth.users), family_id, display_name, tier (managed|manager), is_admin (bool), is_creator (bool)
- `parent_children` — parent_id (FK→profiles), child_id (FK→profiles), unique(parent_id, child_id)
- RLS policies on all tables

### 3. Supabase Client Helpers
- `utils/supabase/client.ts` — browser client
- `utils/supabase/server.ts` — server component client
- `utils/supabase/middleware.ts` — middleware client

### 4. Auth Pages
- `/signup` — email + password + optional invite code
- `/login` — email + password
- `/auth/callback` — OAuth/email verification handler
- `/auth/verify` — email verification notice
- Middleware: redirect unauthenticated to /login

### 5. Family Creation (on signup)
- If no invite code → create new family → user as admin + creator
- If invite code → join existing → user as managed

### 6. Family Settings (admin-only)
- `/family/settings` — name, regenerate invite code
- `/family/members` — member list with tiers
- Invite code display + copy

### 7. Role Management (admin-only)
- Promote managed→manager
- Initiate demotion (manager→managed) — requires approval
- Demotion request approval page
- Parent/child assignment UI
- Remove member from family

## Edge Cases (from gap analysis)
- Creator cannot be demoted or removed (USERS.9)
- Sole-parent demotion blocked (USERS.7)
- Cannot demote family creator (FAMILY.5 + USERS.9)
- Managed users cannot delete accounts (USERS.10)
- Email verification gates usage (AUTH.1)