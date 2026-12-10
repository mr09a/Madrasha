# আন নাহদা গ্লোবাল মডেল মাদ্রাসা — অনলাইন ম্যানেজমেন্ট সিস্টেম

বাংলাদেশের বাংলা মাধ্যমভিত্তিক মাদ্রাসা ও শিক্ষাপ্রতিষ্ঠানের জন্য সম্পূর্ণ অনলাইন শিক্ষার্থী, শিক্ষক, পরীক্ষা, নম্বর প্রদান, ফলাফল প্রস্তুত, প্রিন্ট-রেডি মার্কশিট, বার্ষিক প্রমোশন, ব্যাকআপ এবং অডিট লগ ব্যবস্থাপনা সিস্টেম।

## প্রযুক্তিগত কাঠামো
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + PWA (`vite-plugin-pwa`)
- **Backend & Auth**: Supabase Auth + PostgreSQL + Row Level Security (RLS) + Edge Functions
- **Hosting Ready**: Cloudflare Pages (`npm run build` → `dist`)

## দ্রুত সেটআপ নির্দেশিকা
1. ডিপেন্ডেন্সি ইনস্টল করুন:
   ```bash
   npm install
   ```
2. `.env.example` দেখে প্রয়োজনে `.env` সেট করুন (পাবলিক `VITE_SUPABASE_URL` এবং `VITE_SUPABASE_PUBLISHABLE_KEY`)।
3. Supabase SQL Editor-এ `supabase/FULL_SETUP_ONE_SCRIPT.sql` রান করুন এবং `supabase/functions/`-এর ৩টি Edge Function ডিপ্লয় করুন।
4. লোকাল ডেভেলপমেন্ট চালাতে:
   ```bash
   npm run dev
   ```
5. প্রোডাকশন বিল্ড করতে:
   ```bash
   npm run build
   ```

বিস্তারিত নির্দেশনার জন্য `docs/DEPLOYMENT_AND_SETUP_GUIDE_BN.md` দেখুন।
