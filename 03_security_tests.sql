-- ============================================================================
-- ৩. Security Verification & Penetration Test SQL Script
-- নির্দেশনা: SQL Editor-এ চালিয়ে RLS ও Security Constraint যাচাই করুন।
-- ============================================================================

-- ১. সব টেবিলে RLS চালু আছে কি না যাচাই
SELECT
  tablename,
  CASE WHEN rowsecurity THEN 'PASS: RLS Enabled' ELSE 'FAIL: RLS Disabled' END AS rls_status
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- ২. Unauthenticated (anon) Role-এর কোনো টেবিলে সরাসরি Write/Sensitive Access আছে কি না যাচাই
SELECT
  table_name,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'anon'
  AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE');

-- ৩. Duplicate Active Roll ও Student Code প্রতিরোধের Index যাচাই
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'students';

-- ৪. Role Escalation Prevention Trigger যাচাই
SELECT trigger_name, event_manipulation, action_statement
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table = 'profiles';

-- ৫. Audit Log Immutability (UPDATE/DELETE Policy অনুপস্থিতি যাচাই)
SELECT policyname, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'audit_logs';
