import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { EXAM_STATUS_LABELS, EXAM_TYPE_LABELS, formatDateBD, formatDateTimeBD } from '../utils/formatters';
import type { NavTab } from '../components/Layout';
import type { AuditLog, Exam, SchoolClass } from '../types/database';

interface DashboardProps {
  onNavigate: (tab: NavTab) => void;
}

interface ClassCountRow {
  classId: string;
  className: string;
  activeCount: number;
  inactiveCount: number;
}

export const DashboardView: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [totalStudents, setTotalStudents] = useState(0);
  const [activeStudents, setActiveStudents] = useState(0);
  const [totalTeachers, setTotalTeachers] = useState(0);
  const [classCounts, setClassCounts] = useState<ClassCountRow[]>([]);
  const [ongoingExams, setOngoingExams] = useState<Exam[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [publishedResultsCount, setPublishedResultsCount] = useState(0);
  const [incompleteMarksCount, setIncompleteMarksCount] = useState(0);
  const [recentLogs, setRecentLogs] = useState<AuditLog[]>([]);
  const [classesMap, setClassesMap] = useState<Record<string, string>>({});
  const [teacherProgress, setTeacherProgress] = useState<
    Array<{ examName: string; className: string; totalSubjects: number; submittedSubjects: number }>
  >([]);

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    setError(null);

    try {
      const orgId = profile.organization_id;

      const [
        classesRes,
        studentsRes,
        teachersRes,
        examsRes,
        examSubjectsRes,
        marksRes,
        submissionsRes,
      ] = await Promise.all([
        supabase
          .from('school_classes')
          .select('*')
          .eq('organization_id', orgId)
          .order('display_order'),
        supabase
          .from('students')
          .select('id, class_id, is_active, academic_year, deleted_at')
          .eq('organization_id', orgId)
          .is('deleted_at', null),
        supabase
          .from('profiles')
          .select('id, is_active')
          .eq('organization_id', orgId)
          .eq('role', 'teacher'),
        supabase
          .from('exams')
          .select('*')
          .eq('organization_id', orgId)
          .neq('status', 'inactive')
          .order('exam_date', { ascending: false }),
        supabase
          .from('exam_subjects')
          .select('exam_id, subject_id')
          .eq('organization_id', orgId),
        supabase
          .from('marks')
          .select('exam_id, student_id, subject_id, status')
          .eq('organization_id', orgId),
        supabase
          .from('exam_class_submissions')
          .select('exam_id, subject_id, status')
          .eq('organization_id', orgId),
      ]);

      if (classesRes.error) throw classesRes.error;
      if (studentsRes.error) throw studentsRes.error;
      if (examsRes.error) throw examsRes.error;

      const classes = (classesRes.data as SchoolClass[]) || [];
      const cMap: Record<string, string> = {};
      classes.forEach((c) => {
        cMap[c.id] = c.name;
      });
      setClassesMap(cMap);

      const students = studentsRes.data || [];
      const assignedIds = assignedClasses.map((ac) => ac.class_id);

      const relevantStudents = isAdmin
        ? students
        : students.filter((s) => assignedIds.includes(s.class_id));

      setTotalStudents(relevantStudents.length);
      setActiveStudents(relevantStudents.filter((s) => s.is_active).length);

      const teachers = teachersRes.data || [];
      setTotalTeachers(teachers.filter((t) => t.is_active).length);

      const countRows: ClassCountRow[] = classes
        .filter((c) => c.is_active && (isAdmin || assignedIds.includes(c.id)))
        .map((c) => {
          const list = students.filter((s) => s.class_id === c.id);
          return {
            classId: c.id,
            className: c.name,
            activeCount: list.filter((s) => s.is_active).length,
            inactiveCount: list.filter((s) => !s.is_active).length,
          };
        });
      setClassCounts(countRows);

      const allExams = (examsRes.data as Exam[]) || [];
      const scopedExams = isAdmin
        ? allExams
        : allExams.filter((ex) => assignedIds.includes(ex.class_id));

      const ongoing = scopedExams.filter((e) => e.status === 'ongoing');
      setOngoingExams(ongoing);
      setPublishedResultsCount(scopedExams.filter((e) => e.result_status === 'published').length);

      const submissions = submissionsRes.data || [];
      setPendingApprovals(submissions.filter((s) => s.status === 'submitted').length);

      // Compute real incomplete marks count across ongoing exams
      const examSubjs = examSubjectsRes.data || [];
      const marks = marksRes.data || [];
      let missingMarks = 0;

      ongoing.forEach((ex) => {
        const exSubIds = examSubjs.filter((es) => es.exam_id === ex.id).map((es) => es.subject_id);
        const exStudents = students.filter(
          (s) => s.class_id === ex.class_id && s.academic_year === ex.academic_year && s.is_active
        );
        const expectedTotal = exSubIds.length * exStudents.length;
        const actualEntered = marks.filter((m) => m.exam_id === ex.id).length;
        if (expectedTotal > actualEntered) {
          missingMarks += expectedTotal - actualEntered;
        }
      });
      setIncompleteMarksCount(missingMarks);

      if (!isAdmin) {
        const prog = ongoing.map((ex) => {
          const subCount = examSubjs.filter((es) => es.exam_id === ex.id).length;
          const subSubmitted = submissions.filter(
            (s) => s.exam_id === ex.id && ['submitted', 'approved', 'locked'].includes(s.status)
          ).length;
          return {
            examName: ex.name,
            className: cMap[ex.class_id] || '—',
            totalSubjects: subCount,
            submittedSubjects: subSubmitted,
          };
        });
        setTeacherProgress(prog);
      }

      if (isAdmin) {
        const { data: logsData } = await supabase
          .from('audit_logs')
          .select('*')
          .eq('organization_id', orgId)
          .order('created_at', { ascending: false })
          .limit(8);
        setRecentLogs((logsData as AuditLog[]) || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ড্যাশবোর্ড তথ্য লোড করতে সমস্যা হয়েছে।');
    } finally {
      setLoading(false);
    }
  }, [profile, assignedClasses, isAdmin]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h3 className="font-semibold">তথ্য লোড করা যায়নি</h3>
            <p className="mt-1 text-sm">{error}</p>
            <button
              type="button"
              onClick={loadDashboard}
              className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            স্বাগতম, {profile?.full_name}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {settings?.institution_name || 'আন নাহদা গ্লোবাল মডেল মাদ্রাসা'} · শিক্ষাবর্ষ{' '}
            {settings?.current_academic_year || '2026'}
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          রিফ্রেশ করুন
        </button>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isAdmin ? 'মোট শিক্ষার্থী' : 'নির্ধারিত শ্রেণির শিক্ষার্থী'}
          </p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
            {loading ? '—' : totalStudents}
          </p>
          <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
            সক্রিয়: <span className="font-mono-tabular font-semibold">{activeStudents}</span> জন
          </p>
        </div>

        {isAdmin ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">সক্রিয় শিক্ষক</p>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
              {loading ? '—' : totalTeachers}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('teachers')}
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline dark:text-gold-400"
            >
              শিক্ষক তালিকা দেখুন <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">নির্ধারিত শ্রেণি</p>
            <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
              {loading ? '—' : assignedClasses.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {classCounts.map((c) => c.className).join(', ') || 'কোনো শ্রেণি নির্ধারিত নয়'}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">চলমান পরীক্ষা ও অসম্পূর্ণ নম্বর</p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
            {loading ? '—' : ongoingExams.length}
          </p>
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            অসম্পূর্ণ নম্বর এন্ট্রি:{' '}
            <span className="font-mono-tabular font-semibold">{incompleteMarksCount}</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {isAdmin ? 'অনুমোদনের অপেক্ষায় / প্রকাশিত' : 'প্রকাশিত ফলাফল'}
          </p>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900 dark:text-slate-100">
            {loading ? '—' : isAdmin ? pendingApprovals : publishedResultsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            প্রকাশিত পরীক্ষা: <span className="font-mono-tabular font-semibold">{publishedResultsCount}</span>
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Class-wise Student Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              শ্রেণিভিত্তিক শিক্ষার্থী সংখ্যা
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-brand-700 hover:underline dark:text-gold-400"
            >
              সব শিক্ষার্থী
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="px-5 py-3">শ্রেণি</th>
                  <th className="px-5 py-3 text-right">সক্রিয়</th>
                  <th className="px-5 py-3 text-right">নিষ্ক্রিয়</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {classCounts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-5 py-8 text-center text-sm text-slate-500">
                      কোনো শ্রেণি বা শিক্ষার্থী পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  classCounts.map((row) => (
                    <tr key={row.classId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {row.className}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.activeCount}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono-tabular text-slate-500">
                        {row.inactiveCount}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ongoing Exams or Teacher Progress / Audit Activity */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                চলমান পরীক্ষাসমূহ
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('marks')}
                className="text-xs font-medium text-brand-700 hover:underline dark:text-gold-400"
              >
                নম্বর প্রদান করুন
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {ongoingExams.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  বর্তমানে কোনো চলমান পরীক্ষা নেই।
                </p>
              ) : (
                ongoingExams.slice(0, 5).map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {ex.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {classesMap[ex.class_id] || '—'} · {EXAM_TYPE_LABELS[ex.exam_type]} ·{' '}
                        {formatDateBD(ex.exam_date)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {EXAM_STATUS_LABELS[ex.status]}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {!isAdmin && teacherProgress.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  নম্বর জমাদানের অগ্রগতি
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {teacherProgress.map((p, idx) => (
                  <div key={idx} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div>
                      <p className="font-medium">{p.examName}</p>
                      <p className="text-xs text-slate-500">{p.className}</p>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {p.submittedSubjects} / {p.totalSubjects} বিষয় জমা
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  সাম্প্রতিক কার্যক্রম
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('audit')}
                  className="text-xs font-medium text-brand-700 hover:underline dark:text-gold-400"
                >
                  সব লগ দেখুন
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentLogs.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-slate-500">
                    এখনো কোনো কার্যক্রম লগ হয়নি।
                  </p>
                ) : (
                  recentLogs.map((log) => (
                    <div key={log.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {log.action} · {log.table_name}
                        </p>
                        <p className="text-slate-500">ভূমিকা: {log.user_role}</p>
                      </div>
                      <span className="shrink-0 font-mono-tabular text-slate-500">
                        {formatDateTimeBD(log.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
