দপ্তরী v1.0 — Android-only offline-first starter

ফাইল:
- index.html: মূল অ্যাপ
- manifest.webmanifest: PWA পরিচিতি
- service-worker.js: ইনস্টল/অফলাইন ক্যাশিং

গুরুত্বপূর্ণ:
1) এই সংস্করণটি PWA starter; HTTPS static hosting থেকে প্রথমবার খুলে Chrome > ⋮ > Add to Home screen/Install app ব্যবহার করলে service worker offline shell cache করবে।
2) কোনো Supabase/Cloudflare Worker/API/remote database নেই। শিক্ষার্থী ও অফিস ডেটা IndexedDB-তে ডিভাইসেই থাকে।
3) সরাসরি Downloads থেকে file:// খুললে browser/ফাইল ম্যানেজারের আচরণভেদে স্থায়ী IndexedDB এবং PWA install সমর্থন ভিন্ন হতে পারে। নির্ভরযোগ্য ইনস্টল/অফলাইন ব্যবহারের জন্য static HTTPS hosting প্রয়োজন; hosting কেবল অ্যাপের ফাইল সরবরাহ করবে, ডেটা নয়।
4) এটি প্রথম কার্যকর প্রোটোটাইপ। উৎপাদন ব্যবহারের আগে ব্যাকআপ/রিস্টোর পরীক্ষা করুন। এই সংস্করণে ফাইল-সংযুক্তি, বেতন স্লিপ, প্রিন্ট লেআউট, পিন লক, এনক্রিপ্টেড ব্যাকআপ এবং আরও উন্নত রিপোর্ট পরবর্তী ধাপ।
5) JSON backup-এ সব ডেটা plaintext; ফাইলটি ব্যক্তিগতভাবে সংরক্ষণ করুন।
