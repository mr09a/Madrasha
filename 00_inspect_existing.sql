-- ============================================================================
-- ০. বিদ্যমান Supabase Database ও Schema পরীক্ষার Read-Only SQL Script
-- প্রজেক্ট: আন নাহদা গ্লোবাল মডেল মাদ্রাসা
-- নির্দেশনা: কোনো পরিবর্তন করার আগে Supabase SQL Editor-এ এই স্ক্রিপ্টটি চালিয়ে
-- বিদ্যমান Tables, Columns, Functions, Triggers, Views, Policies ও Grants দেখুন।
-- ============================================================================

-- ১. বিদ্যমান সকল Table তালিকা
SELECT
  schemaname,
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- ২. বিদ্যমান সকল Column ও Data Type
SELECT
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

-- ৩. বিদ্যমান Constraints (Primary Key, Foreign Key, Unique)
SELECT
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name
FROM information_schema.table_constraints tc
LEFT JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema = 'public'
ORDER BY tc.table_name, tc.constraint_type;

-- ৪. বিদ্যমান Functions & Triggers
SELECT
  routine_name,
  routine_type,
  security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
ORDER BY routine_name;

SELECT
  trigger_name,
  event_object_table,
  action_timing,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

-- ৫. বিদ্যমান Views
SELECT
  table_name AS view_name
FROM information_schema.views
WHERE table_schema = 'public';

-- ৬. বিদ্যমান RLS Policies
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- ৭. বিদ্যমান Table Grants
SELECT
  grantee,
  table_name,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
ORDER BY table_name, grantee;
