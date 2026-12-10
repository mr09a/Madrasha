import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Loader2, AlertCircle, ShieldCheck, KeyRound, Download } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_LOGO_PATH, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from '../lib/supabase';
import { PWAInstallButton } from './PWAInstallButton';

export const LoginPage: React.FC = () => {
  const { signIn, schemaError, networkError } = useAuth();
  const [mode, setMode] = useState<'login' | 'reset' | 'bootstrap'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/an-nahda-madrasa-github.zip');
      if (!res.ok) throw new Error('ZIP ফাইল পাওয়া যায়নি।');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'an-nahda-madrasa-github.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSuccessMsg('প্রজেক্ট ZIP (an-nahda-madrasa-github.zip) ডাউনলোড শুরু হয়েছে।');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ZIP ডাউনলোড ব্যর্থ হয়েছে।');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('অনুগ্রহ করে ইমেইল ও পাসওয়ার্ড লিখুন।');
      return;
    }

    setSubmitting(true);
    const { error } = await signIn(email, password);
    setSubmitting(false);

    if (error) {
      setErrorMsg(error);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim()) {
      setErrorMsg('পাসওয়ার্ড রিসেট লিংক পেতে ইমেইল লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: window.location.origin,
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setSuccessMsg('আপনার ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স পরীক্ষা করুন।');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রিসেট অনুরোধ ব্যর্থ হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setErrorMsg('পূর্ণ নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/bootstrap-admin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Admin অ্যাকাউন্ট তৈরি করা যায়নি।');
      } else {
        setSuccessMsg('প্রাথমিক Admin অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে! এখন লগইন করুন।');
        setMode('login');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Edge Function সংযোগ ব্যর্থ: ${err.message}`
          : 'সার্ভারের সাথে সংযোগ করা যায়নি।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 lg:grid lg:grid-cols-12">
      {/* Left Institutional Visual Panel — Official Navy, Forest Green & Gold Theme */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-brand-900 lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
        <div className="border-b border-gold-500/25 px-10 py-8">
          <div className="inline-flex items-center gap-4">
            <div className="rounded-full bg-white p-1.5 ring-2 ring-gold-500 shadow-md">
              <img
                src={DEFAULT_LOGO_PATH}
                alt="আন নাহদা মাদ্রাসা লোগো"
                className="h-14 w-14 rounded-full object-contain"
              />
            </div>
            <div>
              <p className="text-xl font-bold text-white">আন নাহদা মাদ্রাসা</p>
              <p className="text-xs font-medium text-gold-400">
                আন-নাহদা গ্লোবাল মডেল মাদ্রাসা · বাংলাদেশ
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-10 text-center">
          <div className="rounded-full bg-white p-4 ring-4 ring-gold-500/80 shadow-2xl">
            <img
              src={DEFAULT_LOGO_PATH}
              alt="আন নাহদা গ্লোবাল মডেল মাদ্রাসা"
              className="h-44 w-44 rounded-full object-contain"
            />
          </div>
          <h1 className="mt-8 max-w-lg text-3xl font-bold leading-snug text-white text-balance">
            শিক্ষা, নৈতিকতা ও আধুনিক ডিজিটাল ব্যবস্থাপনা
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-brand-100">
            শিক্ষার্থী ভর্তি, পরীক্ষা পরিচালনা, নম্বর প্রদান, মেধাতালিকা, বার্ষিক প্রমোশন এবং প্রিন্ট-রেডি মার্কশিটের নিরাপদ অনলাইন প্ল্যাটফর্ম।
          </p>
        </div>

        <div className="border-t border-gold-500/20 bg-brand-900/50 px-10 py-4 text-xs text-brand-100">
          স্থাপিত: ২০২৬ ইং / ১৪৪৭ হি. · আন নাহদা গ্লোবাল মডেল মাদ্রাসা
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex min-h-screen flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-6 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between gap-4 lg:hidden">
            <div className="flex items-center gap-3">
              <div className="rounded-full border border-brand-200 bg-white p-1 shadow-xs">
                <img
                  src={DEFAULT_LOGO_PATH}
                  alt="আন নাহদা মাদ্রাসা লোগো"
                  className="h-11 w-11 rounded-full object-contain"
                />
              </div>
              <div>
                <h2 className="text-base font-bold text-brand-700 dark:text-slate-100">
                  আন নাহদা মাদ্রাসা
                </h2>
                <p className="text-xs text-forest-700 dark:text-gold-400">
                  গ্লোবাল মডেল মাদ্রাসা
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={downloadingZip}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {downloadingZip ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                ZIP ডাউনলোড
              </button>
              <PWAInstallButton />
            </div>
          </div>

          <div className="hidden lg:mb-6 lg:flex lg:items-center lg:justify-end lg:gap-2.5">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {downloadingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              প্রজেক্ট ZIP ডাউনলোড (GitHub)
            </button>
            <PWAInstallButton />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6 flex items-center gap-3.5">
              <img
                src={DEFAULT_LOGO_PATH}
                alt="আন নাহদা মাদ্রাসা"
                className="h-12 w-12 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5"
              />
              <div>
                <h2 className="text-xl font-bold text-brand-700 dark:text-slate-100">
                  {mode === 'login' && 'আন নাহদা মাদ্রাসা — লগইন'}
                  {mode === 'reset' && 'পাসওয়ার্ড পুনরুদ্ধার'}
                  {mode === 'bootstrap' && 'প্রাথমিক Admin সেটআপ'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'login' && 'আপনার নির্ধারিত ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'}
                  {mode === 'reset' && 'আপনার নিবন্ধিত ইমেইলে রিসেট লিংক পাঠানো হবে।'}
                  {mode === 'bootstrap' && 'সিস্টেমে কোনো Admin না থাকলে প্রথম Admin অ্যাকাউন্ট তৈরি করুন।'}
                </p>
              </div>
            </div>

            {(schemaError || networkError || errorMsg) && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="leading-snug">{errorMsg || schemaError || networkError}</span>
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-forest-600/30 bg-emerald-50 p-3.5 text-sm text-forest-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" />
                <span className="leading-snug">{successMsg}</span>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    ইমেইল ঠিকানা
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@madrasa.edu.bd"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      পাসওয়ার্ড
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setMode('reset');
                      }}
                      className="text-xs font-medium text-brand-700 hover:underline dark:text-gold-400"
                    >
                      পাসওয়ার্ড ভুলে গেছেন?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-11 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}
                </button>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handlePasswordReset} className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    নিবন্ধিত ইমেইল
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@madrasa.edu.bd"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  রিসেট লিংক পাঠান
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2 text-center text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  লগইন পেজে ফিরে যান
                </button>
              </form>
            )}

            {mode === 'bootstrap' && (
              <form onSubmit={handleBootstrapAdmin} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Admin-এর পূর্ণ নাম
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="মাওলানা আব্দুল্লাহ আল মামুন"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    ইমেইল
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="principal@annahda.edu.bd"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    মোবাইল নম্বর
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="শক্তিশালী পাসওয়ার্ড দিন"
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  প্রথম Admin তৈরি করুন
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full py-2 text-center text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  লগইন পেজে ফিরে যান
                </button>
              </form>
            )}

            {mode === 'login' && (
              <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('bootstrap');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-brand-700 dark:text-slate-400 dark:hover:text-gold-400"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  প্রথমবার ইনস্টল? প্রাথমিক Admin অ্যাকাউন্ট তৈরি করুন
                </button>
                <div>
                  <button
                    type="button"
                    onClick={handleDownloadZip}
                    disabled={downloadingZip}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-gold-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    GitHub-এ আপলোডের জন্য সম্পূর্ণ প্রজেক্ট ZIP ডাউনলোড করুন
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
