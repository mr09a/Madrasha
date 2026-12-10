import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Upload,
  Eye,
  Edit3,
  Power,
  Trash2,
  X,
  UserPlus,
  Loader2,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { ExamResult, Gender, SchoolClass, Student } from '../types/database';
import {
  downloadCsvWithBom,
  EXAM_TYPE_LABELS,
  formatDateBD,
  parseCsvText,
  sanitizeImageUrl,
} from '../utils/formatters';

interface ExamHistoryRow extends ExamResult {
  exams?: { name: string; exam_type: string; exam_date: string } | null;
}

export const StudentsModule: React.FC = () => {
  const { profile, settings, assignedClasses, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('active');
  const [filterYear, setFilterYear] = useState<string>('');

  // Modal States
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [studentExamHistory, setStudentExamHistory] = useState<ExamHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Single Student Form State
  const [formState, setFormState] = useState({
    student_code: '',
    name_bn: '',
    name_en: '',
    father_name: '',
    mother_name: '',
    date_of_birth: '',
    gender: 'male' as Gender,
    class_id: '',
    roll_number: 1,
    academic_year: settings?.current_academic_year || '2026',
    mobile: '',
    address: '',
    admission_date: new Date().toISOString().slice(0, 10),
    previous_institution: '',
    guardian_name: '',
    guardian_phone: '',
    guardian_relation: 'পিতা',
    photo_url: '',
  });

  // Bulk Manual Entry State
  const [bulkClassId, setBulkClassId] = useState('');
  const [bulkYear, setBulkYear] = useState(settings?.current_academic_year || '2026');
  const [bulkRows, setBulkRows] = useState<
    Array<{
      roll_number: string;
      name_bn: string;
      father_name: string;
      mother_name: string;
      mobile: string;
      gender: Gender;
    }>
  >([
    { roll_number: '1', name_bn: '', father_name: '', mother_name: '', mobile: '', gender: 'male' },
    { roll_number: '2', name_bn: '', father_name: '', mother_name: '', mobile: '', gender: 'male' },
    { roll_number: '3', name_bn: '', father_name: '', mother_name: '', mobile: '', gender: 'male' },
  ]);

  const manageableClassIds = useMemo(
    () =>
      isAdmin
        ? classes.map((c) => c.id)
        : assignedClasses.filter((ac) => ac.can_manage_students).map((ac) => ac.class_id),
    [isAdmin, classes, assignedClasses]
  );

  const classesMap = useMemo(() => {
    const m: Record<string, string> = {};
    classes.forEach((c) => {
      m[c.id] = c.name;
    });
    return m;
  }, [classes]);

  const fetchData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [{ data: clsData, error: clsErr }, { data: stuData, error: stuErr }] =
        await Promise.all([
          supabase
            .from('school_classes')
            .select('*')
            .eq('organization_id', profile.organization_id)
            .order('display_order'),
          supabase
            .from('students')
            .select('*')
            .eq('organization_id', profile.organization_id)
            .is('deleted_at', null)
            .order('roll_number', { ascending: true }),
        ]);

      if (clsErr) throw clsErr;
      if (stuErr) throw stuErr;

      const activeClasses = (clsData as SchoolClass[]) || [];
      setClasses(activeClasses);
      setStudents((stuData as Student[]) || []);

      if (activeClasses.length > 0 && !bulkClassId) {
        const firstAllowed = isAdmin
          ? activeClasses[0].id
          : assignedClasses[0]?.class_id || activeClasses[0].id;
        setBulkClassId(firstAllowed);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'শিক্ষার্থী তালিকা লোড করতে ব্যর্থ।',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [profile, isAdmin, assignedClasses, bulkClassId, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (filterClassId !== 'all' && s.class_id !== filterClassId) return false;
      if (filterStatus === 'active' && !s.is_active) return false;
      if (filterStatus === 'inactive' && s.is_active) return false;
      if (filterYear.trim() && s.academic_year !== filterYear.trim()) return false;
      if (!q) return true;
      return (
        s.name_bn.toLowerCase().includes(q) ||
        (s.name_en && s.name_en.toLowerCase().includes(q)) ||
        s.student_code.toLowerCase().includes(q) ||
        String(s.roll_number).includes(q) ||
        s.father_name.toLowerCase().includes(q) ||
        s.mobile.includes(q)
      );
    });
  }, [students, filterClassId, filterStatus, filterYear, searchTerm]);

  const openAddModal = () => {
    const defaultClassId =
      filterClassId !== 'all' && manageableClassIds.includes(filterClassId)
        ? filterClassId
        : manageableClassIds[0] || '';

    const maxRoll = students
      .filter(
        (s) =>
          s.class_id === defaultClassId &&
          s.academic_year === (settings?.current_academic_year || '2026') &&
          s.is_active
      )
      .reduce((max, s) => Math.max(max, s.roll_number), 0);

    setEditingStudent(null);
    setFormState({
      student_code: '',
      name_bn: '',
      name_en: '',
      father_name: '',
      mother_name: '',
      date_of_birth: '',
      gender: 'male',
      class_id: defaultClassId,
      roll_number: maxRoll + 1,
      academic_year: settings?.current_academic_year || '2026',
      mobile: '',
      address: '',
      admission_date: new Date().toISOString().slice(0, 10),
      previous_institution: '',
      guardian_name: '',
      guardian_phone: '',
      guardian_relation: 'পিতা',
      photo_url: '',
    });
    setFormOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setFormState({
      student_code: student.student_code,
      name_bn: student.name_bn,
      name_en: student.name_en || '',
      father_name: student.father_name,
      mother_name: student.mother_name,
      date_of_birth: student.date_of_birth || '',
      gender: student.gender,
      class_id: student.class_id,
      roll_number: student.roll_number,
      academic_year: student.academic_year,
      mobile: student.mobile,
      address: student.address || '',
      admission_date: student.admission_date,
      previous_institution: student.previous_institution || '',
      guardian_name: student.guardian_name || '',
      guardian_phone: student.guardian_phone || '',
      guardian_relation: student.guardian_relation || 'পিতা',
      photo_url: student.photo_url || '',
    });
    setFormOpen(true);
  };

  const openProfile = async (student: Student) => {
    setProfileStudent(student);
    setHistoryLoading(true);
    try {
      const { data, error } = await supabase
        .from('exam_results')
        .select('*, exams(name, exam_type, exam_date)')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setStudentExamHistory((data as ExamHistoryRow[]) || []);
    } catch {
      setStudentExamHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    if (!formState.name_bn.trim() || !formState.father_name.trim() || !formState.mother_name.trim()) {
      showToast('শিক্ষার্থীর নাম, পিতার নাম ও মাতার নাম আবশ্যক।', 'error');
      return;
    }

    if (!formState.class_id) {
      showToast('শ্রেণি নির্বাচন করুন।', 'error');
      return;
    }

    // Duplicate Detection
    const duplicateRoll = students.find(
      (s) =>
        s.id !== editingStudent?.id &&
        s.is_active &&
        s.class_id === formState.class_id &&
        s.academic_year === formState.academic_year.trim() &&
        s.roll_number === Number(formState.roll_number)
    );

    if (duplicateRoll) {
      showToast(
        `এই শ্রেণি ও শিক্ষাবর্ষে রোল নম্বর ${formState.roll_number} (${duplicateRoll.name_bn}) ইতিমধ্যে ব্যবহৃত হয়েছে!`,
        'error'
      );
      return;
    }

    const duplicateSimilar = !editingStudent
      ? students.find(
          (s) =>
            s.name_bn.trim() === formState.name_bn.trim() &&
            s.father_name.trim() === formState.father_name.trim() &&
            s.mobile.trim() === formState.mobile.trim()
        )
      : null;

    if (duplicateSimilar) {
      const ok = await confirm({
        title: 'সম্ভাব্য ডুপ্লিকেট শিক্ষার্থী শনাক্ত হয়েছে',
        message: `${duplicateSimilar.name_bn} (আইডি: ${duplicateSimilar.student_code}) ইতিমধ্যে একই পিতার নাম ও মোবাইল নম্বরে নিবন্ধিত আছে। তবুও কি ভর্তি করতে চান?`,
        confirmLabel: 'হ্যাঁ, ভর্তি করুন',
      });
      if (!ok) return;
    }

    setSaving(true);
    try {
      const payload = {
        organization_id: profile.organization_id,
        student_code: formState.student_code.trim() || '',
        name_bn: formState.name_bn.trim(),
        name_en: formState.name_en.trim() || null,
        father_name: formState.father_name.trim(),
        mother_name: formState.mother_name.trim(),
        date_of_birth: formState.date_of_birth || null,
        gender: formState.gender,
        class_id: formState.class_id,
        roll_number: Number(formState.roll_number),
        academic_year: formState.academic_year.trim(),
        mobile: formState.mobile.trim(),
        address: formState.address.trim() || null,
        admission_date: formState.admission_date || new Date().toISOString().slice(0, 10),
        previous_institution: formState.previous_institution.trim() || null,
        guardian_name: formState.guardian_name.trim() || null,
        guardian_phone: formState.guardian_phone.trim() || null,
        guardian_relation: formState.guardian_relation.trim() || null,
        photo_url: formState.photo_url.trim() || null,
      };

      if (editingStudent) {
        const { error } = await supabase
          .from('students')
          .update(payload)
          .eq('id', editingStudent.id);
        if (error) throw error;

        await supabase.rpc('log_audit_event', {
          p_action: 'STUDENT_UPDATE',
          p_table_name: 'students',
          p_record_id: editingStudent.id,
          p_before_value: editingStudent,
          p_after_value: payload,
        });
        showToast('শিক্ষার্থীর তথ্য হালনাগাদ হয়েছে।');
      } else {
        const { data: inserted, error } = await supabase
          .from('students')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;

        await supabase.rpc('log_audit_event', {
          p_action: 'STUDENT_CREATE',
          p_table_name: 'students',
          p_record_id: inserted?.id,
          p_after_value: inserted,
        });
        showToast('নতুন শিক্ষার্থী সফলভাবে ভর্তি হয়েছে।');
      }

      setFormOpen(false);
      await fetchData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (student: Student) => {
    const nextState = !student.is_active;
    const ok = await confirm({
      title: nextState ? 'শিক্ষার্থী পুনরায় সক্রিয় করুন' : 'শিক্ষার্থী নিষ্ক্রিয় করুন',
      message: `${student.name_bn} (রোল: ${student.roll_number})-কে ${nextState ? 'সক্রিয়' : 'নিষ্ক্রিয়'} করতে চান?`,
      confirmLabel: nextState ? 'সক্রিয় করুন' : 'নিষ্ক্রিয় করুন',
      destructive: !nextState,
    });
    if (!ok) return;

    try {
      const { error } = await supabase
        .from('students')
        .update({ is_active: nextState })
        .eq('id', student.id);
      if (error) throw error;

      await supabase.rpc('log_audit_event', {
        p_action: nextState ? 'STUDENT_REACTIVATE' : 'STUDENT_DEACTIVATE',
        p_table_name: 'students',
        p_record_id: student.id,
        p_before_value: { is_active: student.is_active },
        p_after_value: { is_active: nextState },
      });

      showToast(nextState ? 'শিক্ষার্থী সক্রিয় করা হয়েছে।' : 'শিক্ষার্থী নিষ্ক্রিয় করা হয়েছে।');
      fetchData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'অবস্থা পরিবর্তন ব্যর্থ হয়েছে।', 'error');
    }
  };

  const handleDeleteStudent = async (student: Student) => {
    if (!isAdmin) return;
    const ok = await confirm({
      title: 'শিক্ষার্থী স্থায়ীভাবে মুছুন',
      message: `${student.name_bn} (${student.student_code})-এর তথ্য মুছে ফেলতে চান? পরীক্ষা বা ফলাফল থাকলে নিষ্ক্রিয় রাখা উত্তম।`,
      confirmLabel: 'মুছে ফেলুন',
      destructive: true,
    });
    if (!ok) return;

    try {
      const { error } = await supabase
        .from('students')
        .update({ deleted_at: new Date().toISOString(), is_active: false })
        .eq('id', student.id);
      if (error) throw error;

      await supabase.rpc('log_audit_event', {
        p_action: 'STUDENT_SOFT_DELETE',
        p_table_name: 'students',
        p_record_id: student.id,
        p_before_value: student,
      });

      showToast('শিক্ষার্থী মুছে ফেলা হয়েছে (Recovery-র জন্য সংরক্ষিত)।');
      fetchData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'মুছে ফেলা ব্যর্থ হয়েছে।', 'error');
    }
  };

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !bulkClassId) return;

    const validRows = bulkRows.filter((r) => r.name_bn.trim() && r.father_name.trim());
    if (validRows.length === 0) {
      showToast('অন্তত একজন শিক্ষার্থীর নাম ও পিতার নাম লিখুন।', 'warning');
      return;
    }

    setSaving(true);
    try {
      const insertPayload = validRows.map((r) => ({
        organization_id: profile.organization_id,
        student_code: '',
        name_bn: r.name_bn.trim(),
        father_name: r.father_name.trim(),
        mother_name: r.mother_name.trim() || 'প্রযোজ্য',
        gender: r.gender,
        class_id: bulkClassId,
        roll_number: Number(r.roll_number),
        academic_year: bulkYear.trim(),
        mobile: r.mobile.trim() || '01700000000',
        admission_date: new Date().toISOString().slice(0, 10),
      }));

      const { error } = await supabase.from('students').insert(insertPayload);
      if (error) throw error;

      await supabase.rpc('log_audit_event', {
        p_action: 'STUDENT_BULK_INSERT',
        p_table_name: 'students',
        p_after_value: { count: insertPayload.length, class_id: bulkClassId },
      });

      showToast(`${insertPayload.length} জন শিক্ষার্থী একসাথে ভর্তি সম্পন্ন হয়েছে।`);
      setBulkOpen(false);
      fetchData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'বাল্ক এন্ট্রি ব্যর্থ হয়েছে।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Student ID',
      'নাম',
      'ইংরেজি নাম',
      'পিতার নাম',
      'মাতার নাম',
      'শ্রেণি',
      'রোল',
      'শিক্ষাবর্ষ',
      'মোবাইল',
      'জন্মতারিখ',
      'লিঙ্গ',
      'ঠিকানা',
      'অবস্থা',
    ];
    const rows = filteredStudents.map((s) => [
      s.student_code,
      s.name_bn,
      s.name_en || '',
      s.father_name,
      s.mother_name,
      classesMap[s.class_id] || '',
      s.roll_number,
      s.academic_year,
      s.mobile,
      s.date_of_birth ? formatDateBD(s.date_of_birth) : '',
      s.gender,
      s.address || '',
      s.is_active ? 'Active' : 'Inactive',
    ]);
    downloadCsvWithBom(`students_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast('শিক্ষার্থী তালিকা CSV ফাইল ডাউনলোড হয়েছে।');
  };

  const handleDownloadSampleCsv = () => {
    downloadCsvWithBom(
      'student_import_template.csv',
      ['name_bn', 'father_name', 'mother_name', 'class_name', 'roll_number', 'academic_year', 'mobile', 'gender', 'address'],
      [['মোঃ তাওহীদ ইসলাম', 'মোঃ আব্দুর রহমান', 'মোছাঃ আমেনা বেগম', 'Class 1', '1', settings?.current_academic_year || '2026', '01711000000', 'male', 'ঢাকা']]
    );
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;

    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.length < 2) {
        showToast('CSV ফাইলে কোনো শিক্ষার্থীর ডেটা নেই।', 'warning');
        return;
      }

      const headers = parsed[0].map((h) => h.toLowerCase());
      const nameIdx = headers.findIndex((h) => h.includes('name_bn') || h === 'নাম');
      const fatherIdx = headers.findIndex((h) => h.includes('father') || h.includes('পিতা'));
      const motherIdx = headers.findIndex((h) => h.includes('mother') || h.includes('মাতা'));
      const classIdx = headers.findIndex((h) => h.includes('class') || h.includes('শ্রেণি'));
      const rollIdx = headers.findIndex((h) => h.includes('roll') || h.includes('রোল'));
      const yearIdx = headers.findIndex((h) => h.includes('year') || h.includes('শিক্ষাবর্ষ'));
      const mobileIdx = headers.findIndex((h) => h.includes('mobile') || h.includes('মোবাইল'));
      const genderIdx = headers.findIndex((h) => h.includes('gender') || h.includes('লিঙ্গ'));
      const addrIdx = headers.findIndex((h) => h.includes('address') || h.includes('ঠিকানা'));

      if (nameIdx === -1 || fatherIdx === -1 || classIdx === -1 || rollIdx === -1) {
        showToast('CSV কলামে অন্তত name_bn, father_name, class_name, roll_number থাকতে হবে।', 'error');
        return;
      }

      const classByName: Record<string, string> = {};
      classes.forEach((c) => {
        classByName[c.name.toLowerCase()] = c.id;
      });

      const toInsert: Array<Record<string, unknown>> = [];
      for (let i = 1; i < parsed.length; i++) {
        const cols = parsed[i];
        const clsId = classByName[(cols[classIdx] || '').toLowerCase()];
        const roll = Number(cols[rollIdx]);
        if (!clsId || !cols[nameIdx] || !roll) continue;
        if (!manageableClassIds.includes(clsId)) continue;

        const year = (yearIdx >= 0 && cols[yearIdx]) || settings?.current_academic_year || '2026';
        const alreadyExists = students.some(
          (s) => s.class_id === clsId && s.academic_year === year && s.roll_number === roll && s.is_active
        );
        if (alreadyExists) continue;

        toInsert.push({
          organization_id: profile.organization_id,
          student_code: '',
          name_bn: cols[nameIdx],
          father_name: cols[fatherIdx],
          mother_name: motherIdx >= 0 && cols[motherIdx] ? cols[motherIdx] : 'প্রযোজ্য',
          class_id: clsId,
          roll_number: roll,
          academic_year: year,
          mobile: mobileIdx >= 0 && cols[mobileIdx] ? cols[mobileIdx] : '01700000000',
          gender:
            genderIdx >= 0 && cols[genderIdx]?.toLowerCase() === 'female' ? 'female' : 'male',
          address: addrIdx >= 0 ? cols[addrIdx] || null : null,
          admission_date: new Date().toISOString().slice(0, 10),
        });
      }

      if (toInsert.length === 0) {
        showToast('ইমপোর্ট করার মতো নতুন/বৈধ শিক্ষার্থী পাওয়া যায়নি (সম্ভবত রোল ডুপ্লিকেট বা শ্রেণি অনুমোদিত নয়)।', 'warning');
        return;
      }

      const { error } = await supabase.from('students').insert(toInsert);
      if (error) throw error;

      await supabase.rpc('log_audit_event', {
        p_action: 'STUDENT_CSV_IMPORT',
        p_table_name: 'students',
        p_after_value: { imported_count: toInsert.length },
      });

      showToast(`${toInsert.length} জন শিক্ষার্থী CSV থেকে ইমপোর্ট সম্পন্ন হয়েছে।`);
      fetchData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV ইমপোর্ট ব্যর্থ হয়েছে।', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            শিক্ষার্থী তালিকা ({filteredStudents.length} জন)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            ভর্তি, প্রোফাইল, পরীক্ষার ইতিহাস এবং Excel/CSV ইমপোর্ট ও এক্সপোর্ট
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            CSV এক্সপোর্ট
          </button>

          {manageableClassIds.length > 0 && (
            <>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                CSV ইমপোর্ট
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCsv} />
              </label>

              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                নমুনা CSV
              </button>

              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-600 dark:bg-brand-900 dark:text-brand-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                বাল্ক এন্ট্রি
              </button>

              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                নতুন শিক্ষার্থী ভর্তি
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="নাম, রোল, আইডি বা মোবাইল..."
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm focus:border-brand-700 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <select
          value={filterClassId}
          onChange={(e) => setFilterClassId(e.target.value)}
          className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="all">সকল শ্রেণি</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'inactive')}
          className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="active">শুধু সক্রিয় শিক্ষার্থী</option>
          <option value="inactive">শুধু নিষ্ক্রিয় শিক্ষার্থী</option>
          <option value="all">সকল অবস্থা</option>
        </select>

        <input
          type="text"
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          placeholder="শিক্ষাবর্ষ ফিল্টার (যেমন 2026)"
          className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        />
      </div>

      {/* Students Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <th className="px-4 py-3">আইডি ও রোল</th>
                <th className="px-4 py-3">শিক্ষার্থীর নাম</th>
                <th className="px-4 py-3">পিতা ও মাতার নাম</th>
                <th className="px-4 py-3">শ্রেণি ও শিক্ষাবর্ষ</th>
                <th className="px-4 py-3">মোবাইল</th>
                <th className="px-4 py-3">অবস্থা</th>
                <th className="px-4 py-3 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    কোনো শিক্ষার্থী পাওয়া যায়নি। নতুন শিক্ষার্থী ভর্তি করুন।
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => {
                  const canEdit = isAdmin || manageableClassIds.includes(s.class_id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono-tabular">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          রোল {s.roll_number}
                        </div>
                        <div className="text-xs text-slate-500">{s.student_code}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {s.name_bn}
                        </div>
                        {s.name_en && <div className="text-xs text-slate-500">{s.name_en}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        <div>পিতা: {s.father_name}</div>
                        <div className="text-slate-500">মাতা: {s.mother_name}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {classesMap[s.class_id] || '—'}
                        </div>
                        <div className="font-mono-tabular text-slate-500">{s.academic_year}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                        {s.mobile}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span
                          className={
                            s.is_active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {s.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openProfile(s)}
                            title="প্রোফাইল ও ইতিহাস দেখুন"
                            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              title="সম্পাদনা"
                              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(s)}
                                title={s.is_active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStudent(s)}
                                title="মুছে ফেলুন"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Student Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-lg font-bold">
                {editingStudent ? 'শিক্ষার্থীর তথ্য সম্পাদনা' : 'নতুন শিক্ষার্থী ভর্তি ফরম'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">শিক্ষার্থীর নাম (বাংলা) *</label>
                <input
                  type="text"
                  required
                  value={formState.name_bn}
                  onChange={(e) => setFormState({ ...formState, name_bn: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">ইংরেজি নাম (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={formState.name_en}
                  onChange={(e) => setFormState({ ...formState, name_en: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">পিতার নাম *</label>
                <input
                  type="text"
                  required
                  value={formState.father_name}
                  onChange={(e) => setFormState({ ...formState, father_name: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">মাতার নাম *</label>
                <input
                  type="text"
                  required
                  value={formState.mother_name}
                  onChange={(e) => setFormState({ ...formState, mother_name: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">শ্রেণি *</label>
                <select
                  required
                  value={formState.class_id}
                  onChange={(e) => setFormState({ ...formState, class_id: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">নির্বাচন করুন</option>
                  {classes
                    .filter((c) => c.is_active && manageableClassIds.includes(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">রোল নম্বর *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formState.roll_number}
                    onChange={(e) =>
                      setFormState({ ...formState, roll_number: Number(e.target.value) })
                    }
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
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
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর *</label>
                <input
                  type="tel"
                  required
                  value={formState.mobile}
                  onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                  placeholder="017XXXXXXXX"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">লিঙ্গ</label>
                  <select
                    value={formState.gender}
                    onChange={(e) => setFormState({ ...formState, gender: e.target.value as Gender })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="male">ছাত্র</option>
                    <option value="female">ছাত্রী</option>
                    <option value="other">অন্যান্য</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">জন্মতারিখ</label>
                  <input
                    type="date"
                    value={formState.date_of_birth}
                    onChange={(e) => setFormState({ ...formState, date_of_birth: e.target.value })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">ভর্তি তারিখ</label>
                <input
                  type="date"
                  value={formState.admission_date}
                  onChange={(e) => setFormState({ ...formState, admission_date: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">পূর্ববর্তী শিক্ষাপ্রতিষ্ঠান (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={formState.previous_institution}
                  onChange={(e) =>
                    setFormState({ ...formState, previous_institution: e.target.value })
                  }
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">অভিভাবকের নাম ও সম্পর্ক</label>
                <input
                  type="text"
                  value={formState.guardian_name}
                  onChange={(e) => setFormState({ ...formState, guardian_name: e.target.value })}
                  placeholder="অভিভাবকের নাম"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">অভিভাবকের মোবাইল</label>
                <input
                  type="tel"
                  value={formState.guardian_phone}
                  onChange={(e) => setFormState({ ...formState, guardian_phone: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">ঠিকানা</label>
                <input
                  type="text"
                  value={formState.address}
                  onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">ছবির URL (ঐচ্ছিক)</label>
                <input
                  type="url"
                  value={formState.photo_url}
                  onChange={(e) => setFormState({ ...formState, photo_url: e.target.value })}
                  placeholder="https://..."
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="mt-2 flex items-center justify-end gap-3 border-t border-slate-200 pt-4 sm:col-span-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingStudent ? 'তথ্য হালনাগাদ করুন' : 'ভর্তি সম্পন্ন করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Entry Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-lg font-bold">একাধিক শিক্ষার্থী একসাথে ভর্তি (Bulk Entry)</h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleBulkSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">শ্রেণি *</label>
                  <select
                    value={bulkClassId}
                    onChange={(e) => setBulkClassId(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    {classes
                      .filter((c) => c.is_active && manageableClassIds.includes(c.id))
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
                    value={bulkYear}
                    onChange={(e) => setBulkYear(e.target.value)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                      <th className="py-2 pr-2">রোল</th>
                      <th className="py-2 pr-2">শিক্ষার্থীর নাম *</th>
                      <th className="py-2 pr-2">পিতার নাম *</th>
                      <th className="py-2 pr-2">মাতার নাম</th>
                      <th className="py-2 pr-2">মোবাইল</th>
                      <th className="py-2">লিঙ্গ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {bulkRows.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            value={row.roll_number}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].roll_number = e.target.value;
                              setBulkRows(copy);
                            }}
                            className="w-16 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            value={row.name_bn}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].name_bn = e.target.value;
                              setBulkRows(copy);
                            }}
                            placeholder="নাম"
                            className="w-full min-w-[140px] rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            value={row.father_name}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].father_name = e.target.value;
                              setBulkRows(copy);
                            }}
                            placeholder="পিতার নাম"
                            className="w-full min-w-[130px] rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="text"
                            value={row.mother_name}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].mother_name = e.target.value;
                              setBulkRows(copy);
                            }}
                            placeholder="মাতার নাম"
                            className="w-full min-w-[120px] rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <input
                            type="tel"
                            value={row.mobile}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].mobile = e.target.value;
                              setBulkRows(copy);
                            }}
                            placeholder="017..."
                            className="w-28 rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          />
                        </td>
                        <td className="py-2">
                          <select
                            value={row.gender}
                            onChange={(e) => {
                              const copy = [...bulkRows];
                              copy[idx].gender = e.target.value as Gender;
                              setBulkRows(copy);
                            }}
                            className="rounded border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="male">ছাত্র</option>
                            <option value="female">ছাত্রী</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setBulkRows((prev) => [
                      ...prev,
                      {
                        roll_number: String(prev.length + 1),
                        name_bn: '',
                        father_name: '',
                        mother_name: '',
                        mobile: '',
                        gender: 'male',
                      },
                    ])
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                >
                  + আরও সারি যোগ করুন
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                  >
                    {saving ? 'সংরক্ষণ হচ্ছে...' : 'সব সংরক্ষণ করুন'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Profile & Complete Exam History Modal */}
      {profileStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-4">
                {profileStudent.photo_url ? (
                  <img
                    src={sanitizeImageUrl(profileStudent.photo_url, '')}
                    alt={profileStudent.name_bn}
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-emerald-50 text-xl font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {profileStudent.name_bn.slice(0, 1)}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold">{profileStudent.name_bn}</h3>
                  <p className="text-xs text-slate-500">
                    আইডি: {profileStudent.student_code} · রোল: {profileStudent.roll_number} · শ্রেণি:{' '}
                    {classesMap[profileStudent.class_id]} ({profileStudent.academic_year})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileStudent(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">পিতার নাম</p>
                <p className="font-medium">{profileStudent.father_name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">মাতার নাম</p>
                <p className="font-medium">{profileStudent.mother_name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">মোবাইল</p>
                <p className="font-mono-tabular font-medium">{profileStudent.mobile}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">জন্মতারিখ</p>
                <p className="font-mono-tabular font-medium">
                  {formatDateBD(profileStudent.date_of_birth)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">ভর্তি তারিখ</p>
                <p className="font-mono-tabular font-medium">
                  {formatDateBD(profileStudent.admission_date)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">ঠিকানা</p>
                <p className="font-medium">{profileStudent.address || '—'}</p>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
              <h4 className="mb-3 text-sm font-bold">সম্পূর্ণ পরীক্ষার ইতিহাস</h4>
              {historyLoading ? (
                <p className="text-sm text-slate-500">ইতিহাস লোড হচ্ছে...</p>
              ) : studentExamHistory.length === 0 ? (
                <p className="text-sm text-slate-500">এই শিক্ষার্থীর কোনো পরীক্ষার ফলাফল এখনো সংরক্ষিত হয়নি।</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                        <th className="py-2 pr-3">পরীক্ষা</th>
                        <th className="py-2 pr-3">শিক্ষাবর্ষ</th>
                        <th className="py-2 pr-3 text-right">মোট নম্বর</th>
                        <th className="py-2 pr-3 text-right">শতকরা</th>
                        <th className="py-2 pr-3">গ্রেড</th>
                        <th className="py-2">ফলাফল ও স্থান</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {studentExamHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 pr-3 font-medium">
                            {h.exams?.name || 'পরীক্ষা'}{' '}
                            {h.exams?.exam_type &&
                              `(${EXAM_TYPE_LABELS[h.exams.exam_type as keyof typeof EXAM_TYPE_LABELS] || h.exams.exam_type})`}
                          </td>
                          <td className="py-2 pr-3 font-mono-tabular">{h.academic_year}</td>
                          <td className="py-2 pr-3 text-right font-mono-tabular">
                            {h.total_obtained} / {h.total_full_marks}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono-tabular">{h.percentage}%</td>
                          <td className="py-2 pr-3 font-semibold">{h.grade_letter}</td>
                          <td className="py-2">
                            <span className={h.is_passed ? 'text-emerald-700' : 'text-rose-600'}>
                              {h.is_passed ? 'উত্তীর্ণ' : 'অকৃতকার্য'}
                            </span>
                            {h.merit_position ? ` (মেধাক্রম: ${h.merit_position})` : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
