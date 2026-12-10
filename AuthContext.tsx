import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile, SchoolSettings, TeacherClass } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  settings: SchoolSettings | null;
  assignedClasses: TeacherClass[];
  loading: boolean;
  schemaError: string | null;
  networkError: string | null;
  isAdmin: boolean;
  isTeacher: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [assignedClasses, setAssignedClasses] = useState<TeacherClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);

  const loadUserContext = useCallback(async (activeSession: Session | null) => {
    setSchemaError(null);
    setNetworkError(null);

    if (!activeSession?.user) {
      setProfile(null);
      setSettings(null);
      setAssignedClasses([]);
      setLoading(false);
      return;
    }

    try {
      const { data: profData, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', activeSession.user.id)
        .maybeSingle();

      if (profErr) {
        if (profErr.code === '42P01' || profErr.message.includes('does not exist')) {
          setSchemaError('ডাটাবেস টেবিল এখনো তৈরি করা হয়নি। অনুগ্রহ করে supabase/FULL_SETUP_ONE_SCRIPT.sql রান করুন।');
        } else {
          setNetworkError(profErr.message);
        }
        setProfile(null);
        setLoading(false);
        return;
      }

      if (!profData) {
        setSchemaError('এই ব্যবহারকারীর কোনো প্রোফাইল (Admin/Teacher) ডাটাবেসে যুক্ত নেই।');
        setProfile(null);
        setLoading(false);
        return;
      }

      if (!profData.is_active) {
        await supabase.auth.signOut();
        setProfile(null);
        setSchemaError('আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। Admin-এর সাথে যোগাযোগ করুন।');
        setLoading(false);
        return;
      }

      const typedProf = profData as Profile;
      setProfile(typedProf);

      const [{ data: settingsData }, { data: tcData }] = await Promise.all([
        supabase
          .from('school_settings')
          .select('*')
          .eq('organization_id', typedProf.organization_id)
          .maybeSingle(),
        supabase
          .from('teacher_classes')
          .select('*')
          .eq('teacher_id', typedProf.id)
          .eq('organization_id', typedProf.organization_id),
      ]);

      setSettings((settingsData as SchoolSettings) ?? null);
      setAssignedClasses((tcData as TeacherClass[]) ?? []);
    } catch (err) {
      setNetworkError(
        err instanceof Error
          ? `সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে: ${err.message}`
          : 'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে।'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setUser(data.session?.user ?? null);
        loadUserContext(data.session);
      })
      .catch((err) => {
        if (!mounted) return;
        setNetworkError(err instanceof Error ? err.message : 'সংযোগ ত্রুটি');
        setLoading(false);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      loadUserContext(nextSession);
    });

    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    setSchemaError(null);
    setNetworkError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          return { error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।' };
        }
        return { error: error.message };
      }

      if (data.session) {
        // Log LOGIN event safely via RPC (non-blocking)
        supabase.rpc('log_audit_event', {
          p_action: 'LOGIN',
          p_table_name: 'auth.users',
          p_record_id: data.session.user.id,
        }).then(() => undefined, () => undefined);
      }

      return { error: null };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? `নেটওয়ার্ক ত্রুটি: ${err.message}`
            : 'সার্ভারের সাথে সংযোগ করা যাচ্ছে না।',
      };
    }
  };

  const signOut = async () => {
    try {
      if (user) {
        await supabase.rpc('log_audit_event', {
          p_action: 'LOGOUT',
          p_table_name: 'auth.users',
          p_record_id: user.id,
        });
      }
    } catch {
      // Ignore logging error during logout
    }
    await supabase.auth.signOut();
    setProfile(null);
    setSettings(null);
    setAssignedClasses([]);
  };

  const refreshAll = useCallback(async () => {
    await loadUserContext(session);
  }, [loadUserContext, session]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        settings,
        assignedClasses,
        loading,
        schemaError,
        networkError,
        isAdmin: profile?.role === 'admin',
        isTeacher: profile?.role === 'teacher',
        signIn,
        signOut,
        refreshAll,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
