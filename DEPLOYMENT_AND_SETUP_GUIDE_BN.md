# আন নাহদা গ্লোবাল মডেল মাদ্রাসা — পূর্ণাঙ্গ সেটআপ, নিরাপত্তা ও ডিপ্লয়মেন্ট নির্দেশিকা

## ১. Architecture ও Gap Analysis
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + PWA (`vite-plugin-pwa`), বাংলা ইউনিকোড (`Hind Siliguri`), `Asia/Dhaka` সময় অঞ্চল এবং `DD-MM-YYYY` তারিখ ফরম্যাট।
- **Backend ও Database**: Supabase Auth + Supabase PostgreSQL + Row Level Security (RLS) + 3টি Edge Functions (`bootstrap-admin`, `manage-teacher`, `backup-restore`)।
- **Hosting**: Cloudflare Pages (`npm run build` → `dist`, SPA fallback `public/_redirects`, security headers `public/_headers`, `wrangler.toml`)।
- **নিরাপত্তা অবস্থান**: ফ্রন্টএন্ডে শুধুমাত্র `sb_publishable_hZ_P_7UmKqogTE-ABFkjiQ_nZytxiDc` (Publishable Key) ব্যবহার করা হয়েছে। কোনো `service_role` বা Secret Key ফ্রন্টএন্ডে নেই।
- **গুরুত্বপূর্ণ সতর্কতা (Gap Analysis)**: বিল্ড স্যান্ডবক্স পরিবেশ থেকে `jadiywmeimhsdthhsion.supabase.co`-এ বহির্মুখী নেটওয়ার্ক সংযোগ বন্ধ থাকায় এবং `service_role`/DB পাসওয়ার্ড না থাকায় সরাসরি রিমোট ডাটাবেসে SQL চালানো বা লাইভ ডাটাবেস ইন্সপেকশন করা সম্ভব হয়নি। তাই নিচের **১টি মাত্র Non-Destructive SQL স্ক্রিপ্ট** Supabase SQL Editor-এ চালাতে হবে—এতে বিদ্যমান কোনো ডেটা বা টেবিল মুছবে না।

---

