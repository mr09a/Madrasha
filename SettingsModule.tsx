import React, { useEffect, useState } from 'react';
import { Save, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { DEFAULT_LOGO_PATH, supabase } from '../lib/supabase';

export const SettingsModule: React.FC = () => {
  const { profile, settings, isAdmin, refreshAll } = useAuth();
  const { showToast } = useToast();

  const [formState, setFormState] = useState({
    institution_name: 'আন নাহদা গ্লোবাল মডেল মাদ্রাসা',
    institution_name_en: 'An-Nahda Global Model Madrasa',
    logo_url: '',
    address: 'ঢাকা, বাংলাদেশ',
    phone: '+880 1700-000000',
    email: '',
    website: '',
    current_academic_year: '2026',
    principal_name: 'অধ্যক্ষ',
    gpa_enabled: true,
    allow_negative_marks: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setFormState({
        institution_name: settings.institution_name,
        institution_name_en: settings.institution_name_en || '',
        logo_url: settings.logo_url || '',
        address: settings.address,
        phone: settings.phone,
        email: settings.email || '',
        website: settings.website || '',
        current_academic_year: settings.current_academic_year,
        principal_name: settings.principal_name,
        gpa_enabled: settings.gpa_enabled,
        allow_negative_marks: settings.allow_negative_marks,
      });
    }
  }, [settings]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin প্রতিষ্ঠানের সেটিংস পরিবর্তন করতে পারবেন।</p>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const payload = {
        organization_id: profile.organization_id,
        institution_name: formState.institution_name.trim(),
        institution_name_en: formState.institution_name_en.trim() || null,
        logo_url: formState.logo_url.trim() || null,
        address: formState.address.trim(),
        phone: formState.phone.trim(),
        email: formState.email.trim() || null,
        website: formState.website.trim() || null,
        current_academic_year: formState.current_academic_year.trim(),
        principal_name: formState.principal_name.trim(),
        gpa_enabled: formState.gpa_enabled,
        allow_negative_marks: formState.allow_negative_marks,
      };

      const { error } = await supabase
        .from('school_settings')
        .upsert(payload, { onConflict: 'organization_id' });
      if (error) throw error;

      await supabase.rpc('log_audit_event', {
        p_action: 'SETTINGS_UPDATE',
        p_table_name: 'school_settings',
        p_before_value: settings,
        p_after_value: payload,
      });

      await refreshAll();
      showToast('প্রতিষ্ঠানের সেটিংস সফলভাবে সংরক্ষিত হয়েছে।');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সেটিংস সংরক্ষণ ব্যর্থ।', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-5 text-lg font-bold">প্রতিষ্ঠানের তথ্য ও সাধারণ সেটিংস</h2>

        <form onSubmit={handleSave} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="flex items-center gap-4 sm:col-span-2">
            <img
              src={DEFAULT_LOGO_PATH}
              alt="আন নাহদা মাদ্রাসা অফিসিয়াল লোগো"
              className="h-16 w-16 rounded-full border border-slate-200 bg-white object-contain p-1"
            />
            <div>
              <p className="text-sm font-semibold text-brand-700 dark:text-slate-100">
                অফিসিয়াল লোগো — আন নাহদা মাদ্রাসা
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                অ্যাপ, মার্কশিট ও সকল রিপোর্টে এই অফিসিয়াল লোগোটি স্বয়ংক্রিয়ভাবে প্রদর্শিত হয়।
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">প্রতিষ্ঠানের নাম (বাংলা) *</label>
            <input
              type="text"
              required
              value={formState.institution_name}
              onChange={(e) => setFormState({ ...formState, institution_name: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">প্রতিষ্ঠানের নাম (ইংরেজি)</label>
            <input
              type="text"
              value={formState.institution_name_en}
              onChange={(e) => setFormState({ ...formState, institution_name_en: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">ঠিকানা *</label>
            <input
              type="text"
              required
              value={formState.address}
              onChange={(e) => setFormState({ ...formState, address: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">ফোন নম্বর *</label>
            <input
              type="text"
              required
              value={formState.phone}
              onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">চলতি শিক্ষাবর্ষ *</label>
            <input
              type="text"
              required
              value={formState.current_academic_year}
              onChange={(e) =>
                setFormState({ ...formState, current_academic_year: e.target.value })
              }
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">অধ্যক্ষ / প্রধান শিক্ষকের পদবি/নাম</label>
            <input
              type="text"
              value={formState.principal_name}
              onChange={(e) => setFormState({ ...formState, principal_name: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">ইমেইল</label>
            <input
              type="email"
              value={formState.email}
              onChange={(e) => setFormState({ ...formState, email: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">ওয়েবসাইট</label>
            <input
              type="text"
              value={formState.website}
              onChange={(e) => setFormState({ ...formState, website: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4 text-sm sm:col-span-2 dark:border-slate-800">
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={formState.gpa_enabled}
                onChange={(e) => setFormState({ ...formState, gpa_enabled: e.target.checked })}
                className="h-4 w-4 accent-brand-700"
              />
              ফলাফল ও মার্কশিটে GPA দেখান
            </label>
            <label className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={formState.allow_negative_marks}
                onChange={(e) =>
                  setFormState({ ...formState, allow_negative_marks: e.target.checked })
                }
                className="h-4 w-4 accent-brand-700"
              />
              পরীক্ষায় ঋণাত্মক (Negative) নম্বর অনুমোদন করুন
            </label>
          </div>

          <div className="flex justify-end sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              সেটিংস সংরক্ষণ করুন
            </button>
          </div>
        </form>
      </div>

      {/* System Configuration Reference */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <div className="mb-2 flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
          <ShieldCheck className="h-4 w-4 text-emerald-700" />
          আঞ্চলিক ও নিরাপত্তা কনফিগারেশন
        </div>
        <p>সময় অঞ্চল: Asia/Dhaka · তারিখ ফরম্যাট: DD-MM-YYYY · মুদ্রা: বাংলাদেশি টাকা (৳)</p>
        <div className="mt-3">
          <a
            href="/an-nahda-madrasa-github.zip"
            download="an-nahda-madrasa-github.zip"
            className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline dark:text-gold-400"
          >
            GitHub-এ আপলোডের জন্য সম্পূর্ণ সোর্স কোড ZIP ডাউনলোড করুন
          </a>
        </div>
      </div>
    </div>
  );
};
