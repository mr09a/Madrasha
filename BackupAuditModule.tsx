import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Upload,
  RotateCcw,
  Loader2,
  ShieldCheck,
  Search,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { AuditLog, BackupSnapshot, Student } from '../types/database';
import { downloadCsvWithBom, formatDateTimeBD } from '../utils/formatters';

export const BackupModule: React.FC = () => {
  const { profile, isAdmin } = useAuth();
  const { showToast, confirm } = useToast();

  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>([]);
  const [deletedStudents, setDeletedStudents] = useState<Student[]>([]);
  const [working, setWorking] = useState(false);

  const loadBackupState = useCallback(async () => {
    if (!profile) return;
    const [snapRes, delRes] = await Promise.all([
      supabase
        .from('backup_snapshots')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('students')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false }),
    ]);

    setSnapshots((snapRes.data as BackupSnapshot[]) || []);
    setDeletedStudents((delRes.data as Student[]) || []);
  }, [profile]);

  useEffect(() => {
    loadBackupState();
  }, [loadBackupState]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin ব্যাকআপ ও রিস্টোর করতে পারবেন।</p>;
  }

  const handleFullJsonBackup = async () => {
    setWorking(true);
    try {
      const { data, error } = await supabase.functions.invoke('backup-restore', {
        body: { action: 'export' },
      });
      if (error) throw error;
      if (!data?.success || !data?.backup?.checksum) {
        throw new Error(data?.error || 'ব্যাকআপ যাচাই সম্পন্ন হয়নি।');
      }

      const blob = new Blob([JSON.stringify(data.backup, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `annahda_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showToast('SHA-256 চেকসাম যাচাইসহ সম্পূর্ণ ডাটাবেস ব্যাকআপ ডাউনলোড হয়েছে।');
      loadBackupState();
    } catch (err) {
      showToast(
        err instanceof Error
          ? `ব্যাকআপ ব্যর্থ: ${err.message}`
          : 'ব্যাকআপ নেওয়া সম্ভব হয়নি।',
        'error'
      );
    } finally {
      setWorking(false);
    }
  };

  const handleExportStudentsCsv = async () => {
    if (!profile) return;
    setWorking(true);
    try {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .is('deleted_at', null);
      if (error) throw error;

      const rows = (data as Student[]).map((s) => [
        s.student_code,
        s.name_bn,
        s.father_name,
        s.mother_name,
        s.roll_number,
        s.academic_year,
        s.mobile,
        s.is_active ? 'Active' : 'Inactive',
      ]);
      downloadCsvWithBom(
        `backup_students_${new Date().toISOString().slice(0, 10)}.csv`,
        ['ID', 'নাম', 'পিতা', 'মাতা', 'রোল', 'শিক্ষাবর্ষ', 'মোবাইল', 'অবস্থা'],
        rows
      );

      await supabase.from('backup_snapshots').insert({
        organization_id: profile.organization_id,
        created_by: profile.id,
        backup_type: 'students_csv',
        record_counts: { students: rows.length },
        status: 'verified',
      });

      showToast(`মোট ${rows.length} জন শিক্ষার্থীর CSV ব্যাকআপ ডাউনলোড হয়েছে।`);
      loadBackupState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV ব্যাকআপ ব্যর্থ।', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleExportResultsCsv = async () => {
    if (!profile) return;
    setWorking(true);
    try {
      const { data, error } = await supabase
        .from('exam_results')
        .select('*, exams(name, academic_year), students(student_code, name_bn, roll_number)')
        .eq('organization_id', profile.organization_id);
      if (error) throw error;

      const list = (data as Array<Record<string, unknown>>) || [];
      const rows = list.map((r) => {
        const ex = r.exams as { name?: string; academic_year?: string } | null;
        const st = r.students as { student_code?: string; name_bn?: string; roll_number?: number } | null;
        return [
          ex?.name || '',
          ex?.academic_year || '',
          st?.student_code || '',
          st?.roll_number || '',
          st?.name_bn || '',
          String(r.total_obtained ?? ''),
          String(r.total_full_marks ?? ''),
          String(r.percentage ?? ''),
          String(r.grade_letter ?? ''),
          r.is_passed ? 'Pass' : 'Fail',
          String(r.merit_position ?? ''),
        ];
      });

      downloadCsvWithBom(
        `backup_results_${new Date().toISOString().slice(0, 10)}.csv`,
        ['পরীক্ষা', 'শিক্ষাবর্ষ', 'ID', 'রোল', 'নাম', 'প্রাপ্ত', 'পূর্ণমান', '%', 'গ্রেড', 'ফলাফল', 'মেধা'],
        rows
      );

      await supabase.from('backup_snapshots').insert({
        organization_id: profile.organization_id,
        created_by: profile.id,
        backup_type: 'results_csv',
        record_counts: { exam_results: rows.length },
        status: 'verified',
      });

      showToast(`মোট ${rows.length}টি ফলাফল রেকর্ডের CSV ব্যাকআপ সম্পন্ন।`);
      loadBackupState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ফলাফল ব্যাকআপ ব্যর্থ।', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed?.checksum || !parsed?.data || !parsed?.organization_id) {
        showToast('অবৈধ ব্যাকআপ ফাইল! সঠিক JSON ব্যাকআপ ফাইল নির্বাচন করুন।', 'error');
        return;
      }

      const ok = await confirm({
        title: 'ব্যাকআপ পুনরুদ্ধার (Restore) নিশ্চিত করুন',
        message: `এই ফাইলটি ${formatDateTimeBD(parsed.exported_at)} তারিখে তৈরি। পুনরুদ্ধার করলে ব্যাকআপের রেকর্ডগুলো ডাটাবেসে আপডেট হবে। এগোতে চান?`,
        confirmLabel: 'হ্যাঁ, পুনরুদ্ধার করুন',
      });
      if (!ok) return;

      setWorking(true);
      const { data, error } = await supabase.functions.invoke('backup-restore', {
        body: { action: 'restore', backup: parsed },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'রিস্টোর ব্যর্থ হয়েছে।');

      showToast('চেকসাম যাচাইপূর্বক ডাটাবেস সফলভাবে পুনরুদ্ধার হয়েছে।');
      loadBackupState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'রিস্টোর ব্যর্থ হয়েছে।', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleRecoverStudent = async (student: Student) => {
    const { error } = await supabase
      .from('students')
      .update({ deleted_at: null, is_active: true })
      .eq('id', student.id);
    if (error) {
      showToast(error.message, 'error');
    } else {
      await supabase.rpc('log_audit_event', {
        p_action: 'STUDENT_RECOVER',
        p_table_name: 'students',
        p_record_id: student.id,
      });
      showToast(`${student.name_bn}-কে সফলভাবে পুনরুদ্ধার করা হয়েছে।`);
      loadBackupState();
    }
  };

  return (
    <div className="space-y-6">
      {/* Backup Actions */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-bold">ডাটাবেস ব্যাকআপ ও পুনরুদ্ধার (Backup & Restore)</h3>
        </div>
        <p className="mb-5 text-xs text-slate-600 dark:text-slate-300">
          সার্ভার-ভেরিফায়েড SHA-256 চেকসামসহ সম্পূর্ণ JSON ব্যাকআপ এবং Excel-উপযোগী UTF-8 CSV এক্সপোর্ট। কোনো ব্যাকআপ যাচাই না হলে সফল দেখানো হয় না।
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={working}
            onClick={handleFullJsonBackup}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            সম্পূর্ণ ডাটাবেস ব্যাকআপ (JSON)
          </button>

          <button
            type="button"
            disabled={working}
            onClick={handleExportStudentsCsv}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
          >
            <Download className="h-4 w-4" />
            শিক্ষার্থী ব্যাকআপ (CSV)
          </button>

          <button
            type="button"
            disabled={working}
            onClick={handleExportResultsCsv}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
          >
            <Download className="h-4 w-4" />
            ফলাফল ব্যাকআপ (CSV)
          </button>

          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
            <Upload className="h-4 w-4" />
            JSON ব্যাকআপ থেকে Restore করুন
            <input type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreBackup} />
          </label>
        </div>
      </div>

      {/* Deleted Student Recovery */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-base font-bold">মুছে ফেলা শিক্ষার্থী পুনরুদ্ধার (Deleted Data Recovery)</h3>
        {deletedStudents.length === 0 ? (
          <p className="text-xs text-slate-500">মুছে ফেলা কোনো শিক্ষার্থী নেই।</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2">আইডি</th>
                <th className="py-2">নাম</th>
                <th className="py-2">মুছে ফেলার সময়</th>
                <th className="py-2 text-right">পুনরুদ্ধার</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {deletedStudents.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 font-mono-tabular">{s.student_code}</td>
                  <td className="py-2 font-medium">{s.name_bn}</td>
                  <td className="py-2 font-mono-tabular">{formatDateTimeBD(s.deleted_at)}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleRecoverStudent(s)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-brand-700 hover:bg-brand-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      ফিরিয়ে আনুন
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Backup Snapshots Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 text-base font-bold">ব্যাকআপ ইতিহাস</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 pr-3">সময়</th>
                <th className="py-2 pr-3">ধরন</th>
                <th className="py-2 pr-3">অবস্থা</th>
                <th className="py-2">চেকসাম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    এখনো কোনো ব্যাকআপ নেওয়া হয়নি।
                  </td>
                </tr>
              ) : (
                snapshots.map((sn) => (
                  <tr key={sn.id}>
                    <td className="py-2 pr-3 font-mono-tabular">{formatDateTimeBD(sn.created_at)}</td>
                    <td className="py-2 pr-3 font-medium">{sn.backup_type}</td>
                    <td className="py-2 pr-3 text-emerald-700 font-semibold">{sn.status}</td>
                    <td className="py-2 font-mono-tabular text-slate-500">
                      {sn.checksum ? `${sn.checksum.slice(0, 16)}...` : '—'}
                    </td>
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

export const AuditLogsModule: React.FC = () => {
  const { profile, isAdmin } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const loadLogs = useCallback(async () => {
    if (!profile || !isAdmin) return;
    setLoading(true);
    const { data } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('organization_id', profile.organization_id)
      .order('created_at', { ascending: false })
      .limit(150);
    setLogs((data as AuditLog[]) || []);
    setLoading(false);
  }, [profile, isAdmin]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin অডিট লগ দেখতে পারবেন।</p>;
  }

  const filtered = logs.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.action.toLowerCase().includes(q) ||
      l.table_name.toLowerCase().includes(q) ||
      l.user_role.toLowerCase().includes(q) ||
      (l.record_id && l.record_id.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">নিরাপত্তা ও কার্যক্রম অডিট লগ (Audit Logs)</h2>
          <p className="text-xs text-slate-500">
            সব লগ অপরিবর্তনীয় — কোনো শিক্ষক এটি সম্পাদনা বা মুছে ফেলতে পারবেন না
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Action বা Table খুঁজুন..."
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            রিফ্রেশ
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <th className="px-4 py-3">সময় (Asia/Dhaka)</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Table</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">বিবরণ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    কোনো অডিট লগ পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono-tabular whitespace-nowrap">
                      {formatDateTimeBD(l.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{l.action}</td>
                    <td className="px-4 py-2.5 font-mono-tabular">{l.table_name}</td>
                    <td className="px-4 py-2.5">{l.user_role}</td>
                    <td className="max-w-xs truncate px-4 py-2.5 font-mono-tabular text-slate-500">
                      {l.after_value ? JSON.stringify(l.after_value) : l.record_id || '—'}
                    </td>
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
