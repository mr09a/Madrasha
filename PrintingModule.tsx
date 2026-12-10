import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Download } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_LOGO_PATH, supabase } from '../lib/supabase';
import type {
  Exam,
  ExamResult,
  ExamSubject,
  Mark,
  SchoolClass,
  Student,
  Subject,
} from '../types/database';
import {
  downloadCsvWithBom,
  EXAM_TYPE_LABELS,
  formatDateBD,
} from '../utils/formatters';

type PrintReportMode = 'marksheet' | 'tabulation' | 'merit' | 'subject_report';
type PaperOrientation = 'portrait' | 'landscape';

interface ResultWithStudent extends ExamResult {
  students?: Student;
}

export const PrintingModule: React.FC = () => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();

  const [exams, setExams] = useState<Exam[]>([]);
  const [classesMap, setClassesMap] = useState<Record<string, string>>({});
  const [selectedExamId, setSelectedExamId] = useState('');
  const [reportMode, setReportMode] = useState<PrintReportMode>('marksheet');
  const [orientation, setOrientation] = useState<PaperOrientation>('portrait');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  const [results, setResults] = useState<ResultWithStudent[]>([]);
  const [examSubjects, setExamSubjects] = useState<Array<ExamSubject & { subjects?: Subject }>>([]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!profile) return;
    Promise.all([
      supabase.from('school_classes').select('*').eq('organization_id', profile.organization_id),
      supabase
        .from('exams')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .neq('status', 'inactive')
        .order('exam_date', { ascending: false }),
    ]).then(([clsRes, exRes]) => {
      const cMap: Record<string, string> = {};
      ((clsRes.data as SchoolClass[]) || []).forEach((c) => {
        cMap[c.id] = c.name;
      });
      setClassesMap(cMap);

      const allEx = (exRes.data as Exam[]) || [];
      const assignedIds = assignedClasses.map((a) => a.class_id);
      const scoped = isAdmin ? allEx : allEx.filter((e) => assignedIds.includes(e.class_id));
      setExams(scoped);
      if (scoped.length > 0) setSelectedExamId(scoped[0].id);
    });
  }, [profile, isAdmin, assignedClasses]);

  const loadPrintData = useCallback(async () => {
    if (!selectedExamId) return;
    setLoading(true);
    try {
      const [resData, esData, mData] = await Promise.all([
        supabase
          .from('exam_results')
          .select('*, students(*)')
          .eq('exam_id', selectedExamId)
          .order('merit_position', { ascending: true, nullsFirst: false }),
        supabase
          .from('exam_subjects')
          .select('*, subjects(*)')
          .eq('exam_id', selectedExamId),
        supabase.from('marks').select('*').eq('exam_id', selectedExamId),
      ]);

      const rList = ((resData.data as ResultWithStudent[]) || []).sort(
        (a, b) => (a.students?.roll_number ?? 9999) - (b.students?.roll_number ?? 9999)
      );
      setResults(rList);

      const esList = (esData.data as Array<ExamSubject & { subjects?: Subject }>) || [];
      setExamSubjects(esList);
      if (esList.length > 0 && !selectedSubjectId) {
        setSelectedSubjectId(esList[0].subject_id);
      }

      setMarks((mData.data as Mark[]) || []);
    } finally {
      setLoading(false);
    }
  }, [selectedExamId, selectedSubjectId]);

  useEffect(() => {
    loadPrintData();
  }, [loadPrintData]);

  const selectedExam = exams.find((e) => e.id === selectedExamId);
  const logoSrc = DEFAULT_LOGO_PATH;
  const institutionName = settings?.institution_name || 'আন নাহদা গ্লোবাল মডেল মাদ্রাসা';

  const marksLookup = useMemo(() => {
    const map: Record<string, Mark> = {};
    marks.forEach((m) => {
      map[`${m.student_id}:${m.subject_id}`] = m;
    });
    return map;
  }, [marks]);

  const meritSortedResults = useMemo(
    () =>
      [...results]
        .filter((r) => r.is_passed && r.merit_position !== null)
        .sort((a, b) => (a.merit_position ?? 9999) - (b.merit_position ?? 9999)),
    [results]
  );

  const visibleMarksheetStudents = useMemo(() => {
    if (selectedStudentId === 'all') return results;
    return results.filter((r) => r.student_id === selectedStudentId);
  }, [results, selectedStudentId]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportTabulationCsv = () => {
    if (!selectedExam) return;
    const headers = [
      'রোল',
      'শিক্ষার্থীর নাম',
      'পিতার নাম',
      ...examSubjects.map((es) => `${es.subjects?.name || 'বিষয়'} (${es.full_marks})`),
      'মোট প্রাপ্ত',
      'পূর্ণমান',
      'শতকরা (%)',
      'গ্রেড',
      'ফলাফল',
      'মেধাক্রম',
    ];
    const rows = results.map((r) => [
      r.students?.roll_number ?? '',
      r.students?.name_bn ?? '',
      r.students?.father_name ?? '',
      ...examSubjects.map((es) => {
        const m = marksLookup[`${r.student_id}:${es.subject_id}`];
        return m ? (m.is_absent ? 'অনুপস্থিত' : m.marks_obtained) : '—';
      }),
      r.total_obtained,
      r.total_full_marks,
      r.percentage,
      r.grade_letter,
      r.is_passed ? 'উত্তীর্ণ' : 'অকৃতকার্য',
      r.merit_position ?? '',
    ]);
    downloadCsvWithBom(`result_${selectedExam.name}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Dynamic Print Page Orientation Style */}
      <style>{`@media print { @page { size: A4 ${orientation}; margin: 10mm; } }`}</style>

      {/* Print Controls Toolbar (Hidden on Print) */}
      <div className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium">পরীক্ষা</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({classesMap[ex.class_id]})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">রিপোর্টের ধরন</label>
            <select
              value={reportMode}
              onChange={(e) => {
                const mode = e.target.value as PrintReportMode;
                setReportMode(mode);
                if (mode === 'tabulation') setOrientation('landscape');
                else setOrientation('portrait');
              }}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="marksheet">একক মার্কশিট (Individual Marksheet)</option>
              <option value="tabulation">শ্রেণিভিত্তিক ফলাফল শীট (Tabulation)</option>
              <option value="merit">মেধাতালিকা (Merit List)</option>
              <option value="subject_report">বিষয়ভিত্তিক ফলাফল রিপোর্ট</option>
            </select>
          </div>

          {reportMode === 'marksheet' && (
            <div>
              <label className="mb-1 block text-xs font-medium">শিক্ষার্থী নির্বাচন</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">সকল শিক্ষার্থী ({results.length} জন)</option>
                {results.map((r) => (
                  <option key={r.student_id} value={r.student_id}>
                    রোল {r.students?.roll_number} — {r.students?.name_bn}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reportMode === 'subject_report' && (
            <div>
              <label className="mb-1 block text-xs font-medium">বিষয় নির্বাচন</label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {examSubjects.map((es) => (
                  <option key={es.subject_id} value={es.subject_id}>
                    {es.subjects?.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium">কাগজের মাপ (A4)</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as PaperOrientation)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="portrait">A4 লম্বালম্বি (Portrait)</option>
              <option value="landscape">A4 আড়াআড়ি (Landscape)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-xs text-slate-500">
            PDF সংরক্ষণের জন্য "প্রিন্ট / PDF" চাপুন এবং গন্তব্য হিসেবে Save as PDF নির্বাচন করুন।
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportTabulationCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
            >
              <Download className="h-4 w-4" />
              CSV ডাউনলোড
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={results.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              <Printer className="h-4 w-4" />
              প্রিন্ট / PDF এক্সপোর্ট
            </button>
          </div>
        </div>
      </div>

      {/* Print Preview Content */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          রিপোর্ট লোড হচ্ছে...
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          প্রিন্ট করার জন্য আগে "ফলাফল ও গ্রেডিং" ট্যাব থেকে এই পরীক্ষার ফলাফল প্রস্তুত করুন।
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Individual Marksheets */}
          {reportMode === 'marksheet' &&
            visibleMarksheetStudents.map((res, idx) => (
              <div
                key={res.id}
                className={`print-avoid-break rounded-xl border-2 border-slate-800 bg-white p-6 text-slate-900 sm:p-8 ${
                  idx < visibleMarksheetStudents.length - 1 ? 'print-page-break' : ''
                }`}
              >
                {/* Institutional Header */}
                <div className="flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
                  <img src={logoSrc} alt="লোগো" className="h-16 w-16 object-contain" />
                  <div className="flex-1 text-center">
                    <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                      {institutionName}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {settings?.address || 'ঢাকা, বাংলাদেশ'} · ফোন: {settings?.phone || ''}
                    </p>
                    <p className="mt-1 inline-block border border-slate-800 px-3 py-0.5 text-sm font-bold">
                      একাডেমিক ট্রান্সক্রিপ্ট / নম্বরপত্র
                    </p>
                  </div>
                  <div className="w-16 text-right font-mono-tabular text-xs text-slate-500">
                    তারিখ: {formatDateBD(new Date())}
                  </div>
                </div>

                {/* Exam & Student Details */}
                <div className="my-4 grid grid-cols-2 gap-x-6 gap-y-2 border-b border-slate-300 pb-4 text-sm sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">পরীক্ষা:</span>{' '}
                    <strong>{selectedExam?.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">শিক্ষাবর্ষ:</span>{' '}
                    <strong className="font-mono-tabular">{res.academic_year}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">শ্রেণি:</span>{' '}
                    <strong>{classesMap[res.class_id]}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">শিক্ষার্থীর নাম:</span>{' '}
                    <strong>{res.students?.name_bn}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">পিতার নাম:</span>{' '}
                    <strong>{res.students?.father_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">মাতার নাম:</span>{' '}
                    <strong>{res.students?.mother_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">রোল নম্বর:</span>{' '}
                    <strong className="font-mono-tabular">{res.students?.roll_number}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">আইডি:</span>{' '}
                    <strong className="font-mono-tabular">{res.students?.student_code}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">মেধাক্রম:</span>{' '}
                    <strong className="font-mono-tabular">
                      {res.merit_position ? `${res.merit_position} তম` : '—'}
                    </strong>
                  </div>
                </div>

                {/* Subject Marks Table */}
                <table className="w-full border-collapse border border-slate-800 text-sm">
                  <thead>
                    <tr className="bg-slate-100 text-xs">
                      <th className="border border-slate-800 px-3 py-2 text-left">ক্রমিক</th>
                      <th className="border border-slate-800 px-3 py-2 text-left">বিষয়ের নাম</th>
                      <th className="border border-slate-800 px-3 py-2 text-right">পূর্ণমান</th>
                      <th className="border border-slate-800 px-3 py-2 text-right">পাস নম্বর</th>
                      <th className="border border-slate-800 px-3 py-2 text-right">প্রাপ্ত নম্বর</th>
                      <th className="border border-slate-800 px-3 py-2 text-center">মন্তব্য</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examSubjects.map((es, sIdx) => {
                      const m = marksLookup[`${res.student_id}:${es.subject_id}`];
                      const passedSubj = m && !m.is_absent && m.marks_obtained >= es.pass_marks;
                      return (
                        <tr key={es.id}>
                          <td className="border border-slate-800 px-3 py-1.5 font-mono-tabular">
                            {sIdx + 1}
                          </td>
                          <td className="border border-slate-800 px-3 py-1.5 font-medium">
                            {es.subjects?.name}
                          </td>
                          <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular">
                            {es.full_marks}
                          </td>
                          <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular">
                            {es.pass_marks}
                          </td>
                          <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular font-semibold">
                            {!m ? '—' : m.is_absent ? 'অনুপস্থিত' : m.marks_obtained}
                          </td>
                          <td className="border border-slate-800 px-3 py-1.5 text-center text-xs">
                            {!m ? 'অসম্পূর্ণ' : passedSubj ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={2} className="border border-slate-800 px-3 py-2">
                        সর্বমোট নম্বর
                      </td>
                      <td className="border border-slate-800 px-3 py-2 text-right font-mono-tabular">
                        {res.total_full_marks}
                      </td>
                      <td className="border border-slate-800 px-3 py-2 text-right">—</td>
                      <td className="border border-slate-800 px-3 py-2 text-right font-mono-tabular">
                        {res.total_obtained}
                      </td>
                      <td className="border border-slate-800 px-3 py-2 text-center">
                        {res.percentage}%
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Summary Box */}
                <div className="mt-4 grid grid-cols-2 gap-3 border border-slate-800 p-3 text-sm sm:grid-cols-4">
                  <div>
                    গ্রেড: <strong>{res.grade_letter}</strong>
                  </div>
                  {settings?.gpa_enabled && (
                    <div>
                      GPA: <strong className="font-mono-tabular">{res.grade_point ?? '0.00'}</strong>
                    </div>
                  )}
                  <div>
                    ফলাফল:{' '}
                    <strong className={res.is_passed ? 'text-emerald-800' : 'text-rose-700'}>
                      {res.is_passed ? 'উত্তীর্ণ (Pass)' : 'অকৃতকার্য (Fail)'}
                    </strong>
                  </div>
                  <div>
                    স্থান:{' '}
                    <strong className="font-mono-tabular">
                      {res.merit_position ? `${res.merit_position}` : '—'}
                    </strong>
                  </div>
                </div>

                {/* Signature Area */}
                <div className="mt-14 flex items-end justify-between px-4 text-xs font-semibold">
                  <div className="border-t border-slate-800 pt-1.5 text-center">
                    শ্রেণি শিক্ষকের স্বাক্ষর
                  </div>
                  <div className="border-t border-slate-800 pt-1.5 text-center">
                    অভিভাবকের স্বাক্ষর
                  </div>
                  <div className="border-t border-slate-800 pt-1.5 text-center">
                    {settings?.principal_name || 'অধ্যক্ষ / প্রধান শিক্ষকের স্বাক্ষর'}
                  </div>
                </div>
              </div>
            ))}

          {/* 2. Class-wise Result Tabulation Sheet */}
          {reportMode === 'tabulation' && (
            <div className="rounded-xl border border-slate-800 bg-white p-6 text-slate-900">
              <div className="mb-4 flex items-center justify-between border-b-2 border-slate-800 pb-3">
                <div className="flex items-center gap-3">
                  <img src={logoSrc} alt="লোগো" className="h-12 w-12 object-contain" />
                  <div>
                    <h2 className="text-lg font-bold">{institutionName}</h2>
                    <p className="text-xs text-slate-600">{settings?.address}</p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold">শ্রেণিভিত্তিক ফলাফল শীট</p>
                  <p>
                    {selectedExam?.name} · {selectedExam && classesMap[selectedExam.class_id]} (
                    {selectedExam?.academic_year})
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-800 text-xs">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-800 px-2 py-2">রোল</th>
                      <th className="border border-slate-800 px-2 py-2 text-left">নাম</th>
                      {examSubjects.map((es) => (
                        <th key={es.id} className="border border-slate-800 px-2 py-2 text-right">
                          {es.subjects?.name} ({es.full_marks})
                        </th>
                      ))}
                      <th className="border border-slate-800 px-2 py-2 text-right">মোট</th>
                      <th className="border border-slate-800 px-2 py-2 text-right">%</th>
                      <th className="border border-slate-800 px-2 py-2">গ্রেড</th>
                      <th className="border border-slate-800 px-2 py-2">ফলাফল</th>
                      <th className="border border-slate-800 px-2 py-2">মেধা</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => (
                      <tr key={r.id}>
                        <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-tabular">
                          {r.students?.roll_number}
                        </td>
                        <td className="border border-slate-800 px-2 py-1.5 font-medium">
                          {r.students?.name_bn}
                        </td>
                        {examSubjects.map((es) => {
                          const m = marksLookup[`${r.student_id}:${es.subject_id}`];
                          return (
                            <td
                              key={es.id}
                              className="border border-slate-800 px-2 py-1.5 text-right font-mono-tabular"
                            >
                              {!m ? '—' : m.is_absent ? 'Ab' : m.marks_obtained}
                            </td>
                          );
                        })}
                        <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-tabular font-bold">
                          {r.total_obtained}
                        </td>
                        <td className="border border-slate-800 px-2 py-1.5 text-right font-mono-tabular">
                          {r.percentage}%
                        </td>
                        <td className="border border-slate-800 px-2 py-1.5 text-center font-bold">
                          {r.grade_letter}
                        </td>
                        <td className="border border-slate-800 px-2 py-1.5 text-center">
                          {r.is_passed ? 'পাস' : 'ফেল'}
                        </td>
                        <td className="border border-slate-800 px-2 py-1.5 text-center font-mono-tabular">
                          {r.merit_position ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-12 flex justify-between px-4 text-xs font-semibold">
                <div className="border-t border-slate-800 pt-1">শ্রেণি শিক্ষক</div>
                <div className="border-t border-slate-800 pt-1">পরীক্ষা নিয়ন্ত্রক</div>
                <div className="border-t border-slate-800 pt-1">
                  {settings?.principal_name || 'অধ্যক্ষ'}
                </div>
              </div>
            </div>
          )}

          {/* 3. Merit List */}
          {reportMode === 'merit' && (
            <div className="rounded-xl border border-slate-800 bg-white p-6 text-slate-900">
              <div className="mb-4 text-center border-b-2 border-slate-800 pb-3">
                <h2 className="text-xl font-bold">{institutionName}</h2>
                <p className="text-sm font-semibold">
                  মেধাতালিকা — {selectedExam?.name} ({selectedExam && classesMap[selectedExam.class_id]})
                </p>
                <p className="text-xs text-slate-600">
                  {selectedExam && EXAM_TYPE_LABELS[selectedExam.exam_type]} · শিক্ষাবর্ষ{' '}
                  {selectedExam?.academic_year}
                </p>
              </div>
              <table className="w-full border-collapse border border-slate-800 text-sm">
                <thead>
                  <tr className="bg-slate-100 text-xs">
                    <th className="border border-slate-800 px-3 py-2">মেধাক্রম</th>
                    <th className="border border-slate-800 px-3 py-2">রোল</th>
                    <th className="border border-slate-800 px-3 py-2 text-left">শিক্ষার্থীর নাম</th>
                    <th className="border border-slate-800 px-3 py-2 text-left">পিতার নাম</th>
                    <th className="border border-slate-800 px-3 py-2 text-right">মোট নম্বর</th>
                    <th className="border border-slate-800 px-3 py-2 text-right">শতকরা</th>
                    <th className="border border-slate-800 px-3 py-2">গ্রেড</th>
                  </tr>
                </thead>
                <tbody>
                  {meritSortedResults.map((r) => (
                    <tr key={r.id}>
                      <td className="border border-slate-800 px-3 py-1.5 text-center font-mono-tabular font-bold">
                        {r.merit_position}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5 text-center font-mono-tabular">
                        {r.students?.roll_number}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5 font-medium">
                        {r.students?.name_bn}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5">
                        {r.students?.father_name}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular">
                        {r.total_obtained} / {r.total_full_marks}
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular">
                        {r.percentage}%
                      </td>
                      <td className="border border-slate-800 px-3 py-1.5 text-center font-bold">
                        {r.grade_letter}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. Subject-wise Result Report */}
          {reportMode === 'subject_report' && (
            <div className="rounded-xl border border-slate-800 bg-white p-6 text-slate-900">
              {(() => {
                const subj = examSubjects.find((es) => es.subject_id === selectedSubjectId);
                return (
                  <>
                    <div className="mb-4 text-center border-b-2 border-slate-800 pb-3">
                      <h2 className="text-xl font-bold">{institutionName}</h2>
                      <p className="text-sm font-semibold">
                        বিষয়ভিত্তিক ফলাফল: {subj?.subjects?.name} — {selectedExam?.name}
                      </p>
                      <p className="text-xs text-slate-600">
                        পূর্ণমান: {subj?.full_marks} · পাস নম্বর: {subj?.pass_marks}
                      </p>
                    </div>
                    <table className="w-full border-collapse border border-slate-800 text-sm">
                      <thead>
                        <tr className="bg-slate-100 text-xs">
                          <th className="border border-slate-800 px-3 py-2">রোল</th>
                          <th className="border border-slate-800 px-3 py-2 text-left">শিক্ষার্থীর নাম</th>
                          <th className="border border-slate-800 px-3 py-2 text-right">প্রাপ্ত নম্বর</th>
                          <th className="border border-slate-800 px-3 py-2 text-center">ফলাফল</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((r) => {
                          const m = marksLookup[`${r.student_id}:${selectedSubjectId}`];
                          const passed =
                            m && subj && !m.is_absent && m.marks_obtained >= subj.pass_marks;
                          return (
                            <tr key={r.id}>
                              <td className="border border-slate-800 px-3 py-1.5 text-center font-mono-tabular">
                                {r.students?.roll_number}
                              </td>
                              <td className="border border-slate-800 px-3 py-1.5">
                                {r.students?.name_bn}
                              </td>
                              <td className="border border-slate-800 px-3 py-1.5 text-right font-mono-tabular font-semibold">
                                {!m ? '—' : m.is_absent ? 'অনুপস্থিত' : m.marks_obtained}
                              </td>
                              <td className="border border-slate-800 px-3 py-1.5 text-center">
                                {!m ? 'অসম্পূর্ণ' : passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
