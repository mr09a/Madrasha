দপ্তরী — পূর্ণাঙ্গ মাদ্রাসা অফিস ব্যবস্থাপনা (PWA)
====================================================
প্রজেক্ট: DAFTARI
সংস্করণ: 1.0.0
ধরন: Installable PWA / Offline-first / Android Chrome

এই প্যাকেজে
-----------
index.html              অ্যাপের কাঠামো
style.css               দপ্তরীর নিজস্ব রং ও নকশা
app.js                  লোকাল ডেটাবেজ ও মডিউলসমূহ
sw.js                   অফলাইন ক্যাশ ও আপডেট
manifest.webmanifest    ইনস্টল কনফিগারেশন
icon.svg                অ্যাপ আইকন
supabase_setup.sql      ঐচ্ছিক ক্লাউড ব্যাকআপ টেবিল ও RLS
README-বাংলা.txt        এই নির্দেশিকা

মডিউলসমূহ
---------
ড্যাশবোর্ড, শিক্ষার্থী, ভর্তি আবেদন ও কাগজপত্র, শিক্ষক-কর্মচারী,
উপস্থিতি, ফি ও বেতন আদায়, আয়-ব্যয়, বেতন প্রদান, পরীক্ষা ও ফলাফল,
নোটিশ ও ছুটি, মালামাল ও সম্পদ, অফিস নথি, রুটিন ও দায়িত্ব,
অভিভাবক, লাইব্রেরি, পরিবহন, রিপোর্ট/প্রিন্ট, কাস্টমাইজেশন,
লোকাল ব্যাকআপ/রিস্টোর, ঐচ্ছিক Supabase ক্লাউড ব্যাকআপ/রিস্টোর।

গুরুত্বপূর্ণ স্থাপত্য
-------------------
১) মূল ডেটা IndexedDB-তে ফোনের ব্রাউজার স্টোরেজে থাকে।
২) ইন্টারনেট না থাকলেও মূল মডিউলগুলো কাজ করে।
৩) GitHub Pages-এ এই ফাইলগুলো প্রকাশ করলে HTTPS URL পাওয়া যাবে।
৪) Android Chrome-এ URL খুলে Install app / Add to Home screen ব্যবহার করুন।
৫) ভবিষ্যৎ সংস্করণে একই GitHub repository-তে ফাইল আপডেট করুন। PWA service worker নতুন shell cache করবে; অ্যাপ আনইনস্টল করতে হবে না।
৬) ফোন বদলানোর আগে JSON backup ডাউনলোড করুন অথবা ক্লাউড ব্যাকআপ নিন।
৭) ক্লাউড ফিচার ঐচ্ছিক। Supabase project URL + publishable/anon key এবং email/password auth account প্রয়োজন।

GitHub Pages প্রকাশ (Android ফোন থেকে)
---------------------------------------
A. GitHub-এ একটি নতুন repository তৈরি করুন: daftari-madrasa
B. এই ZIP extract করে ভেতরের সব ফাইল repository-র root-এ upload করুন।
C. Repository > Settings > Pages > Build and deployment > Deploy from a branch
D. Branch: main এবং folder: /(root) নির্বাচন করে Save করুন।
E. প্রকাশিত HTTPS URL-টি Chrome-এ খুলুন। Install app নির্বাচন করুন।
F. একবার ইনস্টল হলে একই URL থাকবে। নতুন সংস্করণের ফাইল একই repository-তে replace/upload করবেন।

ঐচ্ছিক Supabase ক্লাউড ব্যাকআপ
-------------------------------
A. Supabase project তৈরি/নির্বাচন করুন।
B. SQL Editor-এ supabase_setup.sql-এর সম্পূর্ণ SQL একবার চালান।
C. Authentication > Providers-এ Email provider সক্রিয় রাখুন।
D. Authentication > Users থেকে নিজের account তৈরি করুন অথবা Sign up চালু রেখে account তৈরি করুন।
E. দপ্তরী > ব্যাকআপ ও ক্লাউড-এ Project URL এবং publishable/anon key দিন।
F. নিজের email/password দিয়ে লগইন করুন।
G. অনলাইন ব্যাকআপ বোতাম চাপলে বর্তমান ফোনের পূর্ণ JSON backup cloud table-এ সংরক্ষিত হবে।
H. অন্য ফোনে একই অ্যাপ খুলে একই URL/key ও account দিয়ে লগইন করে ক্লাউড থেকে ফিরিয়ে আনুন।

নিরাপত্তা ও ডেটা সতর্কতা
-----------------------
- Publishable/anon key ব্রাউজার অ্যাপে ব্যবহারযোগ্য public key; কখনো service_role key দেবেন না।
- SQL-এ RLS policy ব্যবহারকারীকে কেবল নিজের backup row-তে সীমাবদ্ধ রাখে।
- অ্যাপের লোকাল ডেটা মুছে গেলে, browser data clear করলে বা app/site storage reset হলে backup ছাড়া ফেরত পাওয়া যাবে না।
- ক্লাউড ব্যাকআপ overwrite করে সর্বশেষ backup রাখে; এটি versioned history নয়।
- অনলাইন sync নয়, cloud backup/restore। দুই ফোনে একই সময়ে আলাদা আলাদা পরিবর্তন করলে স্বয়ংক্রিয় merge হবে না।
- গুরুত্বপূর্ণ তথ্য দেওয়ার আগে test records দিয়ে backup এবং restore পরীক্ষা করুন।

সংস্করণ আপডেট
-------------
প্রতিটি আপডেটে একই DB_NAME ও schema version বজায় রাখুন, যদি IndexedDB schema পরিবর্তন না হয়।
ফাইলগুলো একই GitHub repository-তে আপলোড/replace করুন।
sw.js-এ CACHE নাম পরিবর্তন করুন (যেমন daftari-shell-v1 থেকে v1.0.1)।
পরবর্তী সংস্করণে অ্যাপের app.js/style.css/index.html একসঙ্গে আপডেট হবে।
ডেটা schema migration লাগলে DB_VERSION বাড়িয়ে onupgradeneeded migration যোগ করতে হবে।
একই origin/URL বজায় রাখুন; repository নাম বা Pages URL বদলাবেন না।

পরীক্ষার চেকলিস্ট
-----------------
[ ] শিক্ষার্থী যোগ, সম্পাদনা, মুছে ফেলা
[ ] ভর্তি আবেদন ও কাগজপত্রের অবস্থা
[ ] কাস্টম ফিল্ড তৈরি ও সংরক্ষণ
[ ] অ্যাপ বন্ধ/খুলে লোকাল ডেটা থাকে
[ ] JSON backup download
[ ] JSON restore
[ ] Supabase login
[ ] Cloud backup
[ ] অন্য ব্রাউজার/ডিভাইসে cloud restore
[ ] Offline mode-এ মডিউল খোলা

বাস্তব সীমা
-----------
এটি একটি কার্যকর v1.0.0 ভিত্তি। পূর্ণাঙ্গ প্রতিষ্ঠানের সব workflow—যেমন অটো রসিদ নম্বর, বেতন/ফি schedule engine, bulk attendance, marksheet generator, PDF templates, multi-user role, student promotion workflow, cloud conflict resolution—পরবর্তী সংস্করণে যুক্ত ও বাস্তব ডেটা দিয়ে যাচাই করতে হবে। বর্তমান অ্যাপকে চূড়ান্ত অডিটকৃত হিসাব সফটওয়্যার ধরে নেওয়া যাবে না।