## ২. Supabase Database Setup (ধাপ ১ ও ২)
1. [Supabase Dashboard](https://supabase.com/dashboard)-এ লগইন করে প্রজেক্ট **`jadiywmeimhsdthhsion`** খুলুন।
2. প্রথমে **SQL Editor**-এ `supabase/00_inspect_existing.sql` চালিয়ে বিদ্যমান টেবিল ও ডেটা দেখে নিন (এটি সম্পূর্ণ Read-only)।
3. এরপর **`supabase/FULL_SETUP_ONE_SCRIPT.sql`** ফাইলের সম্পূর্ণ SQL কোড কপি করে SQL Editor-এ একবারে Run করুন।
   - এতে কোনো `DROP` বা `RESET` নেই; বিদ্যমান ডেটা সুরক্ষিত থাকবে।
   - ১৭টি টেবিল, Trigger, Index, Multi-tenant `organization_id` RLS Policy, Optimistic Concurrency Control (`upsert_marks_batch`), Result Calculator (`calculate_exam_results`), এবং Promotion RPC (`execute_annual_promotion`, `revert_promotion_batch`) যুক্ত হবে।

---

## ৩. Edge Functions Deploy (ধাপ ৩)
টার্মিনালে Supabase CLI দিয়ে লগইন ও প্রজেক্ট লিংক করে ৩টি ফাংশন ডিপ্লয় করুন:

```bash
supabase login
supabase link --project-ref jadiywmeimhsdthhsion
supabase functions deploy bootstrap-admin
supabase functions deploy manage-teacher
supabase functions deploy backup-restore
```

> **নোট**: Supabase Edge Functions-এ `SUPABASE_URL` এবং `SUPABASE_SERVICE_ROLE_KEY` স্বয়ংক্রিয়ভাবে ইনজেক্ট থাকে। ফ্রন্টএন্ডে কখনোই `service_role` key দেবেন না।

---

## ৪. Admin ও Teacher সেটআপ নির্দেশিকা

### প্রাথমিক Admin তৈরি:
1. অ্যাপ খোলার পর লগইন পেজের নিচে **"প্রথমবার ইনস্টল? প্রাথমিক Admin অ্যাকাউন্ট তৈরি করুন"** বাটনে ক্লিক করুন।
2. নাম, ইমেইল, মোবাইল ও কমপক্ষে ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড দিয়ে সাবমিট করুন।
3. `bootstrap-admin` Edge Function কেবল তখনই কাজ করবে যখন ডাটাবেসে কোনো Admin নেই। প্রথম Admin তৈরি হয়ে গেলে এই অপশন আর নতুন Admin তৈরি করতে দেবে না (শুধুমাত্র লগইনকৃত Admin নতুন Admin যোগ করতে পারবেন)।

### Teacher তৈরি ও শ্রেণি নির্ধারণ:
1. Admin হিসেবে লগইন করে বাম মেনুর **"শিক্ষক ব্যবস্থাপনা"**-য় যান।
2. **"নতুন শিক্ষক তৈরি করুন"** বাটনে ক্লিক করে শিক্ষকের নাম, ইমেইল, মোবাইল, পাসওয়ার্ড এবং এক বা একাধিক নির্ধারিত শ্রেণি (যেমন: Class 1, Class 2) নির্বাচন করে সংরক্ষণ করুন।
3. শিক্ষক নিজের ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করে কেবল নির্ধারিত শ্রেণির নম্বর প্রদান ও শিক্ষার্থী পরিচালনা করতে পারবেন।

---

## ৫. Cloudflare Pages Deployment ও ZIP ব্যবহার নির্দেশিকা

প্রোডাকশন ZIP (`an-nahda-madrasa-production.zip`) Extract করার পর:
- **Cloudflare Pages (Git বা Direct Upload)**:
  - **পদ্ধতি A (Direct Upload)**:
    1. লোকাল পিসিতে `npm install && npm run build` চালান।
    2. তৈরি হওয়া **`dist/`** ফোল্ডারটি Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Upload assets**-এ আপলোড করুন।
  - **পদ্ধতি B (GitHub / Git সংযোগ)**:
    1. Extract করা সম্পূর্ণ প্রজেক্ট ফোল্ডারটি রিপোজিটরিতে পুশ করুন।
    2. **Build command**: `npm run build`
    3. **Build output directory**: `dist`
    4. **Environment Variables**:
       - `VITE_SUPABASE_URL` = `https://jadiywmeimhsdthhsion.supabase.co`
       - `VITE_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_hZ_P_7UmKqogTE-ABFkjiQ_nZytxiDc`

---

## ৬. Backup ও Restore নির্দেশিকা
1. Admin ড্যাশবোর্ডের **"ব্যাকআপ ও রিস্টোর"** মেনুতে যান।
2. **"সম্পূর্ণ ডাটাবেস ব্যাকআপ (JSON)"** বাটনে ক্লিক করলে সার্ভার-ভেরিফায়েড SHA-256 চেকসামসহ `.json` ফাইল ডাউনলোড হবে।
3. জরুরি প্রয়োজনে ওই `.json` ফাইল আপলোড করে **Restore** করলে সার্ভার চেকসাম যাচাই করে ডেটা পুনরুদ্ধার করবে।
4. পাশাপাশি শিক্ষার্থী ও পরীক্ষার ফলাফল Excel-উপযোগী UTF-8 BOM `.csv` ফরম্যাটে নিয়মিত সংরক্ষণ করুন।

---

## ৭. Security ও Testing Report

| পরীক্ষার ক্ষেত্র | বাস্তবায়িত সুরক্ষা ব্যবস্থা | যাচাই অবস্থা |
| :--- | :--- | :--- |
| **Unauthenticated Access** | সব টেবিলে RLS সক্রিয়; `anon` রোলের কোনো write বা সংবেদনশীল read অনুমতি নেই। | SQL ও কোডে যাচাইকৃত (লাইভ DB-তে `03_security_tests.sql` দিয়ে পুনঃযাচাইযোগ্য) |
| **Admin Role Spoofing** | `trg_prevent_profile_role_escalation` ট্রিগার ও `profiles` RLS-এ সাধারণ ব্যবহারকারীর `role` বা `organization_id` পরিবর্তন ব্লক করা। | SQL ট্রিগারে যাচাইকৃত |
| **Teacher Cross-Class / Admin Block** | `is_teacher_for_class()` ও `is_admin()` দিয়ে অন্য শ্রেণির নম্বর, গ্রেডিং নিয়ম, সেটিংস ও অডিট লগ পরিবর্তন ব্লক করা। | RLS Policy-তে যাচাইকৃত |
| **Multi-Tenant Isolation** | প্রতিটি টেবিলে `organization_id = public.current_user_org_id()` বাধ্যতামূলক। | RLS Policy-তে যাচাইকৃত |
| **Frontend Secret Exposure** | শুধুমাত্র `sb_publishable_...` ব্যবহার করা হয়েছে; `service_role` কেবল Edge Functions-এ রয়েছে। | স্ট্যাটিক কোড অডিটে যাচাইকৃত |
| **XSS ও URL Injection** | React safe bindings এবং `sanitizeImageUrl()` দিয়ে `javascript:` স্কিম ব্লক করা। | কোড অডিটে যাচাইকৃত |
| **Duplicate Roll / Student ID** | Partial Unique Index (`idx_students_unique_active_roll`) ও DB Sequence (`student_code_seq`) + ফ্রন্টএন্ড চেক। | Schema ও UI-তে যাচাইকৃত |
| **Concurrent Marks Conflict** | `marks.version` কলাম + `upsert_marks_batch` RPC-তে `expected_version` ও `FOR UPDATE` row lock। | RPC ও UI-তে যাচাইকৃত |
| **Missing Marks Result Protection** | `calculate_exam_results` RPC-তে আবশ্যক বিষয়ের নম্বর না থাকলে `is_passed = FALSE` এবং `merit_position = NULL` রাখা হয়। | PostgreSQL ফাংশনে যাচাইকৃত |
| **Annual-Only Promotion** | `execute_annual_promotion` RPC-তে `exam_type = 'annual'` ও `result_status = 'published'` বাধ্যতামূলক করা। | PostgreSQL ফাংশনে যাচাইকৃত |
| **Frontend TypeScript ও Build** | `tsc --noEmit` এবং `vite build`। | বিল্ড টুলে যাচাইকৃত |
