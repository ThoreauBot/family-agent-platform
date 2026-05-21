-- 001_schema.sql
-- Family Agent Platform — Database Schema
-- Run this in the Supabase SQL Editor after creating the project.

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

-- Families: organizational unit of users
CREATE TABLE families (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(6), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Profiles: extends auth.users with app-specific fields
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id UUID NOT NULL REFERENCES families(id),
  display_name TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('managed', 'manager')),
  is_admin BOOLEAN NOT NULL DEFAULT false,
  is_creator BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Parent-child assignments (many-to-many)
CREATE TABLE parent_children (
  parent_id UUID NOT NULL REFERENCES profiles(id),
  child_id UUID NOT NULL REFERENCES profiles(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (parent_id, child_id),
  CHECK (parent_id != child_id)
);

-- Demotion requests: manager→managed demotion requires approval
CREATE TABLE demotion_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id),
  initiated_by UUID NOT NULL REFERENCES profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'cancelled')),
  impact_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_profiles_family_id ON profiles(family_id);
CREATE INDEX idx_profiles_tier ON profiles(tier);
CREATE INDEX idx_parent_children_parent ON parent_children(parent_id);
CREATE INDEX idx_parent_children_child ON parent_children(child_id);
CREATE INDEX idx_demotion_requests_user ON demotion_requests(user_id);
CREATE INDEX idx_demotion_requests_status ON demotion_requests(status);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE demotion_requests ENABLE ROW LEVEL SECURITY;

-- Profiles: users read their own; admins/managers read family roster
CREATE POLICY "users_read_own_profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "admins_read_family_profiles"
  ON profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.family_id = profiles.family_id
        AND (p.is_admin = true OR p.tier = 'manager')
    )
  );

CREATE POLICY "users_update_own_profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Families: members can read their own family; admins can update
CREATE POLICY "members_read_own_family"
  ON families FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.family_id = families.id
        AND profiles.id = auth.uid()
    )
  );

CREATE POLICY "admins_update_family"
  ON families FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.family_id = families.id
        AND profiles.id = auth.uid()
        AND profiles.is_admin = true
    )
  );

-- Parent-child: parents and admins can read; admins can manage
CREATE POLICY "parents_read_assignments"
  ON parent_children FOR SELECT
  USING (
    parent_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.family_id IN (
          SELECT family_id FROM profiles WHERE id = parent_children.parent_id
        )
        AND profiles.is_admin = true
    )
  );

CREATE POLICY "admins_manage_assignments"
  ON parent_children FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.is_admin = true
        AND profiles.family_id IN (
          SELECT family_id FROM profiles WHERE id = parent_children.parent_id
        )
    )
  );

CREATE POLICY "admins_delete_assignments"
  ON parent_children FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.is_admin = true
        AND profiles.family_id IN (
          SELECT family_id FROM profiles WHERE id = parent_children.parent_id
        )
    )
  );

-- Demotion requests: target user reads own; admins manage all
CREATE POLICY "user_read_own_demotion"
  ON demotion_requests FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "admins_read_demotions"
  ON demotion_requests FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.is_admin = true
        AND profiles.family_id IN (
          SELECT family_id FROM profiles WHERE id = demotion_requests.user_id
        )
    )
  );

CREATE POLICY "admins_initiate_demotion"
  ON demotion_requests FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.is_admin = true
    )
  );

-- Target user can approve their own demotion
CREATE POLICY "user_approve_own_demotion"
  ON demotion_requests FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'approved'
  );

-- Admin can cancel a demotion request
CREATE POLICY "admin_cancel_demotion"
  ON demotion_requests FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.is_admin = true
        AND profiles.family_id IN (
          SELECT family_id FROM profiles WHERE id = demotion_requests.user_id
        )
    )
  );