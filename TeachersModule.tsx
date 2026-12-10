import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, X, Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { Profile, SchoolClass, TeacherClass } from '../types/database';

export const TeachersModule: React.FC = () => {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [teachers, setTeachers] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teacherClasses, setTeacherClasses] = useState<TeacherClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    is_active: true,
    can_manage_students: true,
    class_ids: [] as string[],
  });

  const classesMap: Record<string, string> = {};
  classes.forEach((c) => {
    classesMap[c.id] = c.name;
  });

  const loadTeachers = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [profRes, clsRes, tcRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .eq('role', 'teacher')
          .order('created_at', { ascending: false }),
        supabase
          .from('school_classes')
          .select('*')
          .eq('organization_id', profile.organization_id)
          .eq('is_active', true)
          .order('display_order'),
        supabase
          .from('teacher_classes')
          .select('*')
          .eq('organization_id', profile.organization_id),
      ]);

      setTeachers((profRes.data as Profile[]) || []);
      setClasses((clsRes.data as SchoolClass[]) || []);
      setTeacherClasses((tcRes.data as TeacherClass[]) || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'শিক্ষক তালিকা লোড ব্যর্থ।', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, showToast]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin শিক্ষক পরিচালনা করতে পারবেন।</p>;
  }

  const openCreateModal = () => {
    setEditingTeacher(null);
    setFormState({
      full_name: '',
      email: '',
      phone: '',
      password: '',
      is_active: true,
      can_manage_students: true,
      class_ids: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (t: Profile) => {
    const tClasses = teacherClasses.filter((tc) => tc.teacher_id === t.id);
    setEditingTeacher(t);
    setFormState({
      full_name: t.full_name,
      email: t.email,
      phone: t.phone || '',
      password: '',
      is_active: t.is_active,
      can_manage_students: tClasses[0]?.can_manage_students ?? true,
      class_ids: tClasses.map((tc) => tc.class_id),
    });
    setModalOpen(true);
  };

  const toggleClassSelection = (classId: string) => {
    setFormState((prev) => ({
      ...prev,
      class_ids: prev.class_ids.includes(classId)
        ? prev.class_ids.filter((id) => id !== classId)
        : [...prev.class_ids, classId],
    }));
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.full_name.trim() || (!editingTeacher && !formState.email.trim())) {
      showToast('শিক্ষকের নাম ও ইমেইল দিন।', 'error');
      return;
    }
    if (!editingTeacher && formState.password.length < 8) {
      showToast('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।', 'error');
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase.functions.invoke('manage-teacher', {
        body: editingTeacher
          ? {
              action: 'update',
              teacher_id: editingTeacher.id,
              full_name: formState.full_name.trim(),
              phone: formState.phone.trim(),
              is_active: formState.is_active,
              can_manage_students: formState.can_manage_students,
              class_ids: formState.class_ids,
              password: formState.password || undefined,
            }
          : {
              action: 'create',
              full_name: formState.full_name.trim(),
              email: formState.email.trim().toLowerCase(),
              phone: formState.phone.trim(),
              password: formState.password,
              can_manage_students: formState.can_manage_students,
              class_ids: formState.class_ids,
            },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      showToast(editingTeacher ? 'শিক্ষকের তথ্য হালনাগাদ হয়েছে।' : 'নতুন শিক্ষক অ্যাকাউন্ট তৈরি হয়েছে।');
      setModalOpen(false);
      loadTeachers();
    } catch (err) {
      showToast(
        err instanceof Error
          ? `Edge Function ত্রুটি: ${err.message}`
          : 'শিক্ষক সংরক্ষণ ব্যর্থ হয়েছে। Edge Function deploy আছে কি না নিশ্চিত করুন।',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">শিক্ষক ব্যবস্থাপনা</h2>
          <p className="text-xs text-slate-500">
            নিরাপদ Server-side Edge Function দিয়ে শিক্ষক অ্যাকাউন্ট তৈরি ও একাধিক শ্রেণিতে Assign করা হয়
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" />
          নতুন শিক্ষক তৈরি করুন
        </button>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <ShieldAlert className="h-4 w-4 shrink-0 text-emerald-700" />
        <span>
          নিরাপত্তা: ফ্রন্টএন্ডে কোনো Secret Key ব্যবহার করা হয় না। শিক্ষক তৈরি ও পাসওয়ার্ড সেট করতে <code>manage-teacher</code> Edge Function ব্যবহার করা হয়।
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                <th className="px-4 py-3">নাম</th>
                <th className="px-4 py-3">ইমেইল ও মোবাইল</th>
                <th className="px-4 py-3">নির্ধারিত শ্রেণিসমূহ</th>
                <th className="px-4 py-3">অবস্থা</th>
                <th className="px-4 py-3 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    লোড হচ্ছে...
                  </td>
                </tr>
              ) : teachers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    কোনো শিক্ষক যোগ করা হয়নি।
                  </td>
                </tr>
              ) : (
                teachers.map((t) => {
                  const assigned = teacherClasses
                    .filter((tc) => tc.teacher_id === t.id)
                    .map((tc) => classesMap[tc.class_id])
                    .filter(Boolean);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold">{t.full_name}</td>
                      <td className="px-4 py-3 text-xs">
                        <div>{t.email}</div>
                        <div className="font-mono-tabular text-slate-500">{t.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {assigned.length > 0 ? assigned.join(', ') : 'কোনো শ্রেণি নেই'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span className={t.is_active ? 'text-emerald-700' : 'text-rose-600'}>
                          {t.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          সম্পাদনা
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Teacher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h3 className="text-lg font-bold">
                {editingTeacher ? 'শিক্ষকের তথ্য ও শ্রেণি সম্পাদনা' : 'নতুন শিক্ষক অ্যাকাউন্ট'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium">শিক্ষকের নাম *</label>
                <input
                  type="text"
                  required
                  value={formState.full_name}
                  onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              {!editingTeacher && (
                <div>
                  <label className="mb-1 block text-xs font-medium">ইমেইল *</label>
                  <input
                    type="email"
                    required
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={formState.phone}
                  onChange={(e) => setFormState({ ...formState, phone: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  {editingTeacher
                    ? 'নতুন পাসওয়ার্ড (পরিবর্তন না করলে ফাঁকা রাখুন)'
                    : 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *'}
                </label>
                <input
                  type="password"
                  minLength={editingTeacher ? undefined : 8}
                  required={!editingTeacher}
                  value={formState.password}
                  onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium">
                  নির্ধারিত শ্রেণিসমূহ (একাধিক নির্বাচন করা যাবে)
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {classes.map((c) => (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={formState.class_ids.includes(c.id)}
                        onChange={() => toggleClassSelection(c.id)}
                        className="h-4 w-4 accent-brand-700"
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formState.can_manage_students}
                    onChange={(e) =>
                      setFormState({ ...formState, can_manage_students: e.target.checked })
                    }
                    className="h-4 w-4 accent-brand-700"
                  />
                  নির্ধারিত শ্রেণির শিক্ষার্থী যোগ/সম্পাদনার অনুমতি দিন
                </label>

                {editingTeacher && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formState.is_active}
                      onChange={(e) => setFormState({ ...formState, is_active: e.target.checked })}
                      className="h-4 w-4 accent-brand-700"
                    />
                    অ্যাকাউন্ট সক্রিয় রাখুন
                  </label>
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
