import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Save, Send, Lock, CheckCircle, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type {
  Exam,
  ExamClassSubmission,
  ExamSubject,
  Mark,
  SchoolClass,
  Student,
  Subject,
} from '../types/database';
import { MARK_STATUS_LABELS } from '../utils/formatters';

interface MarkRowState {
  student: Student;
  markId?: string;
  marksInput: string;
  isAbsent: boolean;
  status: string;
  version?: number;
  dirty: boolean;
}

export const MarksEntryModule: React.FC = () => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examSubjects, setExamSubjects] = useState<Array<ExamSubject & { subjects?: Subject }>>([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');

  const [rows, setRows] = useState<MarkRowState[]>([]);
  const [submission, setSubmission] = useState<ExamClassSubmission | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [concurrencyConflict, setConcurrencyConflict] = useState<string | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const allowedClassIds = useMemo(
    () => (isAdmin ? classes.map((c) => c.id) : assignedClasses.map((a) => a.class_id)),
    [isAdmin, classes, assignedClasses]
  );

  // Load classes & exams
  useEffect(() => {
    if (!profile) return;
    Promise.all([
      supabase
        .from('school_classes')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .eq('is_active', true)
        .order('display_order'),
      supabase
        .from('exams')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .neq('status', 'inactive')
        .order('exam_date', { ascending: false }),
    ]).then(([clsRes, exRes]) => {
      const clsList = (clsRes.data as SchoolClass[]) || [];
      setClasses(clsList);
      setExams((exRes.data as Exam[]) || []);

      const firstAllowed = isAdmin
        ? clsList[0]?.id || ''
        : assignedClasses[0]?.class_id || '';
      if (firstAllowed && !selectedClassId) {
        setSelectedClassId(firstAllowed);
      }
    });
  }, [profile, isAdmin, assignedClasses, selectedClassId]);

  const classExams = useMemo(
    () => exams.filter((e) => e.class_id === selectedClassId),
    [exams, selectedClassId]
  );

  useEffect(() => {
    if (classExams.length > 0 && !classExams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(classExams[0].id);
    } else if (classExams.length === 0) {
      setSelectedExamId('');
    }
  }, [classExams, selectedExamId]);

  // Load subjects for selected exam
  useEffect(() => {
    if (!selectedExamId) {
      setExamSubjects([]);
      setSelectedSubjectId('');
      return;
    }
    supabase
      .from('exam_subjects')
      .select('*, subjects(*)')
      .eq('exam_id', selectedExamId)
      .then(({ data }) => {
        const list = (data as Array<ExamSubject & { subjects?: Subject }>) || [];
        setExamSubjects(list);
        if (list.length > 0) {
          setSelectedSubjectId(list[0].subject_id);
        } else {
          setSelectedSubjectId('');
        }
      });
  }, [selectedExamId]);

  const activeExam = exams.find((e) => e.id === selectedExamId);
  const activeExamSubject = examSubjects.find((es) => es.subject_id === selectedSubjectId);

  const loadMarksGrid = useCallback(async () => {
    if (!profile || !selectedExamId || !selectedSubjectId || !activeExam) {
      setRows([]);
      setSubmission(null);
      return;
    }

    setLoading(true);
    setConcurrencyConflict(null);
    try {
      const [{ data: stuData }, { data: marksData }, { data: subData }] = await Promise.all([
        supabase
          .from('students')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .eq('class_id', activeExam.class_id)
          .eq('academic_year', activeExam.academic_year)
          .eq('is_active', true)
          .is('deleted_at', null)
          .order('roll_number', { ascending: true }),
        supabase
          .from('marks')
          .select('*')
          .eq('exam_id', selectedExamId)
          .eq('subject_id', selectedSubjectId),
        supabase
          .from('exam_class_submissions')
          .select('*')
          .eq('exam_id', selectedExamId)
          .eq('subject_id', selectedSubjectId)
          .maybeSingle(),
      ]);

      const students = (stuData as Student[]) || [];
      const marks = (marksData as Mark[]) || [];
      setSubmission((subData as ExamClassSubmission) || null);

      const grid: MarkRowState[] = students.map((stu) => {
        const existing = marks.find((m) => m.student_id === stu.id);
        return {
          student: stu,
          markId: existing?.id,
          marksInput: existing ? (existing.is_absent ? '0' : String(existing.marks_obtained)) : '',
          isAbsent: existing?.is_absent ?? false,
          status: existing?.status ?? 'draft',
          version: existing?.version,
          dirty: false,
        };
      });

      setRows(grid);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'নম্বর তালিকা লোড ব্যর্থ।', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, selectedExamId, selectedSubjectId, activeExam, showToast]);

  useEffect(() => {
    loadMarksGrid();
  }, [loadMarksGrid]);

  const isLockedForTeacher =
    !isAdmin &&
    (activeExam?.result_status === 'published' ||
      submission?.status === 'approved' ||
      submission?.status === 'locked');

  const missingCount = useMemo(
    () => rows.filter((r) => !r.isAbsent && r.marksInput.trim() === '').length,
    [rows]
  );

  const validateAndSave = async (submit: boolean) => {
    if (!activeExam || !activeExamSubject) return;

    const entriesToSave: Array<{
      student_id: string;
      marks_obtained: number;
      is_absent: boolean;
      expected_version: number | null;
    }> = [];

    for (const r of rows) {
      if (!r.isAbsent && r.marksInput.trim() === '') {
        if (submit) {
          showToast(
            `রোল ${r.student.roll_number} (${r.student.name_bn})-এর নম্বর ফাঁকা রয়েছে। অনুপস্থিত হলে "অনুপস্থিত" টিক দিন।`,
            'error'
          );
          return;
        }
        continue;
      }

      const num = r.isAbsent ? 0 : Number(r.marksInput);
      if (Number.isNaN(num)) {
        showToast(`রোল ${r.student.roll_number}-এর নম্বর বৈধ সংখ্যা নয়।`, 'error');
        return;
      }
      if (num > activeExamSubject.full_marks) {
        showToast(
          `রোল ${r.student.roll_number}-এর নম্বর (${num}) পূর্ণমান (${activeExamSubject.full_marks})-এর বেশি হতে পারবে না!`,
          'error'
        );
        return;
      }
      if (num < 0 && !settings?.allow_negative_marks) {
        showToast(`রোল ${r.student.roll_number}-এ ঋণাত্মক নম্বর অনুমোদিত নয়।`, 'error');
        return;
      }

      entriesToSave.push({
        student_id: r.student.id,
        marks_obtained: num,
        is_absent: r.isAbsent,
        expected_version: r.version ?? null,
      });
    }

    if (entriesToSave.length === 0) {
      showToast('সংরক্ষণ করার মতো কোনো নম্বর দেওয়া হয়নি।', 'warning');
      return;
    }

    if (submit) {
      const ok = await confirm({
        title: 'নম্বর চূড়ান্তভাবে জমা (Submit) দিন',
        message: 'আপনি কি নিশ্চিতভাবে এই বিষয়ের নম্বর জমা দিতে চান? Admin অনুমোদন করার পর আর পরিবর্তন করা যাবে না।',
        confirmLabel: 'হ্যাঁ, জমা দিন',
      });
      if (!ok) return;
    }

    setSaving(true);
    setConcurrencyConflict(null);
    try {
      const { error } = await supabase.rpc('upsert_marks_batch', {
        p_exam_id: selectedExamId,
        p_subject_id: selectedSubjectId,
        p_entries: entriesToSave,
        p_submit: submit,
      });

      if (error) {
        if (error.message.includes('CONCURRENCY_CONFLICT')) {
          setConcurrencyConflict(
            'অন্য একজন শিক্ষক বা Admin এই সময়ে একই বিষয়ের নম্বর হালনাগাদ করেছেন। আপনার কাজ নষ্ট না করতে রিফ্রেশ করে পুনরায় চেষ্টা করুন।'
          );
        }
        throw error;
      }

      showToast(submit ? 'নম্বর সফলভাবে জমা (Submit) দেওয়া হয়েছে।' : 'নম্বর খসড়া হিসেবে সংরক্ষিত হয়েছে।');
      await loadMarksGrid();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'নম্বর সংরক্ষণ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminStatusChange = async (nextStatus: 'approved' | 'locked' | 'draft') => {
    if (!isAdmin || !profile || !selectedExamId || !selectedSubjectId) return;

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await Promise.all([
        supabase
          .from('marks')
          .update({
            status: nextStatus,
            approved_by: nextStatus === 'draft' ? null : profile.id,
            approved_at: nextStatus === 'draft' ? null : nowIso,
          })
          .eq('exam_id', selectedExamId)
          .eq('subject_id', selectedSubjectId),
        supabase.from('exam_class_submissions').upsert(
          {
            organization_id: profile.organization_id,
            exam_id: selectedExamId,
            subject_id: selectedSubjectId,
            status: nextStatus,
            approved_by: nextStatus === 'draft' ? null : profile.id,
            approved_at: nextStatus === 'draft' ? null : nowIso,
          },
          { onConflict: 'exam_id,subject_id' }
        ),
      ]);

      await supabase.rpc('log_audit_event', {
        p_action: `MARKS_${nextStatus.toUpperCase()}`,
        p_table_name: 'exam_class_submissions',
        p_record_id: `${selectedExamId}:${selectedSubjectId}`,
      });

      showToast(
        nextStatus === 'approved'
          ? 'নম্বর অনুমোদন করা হয়েছে।'
          : nextStatus === 'locked'
            ? 'নম্বর লক করা হয়েছে।'
            : 'নম্বর পুনরায় সম্পাদনার জন্য উন্মুক্ত করা হয়েছে।'
      );
      loadMarksGrid();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'অবস্থা পরিবর্তন ব্যর্থ।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, idx: number) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      inputRefs.current[idx + 1]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      inputRefs.current[idx - 1]?.focus();
    }
  };

  return (
    <div className="space-y-5">
      {/* Selection Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            ১. শ্রেণি নির্বাচন
          </label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {classes
              .filter((c) => allowedClassIds.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            ২. পরীক্ষা নির্বাচন
          </label>
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {classExams.length === 0 ? (
              <option value="">কোনো পরীক্ষা নেই</option>
            ) : (
              classExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.academic_year})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            ৩. বিষয় নির্বাচন
          </label>
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          >
            {examSubjects.length === 0 ? (
              <option value="">কোনো বিষয় নেই</option>
            ) : (
              examSubjects.map((es) => (
                <option key={es.subject_id} value={es.subject_id}>
                  {es.subjects?.name || 'বিষয়'} (পূর্ণমান: {es.full_marks}, পাস: {es.pass_marks})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {concurrencyConflict && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <span>{concurrencyConflict}</span>
          </div>
          <button
            type="button"
            onClick={loadMarksGrid}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            রিফ্রেশ করুন
          </button>
        </div>
      )}

      {/* Status & Summary Bar */}
      {activeExamSubject && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              পূর্ণমান: <strong className="font-mono-tabular">{activeExamSubject.full_marks}</strong>
            </span>
            <span>·</span>
            <span>
              পাস নম্বর: <strong className="font-mono-tabular">{activeExamSubject.pass_marks}</strong>
            </span>
            <span>·</span>
            <span>
              অবস্থা:{' '}
              <strong>
                {MARK_STATUS_LABELS[(submission?.status as keyof typeof MARK_STATUS_LABELS) || 'draft']}
              </strong>
            </span>
            {missingCount > 0 && (
              <>
                <span>·</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  নম্বর বাকি: {missingCount} জন
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isLockedForTeacher && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => validateAndSave(false)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  খসড়া সংরক্ষণ
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => validateAndSave(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 font-semibold text-white hover:bg-brand-800"
                >
                  <Send className="h-3.5 w-3.5" />
                  জমা দিন (Submit)
                </button>
              </>
            )}

            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleAdminStatusChange('approved')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-800"
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  অনুমোদন
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleAdminStatusChange(submission?.status === 'locked' ? 'draft' : 'locked')
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-50 dark:border-slate-700"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {submission?.status === 'locked' ? 'আনলক করুন' : 'লক করুন'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Keyboard-Friendly Marks Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <th className="px-4 py-3">রোল</th>
                <th className="px-4 py-3">শিক্ষার্থীর নাম</th>
                <th className="px-4 py-3">প্রাপ্ত নম্বর (Enter চেপে পরবর্তী সারিতে যান)</th>
                <th className="px-4 py-3">অনুপস্থিত</th>
                <th className="px-4 py-3">অবস্থা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    এই শ্রেণি ও শিক্ষাবর্ষে কোনো সক্রিয় শিক্ষার্থী বা বিষয় পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const numVal = Number(r.marksInput);
                  const invalid =
                    !r.isAbsent &&
                    r.marksInput.trim() !== '' &&
                    (Number.isNaN(numVal) ||
                      (activeExamSubject && numVal > activeExamSubject.full_marks) ||
                      (!settings?.allow_negative_marks && numVal < 0));

                  const isFail =
                    activeExamSubject &&
                    (r.isAbsent || (r.marksInput.trim() !== '' && !invalid && numVal < activeExamSubject.pass_marks));

                  return (
                    <tr key={r.student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono-tabular font-semibold">
                        {r.student.roll_number}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{r.student.name_bn}</div>
                        <div className="text-xs text-slate-500">{r.student.student_code}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            ref={(el) => {
                              inputRefs.current[idx] = el;
                            }}
                            type="number"
                            step="0.5"
                            disabled={isLockedForTeacher || r.isAbsent}
                            value={r.isAbsent ? '0' : r.marksInput}
                            onKeyDown={(e) => handleKeyDown(e, idx)}
                            onChange={(e) => {
                              const copy = [...rows];
                              copy[idx].marksInput = e.target.value;
                              copy[idx].dirty = true;
                              setRows(copy);
                            }}
                            placeholder="নম্বর দিন"
                            className={`min-h-[40px] w-32 rounded-lg border px-3 font-mono-tabular text-sm focus:outline-none disabled:bg-slate-100 dark:disabled:bg-slate-800 ${
                              invalid
                                ? 'border-rose-500 bg-rose-50 text-rose-900'
                                : 'border-slate-300 bg-white focus:border-brand-700 dark:border-slate-700 dark:bg-slate-950'
                            }`}
                          />
                          {invalid && (
                            <span className="text-xs font-medium text-rose-600">অবৈধ নম্বর!</span>
                          )}
                          {!invalid && isFail && (
                            <span className="text-xs font-medium text-rose-600">ফেল</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="checkbox"
                          disabled={isLockedForTeacher}
                          checked={r.isAbsent}
                          onChange={(e) => {
                            const copy = [...rows];
                            copy[idx].isAbsent = e.target.checked;
                            copy[idx].dirty = true;
                            setRows(copy);
                          }}
                          className="h-4 w-4 accent-rose-600"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {MARK_STATUS_LABELS[r.status as keyof typeof MARK_STATUS_LABELS] || r.status}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
