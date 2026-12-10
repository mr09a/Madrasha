import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, RotateCcw, AlertCircle, Loader2, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type {
  Exam,
  ExamResult,
  PromotionHistory,
  PromotionRule,
  SchoolClass,
  Student,
} from '../types/database';
import { formatDateBD } from '../utils/formatters';

interface PreviewRow extends ExamResult {
  students?: Student;
}

interface HistoryWithStudent extends PromotionHistory {
  students?: Student;
}

export const PromotionModule: React.FC = () => {
  const { profile, settings, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [annualExams, setAnnualExams] = useState<Exam[]>([]);
  const [rules, setRules] = useState<PromotionRule[]>([]);
  const [history, setHistory] = useState<HistoryWithStudent[]>([]);

  const [selectedExamId, setSelectedExamId] = useState('');
  const [targetYear, setTargetYear] = useState(() => {
    const cur = Number(settings?.current_academic_year || '2026');
    return Number.isNaN(cur) ? '2027' : String(cur + 1);
  });
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [executing, setExecuting] = useState(false);

  const classesMap: Record<string, string> = {};
  classes.forEach((c) => {
    classesMap[c.id] = c.name;
  });

  const loadData = useCallback(async () => {
    if (!profile) return;
    const [clsRes, exRes, rulesRes, histRes] = await Promise.all([
      supabase
        .from('school_classes')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .order('display_order'),
      supabase
        .from('exams')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .eq('exam_type', 'annual')
        .eq('result_status', 'published')
        .order('exam_date', { ascending: false }),
      supabase
        .from('promotion_rules')
        .select('*')
        .eq('organization_id', profile.organization_id),
      supabase
        .from('promotion_history')
        .select('*, students(*)')
        .eq('organization_id', profile.organization_id)
        .order('promoted_at', { ascending: false })
        .limit(50),
    ]);

    setClasses((clsRes.data as SchoolClass[]) || []);
    const annList = (exRes.data as Exam[]) || [];
    setAnnualExams(annList);
    if (annList.length > 0 && !selectedExamId) {
      setSelectedExamId(annList[0].id);
    }
    setRules((rulesRes.data as PromotionRule[]) || []);
    setHistory((histRes.data as HistoryWithStudent[]) || []);
  }, [profile, selectedExamId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedExamId) {
      setPreviewRows([]);
      return;
    }
    supabase
      .from('exam_results')
      .select('*, students(*)')
      .eq('exam_id', selectedExamId)
      .order('merit_position', { ascending: true, nullsFirst: false })
      .then(({ data }) => {
        setPreviewRows((data as PreviewRow[]) || []);
      });
  }, [selectedExamId]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin প্রমোশন পরিচালনা করতে পারবেন।</p>;
  }

  const selectedExam = annualExams.find((e) => e.id === selectedExamId);
  const currentRule = rules.find((r) => r.from_class_id === selectedExam?.class_id);

  const handleUpdateRule = async (fromClassId: string, nextClassId: string | null) => {
    if (!profile) return;
    const { error } = await supabase.from('promotion_rules').upsert(
      {
        organization_id: profile.organization_id,
        from_class_id: fromClassId,
        next_class_id: nextClassId || null,
      },
      { onConflict: 'organization_id,from_class_id' }
    );
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Promotion Rule সংরক্ষিত হয়েছে।');
      loadData();
    }
  };

  const handleExecutePromotion = async () => {
    if (!selectedExamId || !targetYear.trim()) return;

    const ok = await confirm({
      title: 'বার্ষিক প্রমোশন নিশ্চিত করুন',
      message: `${selectedExam?.name}-এর প্রকাশিত ফলাফল অনুযায়ী উত্তীর্ণ শিক্ষার্থীরা ${
        currentRule?.next_class_id
          ? classesMap[currentRule.next_class_id]
          : 'উত্তীর্ণ/গ্র্যাজুয়েট'
      } শ্রেণিতে উন্নীত হবে এবং অকৃতকার্যরা একই শ্রেণিতে থাকবে। নতুন শিক্ষাবর্ষ: ${targetYear}। নিশ্চিত করতে চান?`,
      confirmLabel: 'হ্যাঁ, প্রমোশন কার্যকর করুন',
    });
    if (!ok) return;

    setExecuting(true);
    try {
      const { data, error } = await supabase.rpc('execute_annual_promotion', {
        p_annual_exam_id: selectedExamId,
        p_target_academic_year: targetYear.trim(),
      });
      if (error) throw error;
      const summary = data as { promoted: number; retained: number; graduated: number };
      showToast(
        `প্রমোশন সম্পন্ন: উন্নীত ${summary.promoted} জন, একই শ্রেণিতে ${summary.retained} জন, সম্পন্ন ${summary.graduated} জন।`
      );
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'প্রমোশন কার্যকর ব্যর্থ হয়েছে।', 'error');
    } finally {
      setExecuting(false);
    }
  };

  const handleRevertPromotion = async () => {
    if (!selectedExamId) return;
    const ok = await confirm({
      title: 'প্রমোশন পূর্বাবস্থায় ফিরিয়ে নিন (Recovery)',
      message:
        'এই বার্ষিক পরীক্ষার মাধ্যমে কার্যকর হওয়া সকল শিক্ষার্থীর শ্রেণি ও শিক্ষাবর্ষ পূর্বের অবস্থায় ফিরিয়ে নেওয়া হবে। নিশ্চিত?',
      confirmLabel: 'হ্যাঁ, ফিরিয়ে নিন',
      destructive: true,
    });
    if (!ok) return;

    setExecuting(true);
    try {
      const { data, error } = await supabase.rpc('revert_promotion_batch', {
        p_annual_exam_id: selectedExamId,
      });
      if (error) throw error;
      const res = data as { reverted: number };
      showToast(`${res.reverted} জন শিক্ষার্থীর প্রমোশন সফলভাবে পূর্বাবস্থায় ফেরানো হয়েছে।`);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Recovery ব্যর্থ হয়েছে।', 'error');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 p-4 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <span>
          নিয়ম: শুধুমাত্র প্রকাশিত <strong>বার্ষিক পরীক্ষা (Annual Exam)</strong> থেকে প্রমোশন কার্যকর করা যায়। সাপ্তাহিক বা সাময়িক পরীক্ষা থেকে প্রমোশন করা যায় না।
        </span>
      </div>

      {/* Promotion Execution Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-4 text-base font-bold">বার্ষিক প্রমোশন প্রিভিউ ও অনুমোদন</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">প্রকাশিত বার্ষিক পরীক্ষা</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {annualExams.length === 0 ? (
                <option value="">কোনো প্রকাশিত বার্ষিক পরীক্ষা নেই</option>
              ) : (
                annualExams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({classesMap[ex.class_id]} · {ex.academic_year})
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">নতুন শিক্ষাবর্ষ</label>
            <input
              type="text"
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={executing || !selectedExamId || previewRows.length === 0}
              onClick={handleExecutePromotion}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-4 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {executing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUpRight className="h-4 w-4" />}
              প্রমোশন নিশ্চিত করুন
            </button>
            <button
              type="button"
              disabled={executing || !selectedExamId}
              onClick={handleRevertPromotion}
              title="ভুল হলে ফিরিয়ে নিন"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800 dark:text-rose-400"
            >
              <RotateCcw className="h-4 w-4" />
              Recovery
            </button>
          </div>
        </div>

        {/* Preview Table */}
        {previewRows.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">রোল</th>
                  <th className="py-2 pr-3">শিক্ষার্থী</th>
                  <th className="py-2 pr-3">বার্ষিক ফলাফল</th>
                  <th className="py-2 pr-3">শতকরা</th>
                  <th className="py-2">প্রস্তাবিত নতুন শ্রেণি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-mono-tabular">{r.students?.roll_number}</td>
                    <td className="py-2 pr-3 font-medium">{r.students?.name_bn}</td>
                    <td className="py-2 pr-3">
                      <span className={r.is_passed ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                        {r.is_passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono-tabular">{r.percentage}%</td>
                    <td className="py-2 font-medium">
                      {r.is_passed
                        ? currentRule?.next_class_id
                          ? `${classesMap[currentRule.next_class_id]} (উন্নীত)`
                          : 'সমাপনী / গ্র্যাজুয়েট'
                        : `${classesMap[r.class_id]} (একই শ্রেণিতে থাকবে)`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Promotion Rules Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-base font-bold">শ্রেণি প্রমোশন নিয়ম (Class 10 সহ নির্ধারণযোগ্য)</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => {
            const r = rules.find((rule) => rule.from_class_id === cls.id);
            return (
              <div
                key={cls.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
              >
                <span className="font-semibold">{cls.name} →</span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={r?.next_class_id || ''}
                    onChange={(e) => handleUpdateRule(cls.id, e.target.value || null)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">সমাপনী / গ্র্যাজুয়েট</option>
                    {classes.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.name}
                      </option>
                    ))}
                  </select>
                  <Save className="h-3.5 w-3.5 text-slate-400" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Promotion History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-base font-bold">প্রমোশন ইতিহাস (History)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">শিক্ষার্থী</th>
                <th className="py-2 pr-3">পূর্ববর্তী শ্রেণি</th>
                <th className="py-2 pr-3">নতুন শ্রেণি</th>
                <th className="py-2 pr-3">শিক্ষাবর্ষ</th>
                <th className="py-2 pr-3">ফলাফল</th>
                <th className="py-2">তারিখ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    এখনো কোনো প্রমোশন রেকর্ড নেই।
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-medium">
                      {h.students?.name_bn || h.student_id}
                    </td>
                    <td className="py-2 pr-3">{classesMap[h.from_class_id] || '—'}</td>
                    <td className="py-2 pr-3">
                      {h.to_class_id ? classesMap[h.to_class_id] : 'সমাপনী'}
                    </td>
                    <td className="py-2 pr-3 font-mono-tabular">
                      {h.from_academic_year} → {h.to_academic_year}
                    </td>
                    <td className="py-2 pr-3 font-semibold">{h.result_status}</td>
                    <td className="py-2 font-mono-tabular">{formatDateBD(h.promoted_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
