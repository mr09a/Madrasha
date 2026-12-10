import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Power, BookOpen, Loader2, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../lib/supabase';
import type { SchoolClass, Subject } from '../types/database';

export const ClassesSubjectsModule: React.FC = () => {
  const { profile, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  const [newClassName, setNewClassName] = useState('');
  const [newClassOrder, setNewClassOrder] = useState(13);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassName, setEditClassName] = useState('');

  const [subjForm, setSubjForm] = useState({
    id: '',
    name: '',
    code: '',
    full_marks: 100,
    pass_marks: 33,
    is_compulsory: true,
    display_order: 1,
  });
  const [saving, setSaving] = useState(false);

  const loadClasses = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('school_classes')
        .select('*')
        .eq('organization_id', profile.organization_id)
        .order('display_order');
      if (error) throw error;
      const list = (data as SchoolClass[]) || [];
      setClasses(list);
      setNewClassOrder(list.length + 1);
      if (list.length > 0 && !selectedClassId) {
        setSelectedClassId(list[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'শ্রেণি লোড ব্যর্থ।', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, selectedClassId, showToast]);

  const loadSubjects = useCallback(async () => {
    if (!profile || !selectedClassId) return;
    const { data, error } = await supabase
      .from('subjects')
      .select('*')
      .eq('organization_id', profile.organization_id)
      .eq('class_id', selectedClassId)
      .order('display_order');
    if (!error) {
      const list = (data as Subject[]) || [];
      setSubjects(list);
      setSubjForm((prev) => (prev.id ? prev : { ...prev, display_order: list.length + 1 }));
    }
  }, [profile, selectedClassId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  if (!isAdmin) {
    return <p className="text-sm text-rose-600">শুধুমাত্র Admin শ্রেণি ও বিষয় পরিচালনা করতে পারবেন।</p>;
  }

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !newClassName.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('school_classes').insert({
        organization_id: profile.organization_id,
        name: newClassName.trim(),
        display_order: Number(newClassOrder),
        is_active: true,
      });
      if (error) throw error;
      showToast('নতুন শ্রেণি যোগ করা হয়েছে।');
      setNewClassName('');
      loadClasses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'শ্রেণি যোগ ব্যর্থ।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClassName = async (cls: SchoolClass) => {
    if (!editClassName.trim()) return;
    try {
      const { error } = await supabase
        .from('school_classes')
        .update({ name: editClassName.trim() })
        .eq('id', cls.id);
      if (error) throw error;
      setEditingClassId(null);
      showToast('শ্রেণির নাম হালনাগাদ হয়েছে।');
      loadClasses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট ব্যর্থ।', 'error');
    }
  };

  const handleToggleClass = async (cls: SchoolClass) => {
    try {
      const { error } = await supabase
        .from('school_classes')
        .update({ is_active: !cls.is_active })
        .eq('id', cls.id);
      if (error) throw error;
      showToast(cls.is_active ? 'শ্রেণি নিষ্ক্রিয় করা হয়েছে।' : 'শ্রেণি সক্রিয় করা হয়েছে।');
      loadClasses();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'অবস্থা পরিবর্তন ব্যর্থ।', 'error');
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedClassId || !subjForm.name.trim()) return;
    if (Number(subjForm.pass_marks) > Number(subjForm.full_marks)) {
      showToast('পাস নম্বর পূর্ণমানের চেয়ে বেশি হতে পারবে না।', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        organization_id: profile.organization_id,
        class_id: selectedClassId,
        name: subjForm.name.trim(),
        code: subjForm.code.trim() || null,
        full_marks: Number(subjForm.full_marks),
        pass_marks: Number(subjForm.pass_marks),
        is_compulsory: subjForm.is_compulsory,
        display_order: Number(subjForm.display_order),
      };

      if (subjForm.id) {
        const { error } = await supabase.from('subjects').update(payload).eq('id', subjForm.id);
        if (error) throw error;
        showToast('বিষয় হালনাগাদ হয়েছে।');
      } else {
        const { error } = await supabase.from('subjects').insert(payload);
        if (error) throw error;
        showToast('নতুন বিষয় যোগ হয়েছে।');
      }

      setSubjForm({
        id: '',
        name: '',
        code: '',
        full_marks: 100,
        pass_marks: 33,
        is_compulsory: true,
        display_order: subjects.length + 2,
      });
      loadSubjects();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'বিষয় সংরক্ষণ ব্যর্থ।', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSubject = async (subj: Subject) => {
    const { error } = await supabase
      .from('subjects')
      .update({ is_active: !subj.is_active })
      .eq('id', subj.id);
    if (!error) {
      showToast(subj.is_active ? 'বিষয় নিষ্ক্রিয় করা হয়েছে।' : 'বিষয় সক্রিয় করা হয়েছে।');
      loadSubjects();
    }
  };

  const selectedClassName = classes.find((c) => c.id === selectedClassId)?.name || '';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Class Management */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-4 text-base font-bold">শ্রেণি তালিকা ({classes.length})</h3>

        <form onSubmit={handleAddClass} className="mb-4 flex gap-2">
          <input
            type="text"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            placeholder="নতুন শ্রেণির নাম (যেমন: Hifz)"
            className="min-h-[40px] flex-1 rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="number"
            min={1}
            value={newClassOrder}
            onChange={(e) => setNewClassOrder(Number(e.target.value))}
            className="min-h-[40px] w-16 rounded-lg border border-slate-300 px-2 text-center text-sm dark:border-slate-700 dark:bg-slate-950"
            title="ক্রম"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-brand-700 px-3 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" />
            যোগ
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <p className="py-6 text-center text-sm text-slate-500">লোড হচ্ছে...</p>
          ) : (
            classes.map((cls) => (
              <div
                key={cls.id}
                onClick={() => setSelectedClassId(cls.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 transition-colors ${
                  selectedClassId === cls.id
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="font-mono-tabular text-xs text-slate-400">
                    {cls.display_order}.
                  </span>
                  {editingClassId === cls.id ? (
                    <input
                      type="text"
                      value={editClassName}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditClassName(e.target.value)}
                      className="rounded border border-emerald-500 px-2 py-1 text-sm dark:bg-slate-950"
                    />
                  ) : (
                    <span
                      className={`truncate font-medium ${!cls.is_active ? 'line-through opacity-50' : ''}`}
                    >
                      {cls.name}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {editingClassId === cls.id ? (
                    <button
                      type="button"
                      onClick={() => handleSaveClassName(cls)}
                      className="rounded p-1.5 text-emerald-700 hover:bg-emerald-100"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClassId(cls.id);
                        setEditClassName(cls.name);
                      }}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleClass(cls)}
                    className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50"
                    title={cls.is_active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Subject Management for Selected Class */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <BookOpen className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-bold">
            {selectedClassName ? `${selectedClassName} — বিষয় তালিকা` : 'বিষয় নির্বাচন'}
          </h3>
        </div>

        <form onSubmit={handleSaveSubject} className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-6">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium">বিষয়ের নাম *</label>
            <input
              type="text"
              required
              value={subjForm.name}
              onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
              placeholder="যেমন: কুরআন মাজীদ, আরবি, বাংলা, গণিত"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="mb-1 block text-xs font-medium">কোড</label>
            <input
              type="text"
              value={subjForm.code}
              onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })}
              placeholder="ARB-101"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="mb-1 block text-xs font-medium">পূর্ণমান</label>
            <input
              type="number"
              min={1}
              required
              value={subjForm.full_marks}
              onChange={(e) => setSubjForm({ ...subjForm, full_marks: Number(e.target.value) })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="mb-1 block text-xs font-medium">পাস নম্বর</label>
            <input
              type="number"
              min={0}
              required
              value={subjForm.pass_marks}
              onChange={(e) => setSubjForm({ ...subjForm, pass_marks: Number(e.target.value) })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-6">
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={subjForm.is_compulsory}
                onChange={(e) => setSubjForm({ ...subjForm, is_compulsory: e.target.checked })}
                className="h-4 w-4 accent-brand-700"
              />
              আবশ্যক বিষয় (পাশ না করলে অকৃতকার্য গণ্য হবে)
            </label>

            <div className="flex gap-2">
              {subjForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setSubjForm({
                      id: '',
                      name: '',
                      code: '',
                      full_marks: 100,
                      pass_marks: 33,
                      is_compulsory: true,
                      display_order: subjects.length + 1,
                    })
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  বাতিল
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {subjForm.id ? 'বিষয় আপডেট করুন' : 'বিষয় যোগ করুন'}
              </button>
            </div>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                <th className="py-2.5 pr-3">বিষয়</th>
                <th className="py-2.5 pr-3 text-right">পূর্ণমান</th>
                <th className="py-2.5 pr-3 text-right">পাস নম্বর</th>
                <th className="py-2.5 pr-3">ধরন</th>
                <th className="py-2.5 pr-3">অবস্থা</th>
                <th className="py-2.5 text-right">কার্যক্রম</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {subjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    এই শ্রেণিতে এখনো কোনো বিষয় যোগ করা হয়নি।
                  </td>
                </tr>
              ) : (
                subjects.map((subj) => (
                  <tr key={subj.id}>
                    <td className="py-2.5 pr-3 font-medium">
                      {subj.name}{' '}
                      {subj.code && <span className="text-xs text-slate-400">({subj.code})</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{subj.full_marks}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-tabular">{subj.pass_marks}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      {subj.is_compulsory ? 'আবশ্যক' : 'ঐচ্ছিক'}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      <span className={subj.is_active ? 'text-emerald-700' : 'text-rose-600'}>
                        {subj.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSubjForm({
                            id: subj.id,
                            name: subj.name,
                            code: subj.code || '',
                            full_marks: subj.full_marks,
                            pass_marks: subj.pass_marks,
                            is_compulsory: subj.is_compulsory,
                            display_order: subj.display_order,
                          })
                        }
                        className="mr-1 rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSubject(subj)}
                        className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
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
