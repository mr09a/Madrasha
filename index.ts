import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'অননুমোদিত অনুরোধ।' }, 401);
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'বৈধ সেশন পাওয়া যায়নি।' }, 401);
    }

    const callerId = userData.user.id;
    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, organization_id, role, is_active')
      .eq('id', callerId)
      .single();

    if (profErr || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse({ error: 'শুধুমাত্র সক্রিয় Admin শিক্ষক পরিচালনা করতে পারবেন।' }, 403);
    }

    const payload = await req.json();
    const action = String(payload?.action ?? '');
    const orgId = callerProfile.organization_id;

    if (action === 'create') {
      const fullName = String(payload.full_name ?? '').trim();
      const email = String(payload.email ?? '').trim().toLowerCase();
      const phone = String(payload.phone ?? '').trim();
      const password = String(payload.password ?? '');
      const classIds: string[] = Array.isArray(payload.class_ids) ? payload.class_ids : [];
      const canManageStudents = Boolean(payload.can_manage_students ?? true);

      if (!fullName || !email || password.length < 8) {
        return jsonResponse({ error: 'নাম, ইমেইল এবং কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।' }, 400);
      }

      const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role: 'teacher' },
      });

      if (createAuthErr || !createdAuth.user) {
        return jsonResponse({ error: createAuthErr?.message || 'শিক্ষকের অ্যাকাউন্ট তৈরি ব্যর্থ হয়েছে।' }, 400);
      }

      const teacherId = createdAuth.user.id;

      const { error: insertProfErr } = await adminClient.from('profiles').insert({
        id: teacherId,
        organization_id: orgId,
        full_name: fullName,
        email,
        phone,
        role: 'teacher',
        is_active: true,
      });

      if (insertProfErr) {
        await adminClient.auth.admin.deleteUser(teacherId);
        return jsonResponse({ error: insertProfErr.message }, 400);
      }

      if (classIds.length > 0) {
        const rows = classIds.map((cid) => ({
          organization_id: orgId,
          teacher_id: teacherId,
          class_id: cid,
          can_manage_students: canManageStudents,
        }));
        await adminClient.from('teacher_classes').insert(rows);
      }

      await adminClient.from('audit_logs').insert({
        organization_id: orgId,
        user_id: callerId,
        user_role: 'admin',
        action: 'TEACHER_CREATE',
        table_name: 'profiles',
        record_id: teacherId,
        after_value: { full_name: fullName, email, phone, class_ids: classIds },
      });

      return jsonResponse({ success: true, teacher_id: teacherId });
    }

    if (action === 'update') {
      const teacherId = String(payload.teacher_id ?? '');
      const fullName = String(payload.full_name ?? '').trim();
      const phone = String(payload.phone ?? '').trim();
      const isActive = Boolean(payload.is_active ?? true);
      const classIds: string[] = Array.isArray(payload.class_ids) ? payload.class_ids : [];
      const canManageStudents = Boolean(payload.can_manage_students ?? true);
      const newPassword = payload.password ? String(payload.password) : '';

      const { data: targetProf } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', teacherId)
        .eq('organization_id', orgId)
        .eq('role', 'teacher')
        .single();

      if (!targetProf) {
        return jsonResponse({ error: 'শিক্ষক পাওয়া যায়নি।' }, 404);
      }

      if (newPassword) {
        if (newPassword.length < 8) {
          return jsonResponse({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' }, 400);
        }
        const { error: pwErr } = await adminClient.auth.admin.updateUserById(teacherId, {
          password: newPassword,
        });
        if (pwErr) return jsonResponse({ error: pwErr.message }, 400);
      }

      const { error: updErr } = await adminClient
        .from('profiles')
        .update({ full_name: fullName, phone, is_active: isActive })
        .eq('id', teacherId)
        .eq('organization_id', orgId);

      if (updErr) return jsonResponse({ error: updErr.message }, 400);

      await adminClient
        .from('teacher_classes')
        .delete()
        .eq('teacher_id', teacherId)
        .eq('organization_id', orgId);

      if (classIds.length > 0) {
        await adminClient.from('teacher_classes').insert(
          classIds.map((cid) => ({
            organization_id: orgId,
            teacher_id: teacherId,
            class_id: cid,
            can_manage_students: canManageStudents,
          }))
        );
      }

      await adminClient.from('audit_logs').insert({
        organization_id: orgId,
        user_id: callerId,
        user_role: 'admin',
        action: isActive ? 'TEACHER_UPDATE' : 'TEACHER_DEACTIVATE',
        table_name: 'profiles',
        record_id: teacherId,
        before_value: targetProf,
        after_value: { full_name: fullName, phone, is_active: isActive, class_ids: classIds },
      });

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: 'অবৈধ action।' }, 400);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'অভ্যন্তরীণ ত্রুটি ঘটেছে।' }, 500);
  }
});
