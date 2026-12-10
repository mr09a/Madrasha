import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Power, X, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { Exam, ExamStatus, ExamSubject, ExamType, SchoolClass, Subject } from '../types/database';
import {
  EXAM_STATUS_LABELS,
  EXAM_TYPE_LABELS,
  formatDateBD,
  RESULT_STATUS_LABELS,
} from '../utils/formatters';

interface SubjectSelection {
  subject_id: string;
  name: string;
  selected: boolean;
  full_marks: number;
  pass_marks: number;
  is_compulsory: boolean;
}

export const ExamsModule: React.FC = () => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    name: '',
    exam_type: 'first_term' as ExamType,
    academic_year: settings?.current_academic_year || '2026',
    class_id: '',
    exam_date: new Date().toISOString().slice(0, 10),
    status: 'ongoing' as ExamStatus,
  });

  const [subjectRows, setSubjectRows] = useState<SubjectSelection[]>([]);

  const classesMap: Record<string, string> = {};
  classes.forEach((c) => {
    classesMap[c.id] = c.name;
  });

  const fetchExams = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [{ data: clsData }, { data: examData, error }] = await Promise.all([
        supabase
          .from('school_classes')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .order('display_order'),
        supabase
          .from('exams')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .order('exam_date', { ascending: false }),
      ]);
      if (error) throw error;

      const allCls = (clsData as SchoolClass[]) || [];
      setClasses(allCls);

      const allEx = (examData as Exam[]) || [];
      const assignedIds = assignedClasses.map((a) => a.class_id);
      setExams(isAdmin ? allEx : allEx.filter((e) => assignedIds.includes(e.class_id)));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পরীক্ষা তালিকা লোড ব্যর্থ।', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, isAdmin, assignedClasses, showToast]);

  useEffect(() => {
    fetchExams();
  }, [fetchExams]);

  const loadSubjectsForClass = async (classId: string, examId?: string) => {
    if (!profile || !classId) {
      setSubjectRows([]);
      return;
    }

    const [{ data: subjData }, { data: exSubjData }] = await Promise.all([
      supabase
        .from('subjects')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .eq('class_id', classId)
        .eq('is_active', true)
        .order('display_order'),
      examId
        ? supabase.from('exam_subjects').select('*').eq('exam_id', examId)
        : Promise.resolve({ data: [] }),
    ]);

    const subjs = (subjData as Subject[]) || [];
    const existingExSubjs = (exSubjData as ExamSubject[]) || [];

    setSubjectRows(
      subjs.map((s) => {
        const matched = existingExSubjs.find((es) => es.subject_id === s.id);
        return {
          subject_id: s.id,
          name: s.name,
          selected: examId ? Boolean(matched) : true,
          full_marks: matched ? matched.full_marks : s.full_marks,
          pass_marks: matched ? matched.pass_marks : s.pass_marks,
          is_compulsory: matched ? matched.is_compulsory : s.is_compulsory,
        };
      })
    );
  };

  const openCreateModal = () => {
    const firstClass = classes.find((c) => c.is_active)?.id || '';
    setEditingExam(null);
    setFormState({
      name: '',
      exam_type: 'first_term',
      academic_year: settings?.current_academic_year || '2026',
      class_id: firstClass,
      exam_date: new Date().toISOString().slice(0, 10),
      status: 'ongoing',
    });
    loadSubjectsForClass(firstClass);
    setModalOpen(true);
  };

  const openEditModal = (exam: Exam) => {
    setEditingExam(exam);
    setFormState({
      name: exam.name,
      exam_type: exam.exam_type,
      academic_year: exam.academic_year,
      class_id: exam.class_id,
      exam_date: exam.exam_date,
      status: exam.status,
    });
    loadSubjectsForClass(exam.class_id, exam.id);
    setModalOpen(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !isAdmin) return;

    const chosenSubjects = subjectRows.filter((s) => s.selected);
    if (chosenSubjects.length === 0) {
      showToast('অন্তত একটি বিষয় নির্বাচন করুন।', 'error');
      return;
    }

    for (const cs of chosenSubjects) {
      if (Number(cs.pass_marks) > Number(cs.full_marks)) {
        showToast(`${cs.name}-এর পাস নম্বর পূর্ণমানের বেশি হতে পারবে না।`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      let examId = editingExam?.id;
      const payload = {
        organization_id: profile.organization_id,
        name: formState.name.trim(),
        exam_type: formState.exam_type,
        academic_year: formState.academic_year.trim(),
        class_id: formState.class_id,
        exam_date: formState.exam_date,
        status: formState.status,
      };

      if (editingExam) {
        const { error } = await supabase.from('exams').update(payload).eq('id', editingExam.id);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase
          .from('exams')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        examId = inserted.id;
      }

      if (examId) {
        await supabase.from('exam_subjects').delete().eq('exam_id', examId);
        const esRows = chosenSubjects.map((s) => ({
          organization_id: profile.organization_id,
          exam_id: examId,
          subject_id: s.subject_id,
          full_marks: Number(s.full_marks),
          pass_marks: Number(s.pass_marks),
          is_compulsory: s.is_compulsory,
        }));
        const { error: esErr } = await supabase.from('exam_subjects').insert(esRows);
        if (esErr) throw esErr;

        await supabase.rpc('log_audit_event', {
          p_action: editingExam ? 'EXAM_UPDATE' : 'EXAM_CREATE',
          p_table_name: 'exams',
          p_record_id: examId,
          p_after_value: { ...payload, subject_count: esRows.length },
        });
      }

      showToast(editingExam ? 'পরীক্ষা হালনাগাদ হয়েছে।' : 'নতুন পরীক্ষা তৈরি হয়েছে।');
      setModalOpen(false);
      fetchExams();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'পরীক্ষা সংরক্ষণ ব্যর্থ।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleInactive = async (exam: Exam) => {
    if (!isAdmin) return;
    const nextStatus: ExamStatus = exam.status === 'inactive' ? 'ongoing' : 'inactive';
    const { error } = await supabase.from('exams').update({ status: nextStatus }).eq('id', exam.id);
    if (!error) {
      showToast(nextStatus === 'inactive' ? 'পরীক্ষা নিষ্ক্রিয় করা হয়েছে।' : 'পরীক্ষা পুনরায় সক্রিয় করা হয়েছে।');
      fetchExams();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">পরীক্ষা ব্যবস্থাপনা</h2>
          <p className="text-xs text-slate-500">
            প্রতিটি পরীক্ষার ফলাফল সম্পূর্ণ স্বতন্ত্রভাবে সংরক্ষিত ও হিসাব করা হয়
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" />
            নতুন পরীক্ষা তৈরি করুন
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <th className="px-4 py-3">পরীক্ষার নাম</th>
                <th className="px-4 py-3">ধরন</th>
                <th className="px-4 py-3">শ্রেণি ও শিক্ষাবর্ষ</th>
                <th className="px-4 py-3">তারিখ</th>
                <th className="px-4 py-3">অবস্থা</th>
                <th className="px-4 py-3">ফলাফল</th>
                {isAdmin && <th className="px-4 py-3 text-right">কার্যক্রম</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    কোনো পরীক্ষা তৈরি করা হয়নি।
                  </td>
                </tr>
              ) : (
                exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold">{ex.name}</td>
                    <td className="px-4 py-3 text-xs">{EXAM_TYPE_LABELS[ex.exam_type]}</td>
                    <td className="px-4 py-3 text-xs">
                      {classesMap[ex.class_id] || '—'} ·{' '}
                      <span className="font-mono-tabular">{ex.academic_year}</span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs">
                      {formatDateBD(ex.exam_date)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {EXAM_STATUS_LABELS[ex.status]}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span
                        className={
                          ex.result_status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {RESULT_STATUS_LABELS[ex.result_status]}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(ex)}
                          className="mr-1 rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          title="সম্পাদনা"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleInactive(ex)}
                          className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                          title={ex.status === 'inactive' ? 'সক্রিয় করুন' : 'নিষ্ক্রিয় করুন'}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Exam Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-lg font-bold">
                {editingExam ? 'পরীক্ষা সম্পাদনা' : 'নতুন পরীক্ষা তৈরি'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExam} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">পরীক্ষার নাম *</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    placeholder="যেমন: প্রথম সাময়িক পরীক্ষা ২০২৬"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">পরীক্ষার ধরন *</label>
                  <select
                    value={formState.exam_type}
                    onChange={(e) =>
                      setFormState({ ...formState, exam_type: e.target.value as ExamType })
                    }
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="weekly">সাপ্তাহিক পরীক্ষা</option>
                    <option value="first_term">প্রথম সাময়িক পরীক্ষা</option>
                    <option value="second_term">দ্বিতীয় সাময়িক পরীক্ষা</option>
                    <option value="annual">বার্ষিক পরীক্ষা</option>
                    <option value="other">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">শ্রেণি *</label>
                  <select
                    required
                    disabled={Boolean(editingExam)}
                    value={formState.class_id}
                    onChange={(e) => {
                      setFormState({ ...formState, class_id: e.target.value });
                      loadSubjectsForClass(e.target.value);
                    }}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {classes
                      .filter((c) => c.is_active)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">শিক্ষাবর্ষ *</label>
                  <input
                    type="text"
                    required
                    value={formState.academic_year}
                    onChange={(e) => setFormState({ ...formState, academic_year: e.target.value })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">পরীক্ষার তারিখ *</label>
                  <input
                    type="date"
                    required
                    value={formState.exam_date}
                    onChange={(e) => setFormState({ ...formState, exam_date: e.target.value })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">পরীক্ষার অবস্থা</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({ ...formState, status: e.target.value as ExamStatus })
                    }
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="draft">খসড়া</option>
                    <option value="ongoing">চলমান</option>
                    <option value="completed">সম্পন্ন</option>
                    <option value="inactive">নিষ্ক্রিয়</option>
                  </select>
                </div>
              </div>

              {/* Exam Subjects Selection */}
              <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <h4 className="mb-2 text-sm font-bold">নির্বাচিত বিষয় ও নম্বর বিন্যাস</h4>
                {subjectRows.length === 0 ? (
                  <p className="text-xs text-amber-700">
                    এই শ্রেণিতে কোনো সক্রিয় বিষয় নেই। আগে "শ্রেণি ও বিষয়" থেকে বিষয় যোগ করুন।
                  </p>
                ) : (
                  <div className="space-y-2">
                    {subjectRows.map((sr, idx) => (
                      <div
                        key={sr.subject_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                      >
                        <label className="flex items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            checked={sr.selected}
                            onChange={(e) => {
                              const copy = [...subjectRows];
                              copy[idx].selected = e.target.checked;
                              setSubjectRows(copy);
                            }}
                            className="h-4 w-4 accent-brand-700"
                          />
                          {sr.name}
                        </label>
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1">
                            পূর্ণমান:
                            <input
                              type="number"
                              min={1}
                              value={sr.full_marks}
                              onChange={(e) => {
                                const copy = [...subjectRows];
                                copy[idx].full_marks = Number(e.target.value);
                                setSubjectRows(copy);
                              }}
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-right dark:border-slate-700 dark:bg-slate-950"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            পাস:
                            <input
                              type="number"
                              min={0}
                              value={sr.pass_marks}
                              onChange={(e) => {
                                const copy = [...subjectRows];
                                copy[idx].pass_marks = Number(e.target.value);
                                setSubjectRows(copy);
                              }}
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-right dark:border-slate-700 dark:bg-slate-950"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={sr.is_compulsory}
                              onChange={(e) => {
                                const copy = [...subjectRows];
                                copy[idx].is_compulsory = e.target.checked;
                                setSubjectRows(copy);
                              }}
                              className="h-3.5 w-3.5 accent-brand-700"
                            />
                            আবশ্যক
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
