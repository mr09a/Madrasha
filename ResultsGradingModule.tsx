import React, { useCallback, useEffect, useState } from 'react';
import { Calculator, Globe, EyeOff, Plus, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { Exam, ExamResult, GradeRule, SchoolClass, Student } from '../types/database';
import { EXAM_TYPE_LABELS, RESULT_STATUS_LABELS } from '../utils/formatters';

interface ResultRow extends ExamResult {
  students?: Student;
}

export const ResultsGradingModule: React.FC = () => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [activeSubTab, setActiveSubTab] = useState<'results' | 'grading'>('results');
  const [exams, setExams] = useState<Exam[]>([]);
  const [classesMap, setClassesMap] = useState<Record<string, string>>({});
  const [selectedExamId, setSelectedExamId] = useState('');
  const [results, setResults] = useState<ResultRow[]>([]);
  const [gradeRules, setGradeRules] = useState<GradeRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);

  const [newGrade, setNewGrade] = useState({
    min_percentage: 0,
    max_percentage: 100,
    grade_letter: '',
    grade_point: 0,
    remarks: '',
  });

  const loadBase = useCallback(async () => {
    if (!profile) return;
    const [{ data: clsData }, { data: exData }, { data: grData }] = await Promise.all([
      supabase
        .from('school_classes')
        .select('*')
        .eq('organization_id', profile.organization_id),
      supabase
        .from('exams')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .neq('status', 'inactive')
        .order('exam_date', { ascending: false }),
      supabase
        .from('grade_rules')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .order('min_percentage', { ascending: false }),
    ]);

    const cMap: Record<string, string> = {};
    ((clsData as SchoolClass[]) || []).forEach((c) => {
      cMap[c.id] = c.name;
    });
    setClassesMap(cMap);

    const allExams = (exData as Exam[]) || [];
    const assignedIds = assignedClasses.map((a) => a.class_id);
    const scopedExams = isAdmin
      ? allExams
      : allExams.filter((e) => assignedIds.includes(e.class_id));
    setExams(scopedExams);

    if (scopedExams.length > 0 && !selectedExamId) {
      setSelectedExamId(scopedExams[0].id);
    }

    setGradeRules((grData as GradeRule[]) || []);
  }, [profile, assignedClasses, isAdmin, selectedExamId]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const loadExamResults = useCallback(async () => {
    if (!selectedExamId) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('exam_results')
        .select('*, students(*)')
        .eq('exam_id', selectedExamId)
        .order('merit_position', { ascending: true, nullsFirst: false });
      if (error) throw error;
      setResults((data as ResultRow[]) || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ফলাফল লোড ব্যর্থ।', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedExamId, showToast]);

  useEffect(() => {
    loadExamResults();
  }, [loadExamResults]);

  const selectedExam = exams.find((e) => e.id === selectedExamId);

  const handleCalculateResults = async () => {
    if (!isAdmin || !selectedExamId) return;
    setCalculating(true);
    try {
      const { data, error } = await supabase.rpc('calculate_exam_results', {
        p_exam_id: selectedExamId,
      });
      if (error) throw error;

      const summary = data as { processed: number; incomplete_students: number };
      if (summary.incomplete_students > 0) {
        showToast(
          `${summary.processed} জন শিক্ষার্থীর ফলাফল হিসাব হয়েছে। সতর্কতা: ${summary.incomplete_students} জন শিক্ষার্থীর আবশ্যক বিষয়ের নম্বর অসম্পূর্ণ রয়েছে!`,
          'warning'
        );
      } else {
        showToast(`${summary.processed} জন শিক্ষার্থীর ফলাফল ও মেধাতালিকা সঠিকভাবে প্রস্তুত হয়েছে।`);
      }
      await loadExamResults();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ফলাফল প্রস্তুত ব্যর্থ।', 'error');
    } finally {
      setCalculating(false);
    }
  };

  const handlePublishToggle = async (publish: boolean) => {
    if (!isAdmin || !profile || !selectedExam) return;

    const incomplete = results.filter((r) => r.missing_subjects_count > 0).length;
    if (publish && (results.length === 0 || incomplete > 0)) {
      const ok = await confirm({
        title: 'ফলাফল প্রকাশের পূর্বে সতর্কতা',
        message:
          results.length === 0
            ? 'আগে ফলাফল হিসাব করুন। এখনই প্রকাশ করবেন?'
            : `${incomplete} জন শিক্ষার্থীর কিছু বিষয়ের নম্বর অসম্পূর্ণ রয়েছে। তবুও কি ফলাফল প্রকাশ করতে চান?`,
        confirmLabel: 'হ্যাঁ, প্রকাশ করুন',
      });
      if (!ok) return;
    }

    try {
      const nextResultStatus = publish ? 'published' : 'unpublished';
      await Promise.all([
        supabase
          .from('exams')
          .update({
            result_status: nextResultStatus,
            published_at: publish ? new Date().toISOString() : null,
            published_by: publish ? profile.id : null,
          })
          .eq('id', selectedExam.id),
        supabase
          .from('exam_results')
          .update({ is_published: publish })
          .eq('exam_id', selectedExam.id),
      ]);

      await supabase.rpc('log_audit_event', {
        p_action: publish ? 'RESULT_PUBLISH' : 'RESULT_UNPUBLISH',
        p_table_name: 'exams',
        p_record_id: selectedExam.id,
      });

      showToast(publish ? 'ফলাফল আনুষ্ঠানিকভাবে প্রকাশিত হয়েছে।' : 'ফলাফল অপ্রকাশিত করা হয়েছে।');
      loadBase();
      loadExamResults();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'প্রকাশনা আপডেট ব্যর্থ।', 'error');
    }
  };

  const handleAddGradeRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin || !newGrade.grade_letter.trim()) return;
    try {
      const { error } = await supabase.from('grade_rules').upsert(
        {
          organization_id: profile.organization_id,
          min_percentage: Number(newGrade.min_percentage),
          max_percentage: Number(newGrade.max_percentage),
          grade_letter: newGrade.grade_letter.trim().toUpperCase(),
          grade_point: Number(newGrade.grade_point),
          remarks: newGrade.remarks.trim() || null,
          display_order: gradeRules.length + 1,
        },
        { onConflict: 'organization_id,grade_letter' }
      );
      if (error) throw error;
      showToast('গ্রেড নিয়ম সংরক্ষিত হয়েছে।');
      setNewGrade({ min_percentage: 0, max_percentage: 100, grade_letter: '', grade_point: 0, remarks: '' });
      loadBase();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'গ্রেড সংরক্ষণ ব্যর্থ।', 'error');
    }
  };

  const handleDeleteGradeRule = async (id: string) => {
    if (!isAdmin) return;
    const { error } = await supabase.from('grade_rules').delete().eq('id', id);
    if (!error) {
      showToast('গ্রেড নিয়ম মুছে ফেলা হয়েছে।');
      loadBase();
    }
  };

  const incompleteCount = results.filter((r) => r.missing_subjects_count > 0).length;

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setActiveSubTab('results')}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeSubTab === 'results'
                ? 'bg-brand-700 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            পরীক্ষার ফলাফল ও মেধাতালিকা
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveSubTab('grading')}
              className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                activeSubTab === 'grading'
                  ? 'bg-brand-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              গ্রেডিং সিস্টেম নিয়ম
            </button>
          )}
        </div>
      </div>

      {activeSubTab === 'results' ? (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="min-w-[260px] flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                পরীক্ষা নির্বাচন করুন
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => setSelectedExamId(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} — {classesMap[ex.class_id] || ''} ({EXAM_TYPE_LABELS[ex.exam_type]},{' '}
                    {ex.academic_year})
                  </option>
                ))}
              </select>
            </div>

            {selectedExam && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  অবস্থা: <strong>{RESULT_STATUS_LABELS[selectedExam.result_status]}</strong>
                </span>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={calculating}
                      onClick={handleCalculateResults}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                    >
                      {calculating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Calculator className="h-4 w-4" />
                      )}
                      ফলাফল প্রস্তুত করুন
                    </button>
                    {selectedExam.result_status === 'published' ? (
                      <button
                        type="button"
                        onClick={() => handlePublishToggle(false)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <EyeOff className="h-4 w-4" />
                        অপ্রকাশিত করুন
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePublishToggle(true)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
                      >
                        <Globe className="h-4 w-4" />
                        ফলাফল প্রকাশ করুন
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {incompleteCount > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                সতর্কতা: {incompleteCount} জন শিক্ষার্থীর আবশ্যক বিষয়ের নম্বর অনুপস্থিত থাকায় তাদের ফলাফল উত্তীর্ণ বা মেধাতালিকায় অন্তর্ভুক্ত করা হয়নি।
              </span>
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                    <th className="px-4 py-3">মেধাক্রম</th>
                    <th className="px-4 py-3">রোল</th>
                    <th className="px-4 py-3">শিক্ষার্থীর নাম</th>
                    <th className="px-4 py-3 text-right">প্রাপ্ত / পূর্ণমান</th>
                    <th className="px-4 py-3 text-right">শতকরা (%)</th>
                    <th className="px-4 py-3 text-right">গড়</th>
                    <th className="px-4 py-3">গ্রেড</th>
                    {settings?.gpa_enabled && <th className="px-4 py-3 text-right">GPA</th>}
                    <th className="px-4 py-3">ফলাফল</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        ফলাফল লোড হচ্ছে...
                      </td>
                    </tr>
                  ) : results.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        এই পরীক্ষার ফলাফল এখনো প্রস্তুত করা হয়নি।
                      </td>
                    </tr>
                  ) : (
                    results.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono-tabular font-bold text-emerald-800 dark:text-emerald-400">
                          {r.merit_position ? `#${r.merit_position}` : '—'}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">{r.students?.roll_number}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold">{r.students?.name_bn}</div>
                          <div className="text-xs text-slate-500">
                            পিতা: {r.students?.father_name}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular">
                          {r.total_obtained} / {r.total_full_marks}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular">{r.percentage}%</td>
                        <td className="px-4 py-3 text-right font-mono-tabular">{r.average_marks}</td>
                        <td className="px-4 py-3 font-bold">{r.grade_letter}</td>
                        {settings?.gpa_enabled && (
                          <td className="px-4 py-3 text-right font-mono-tabular">
                            {r.grade_point ?? '—'}
                          </td>
                        )}
                        <td className="px-4 py-3 text-xs font-semibold">
                          {r.missing_subjects_count > 0 ? (
                            <span className="text-amber-700 dark:text-amber-400">
                              অসম্পূর্ণ ({r.missing_subjects_count} বিষয়)
                            </span>
                          ) : r.is_passed ? (
                            <span className="text-emerald-700 dark:text-emerald-400">উত্তীর্ণ</span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400">অকৃতকার্য</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Grading Rules Management */
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-bold">গ্রেডিং নিয়মাবলি নির্ধারণ (Admin Settings)</h3>
          <form onSubmit={handleAddGradeRule} className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div>
              <label className="mb-1 block text-xs font-medium">ন্যূনতম %</label>
              <input
                type="number"
                step="0.01"
                required
                value={newGrade.min_percentage}
                onChange={(e) =>
                  setNewGrade({ ...newGrade, min_percentage: Number(e.target.value) })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">সর্বোচ্চ %</label>
              <input
                type="number"
                step="0.01"
                required
                value={newGrade.max_percentage}
                onChange={(e) =>
                  setNewGrade({ ...newGrade, max_percentage: Number(e.target.value) })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Grade Letter</label>
              <input
                type="text"
                required
                value={newGrade.grade_letter}
                onChange={(e) => setNewGrade({ ...newGrade, grade_letter: e.target.value })}
                placeholder="A+"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Grade Point</label>
              <input
                type="number"
                step="0.01"
                value={newGrade.grade_point}
                onChange={(e) => setNewGrade({ ...newGrade, grade_point: Number(e.target.value) })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">মন্তব্য</label>
              <input
                type="text"
                value={newGrade.remarks}
                onChange={(e) => setNewGrade({ ...newGrade, remarks: e.target.value })}
                placeholder="মুমতাজ"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                সংরক্ষণ
              </button>
            </div>
          </form>

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                <th className="py-2.5">শতকরা সীমা</th>
                <th className="py-2.5">গ্রেড</th>
                <th className="py-2.5">গ্রেড পয়েন্ট</th>
                <th className="py-2.5">মন্তব্য</th>
                <th className="py-2.5 text-right">মুছুন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {gradeRules.map((g) => (
                <tr key={g.id}>
                  <td className="py-2.5 font-mono-tabular">
                    {g.min_percentage}% – {g.max_percentage}%
                  </td>
                  <td className="py-2.5 font-bold">{g.grade_letter}</td>
                  <td className="py-2.5 font-mono-tabular">{g.grade_point ?? '—'}</td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{g.remarks || '—'}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteGradeRule(g.id)}
                      className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
