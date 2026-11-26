import { NextResponse } from 'next/server';
import { problem, requireAdmin } from '../../../lib/admin-response';
import { getServerDatabase } from '../../../lib/supabase';
import { decimal, validId } from '../../../lib/payroll.mjs';

export const dynamic = 'force-dynamic';

async function manage(db, actor, action, payload) {
  const { data, error } = await db.rpc('paycheckrb_manage_employee', {
    p_actor: actor.id, p_action: action, p_payload: payload,
  });
  if (error) throw error;
  return data;
}

export async function GET(request) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const data = await manage(getServerDatabase(), actor, 'list', {});
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (error.message === 'forbidden') return problem('forbidden', 403);
    console.error('Employee directory failed', error.code || error.name);
    return problem('operation', 503);
  }
}

export async function POST(request) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const { action, payload } = await request.json().catch(() => null) || {};
    if (!payload || typeof payload !== 'object') return problem('invalidEmployee');
    const db = getServerDatabase();
    if (['role_create', 'role_update'].includes(action)) {
      const { data, error } = await db.rpc('paycheckrb_admin_data', { p_action: action, p_payload: payload });
      if (error) return problem('invalidRole');
      return NextResponse.json(data);
    }
    if (action === 'status') {
      if (!validId(payload.id) || typeof payload.active !== 'boolean') return problem('invalidEmployee');
      return NextResponse.json(await manage(db, actor, action, payload));
    }
    if (!['employee_create', 'employee_update'].includes(action)) return problem('invalidEmployee');

    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const { password, role_id, is_admin, pay_type, daily_rate, hourly_rate_override } = payload;
    if (name.length < 2 || name.length > 120 || !/^[1-9]\d{0,18}$/.test(String(role_id)) ||
        typeof is_admin !== 'boolean' || !['hourly', 'daily'].includes(pay_type) ||
        !decimal(daily_rate, 100000) || (hourly_rate_override != null && !decimal(hourly_rate_override, 10000))) {
      return problem('invalidEmployee');
    }
    const employee = { name, role_id, is_admin, pay_type, daily_rate, hourly_rate_override };

    if (action === 'employee_update') {
      if (!validId(payload.id)) return problem('invalidEmployee');
      return NextResponse.json(await manage(db, actor, action, { ...employee, id: payload.id }));
    }
    if (!/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || password.length < 8) {
      return problem('invalidEmployee');
    }
    const { data: directory } = await db.rpc('paycheckrb_admin_data', { p_action: 'list', p_payload: {} });
    if (!directory?.roles.some(role => role.active && String(role.id) === String(role_id))) {
      return problem('invalidRole');
    }
    const { data: created, error: authError } = await db.auth.admin.createUser({
      email, password, email_confirm: false, user_metadata: { name },
    });
    if (authError) return problem('accountCreateFailed');
    try {
      return NextResponse.json(await manage(db, actor, action, { ...employee, id: created.user.id, email }));
    } catch (error) {
      // Clean up only a newly provisioned account after a confirmed database rejection.
      if (['P0001', '23503', '23505', '23514'].includes(error.code)) {
        const { error: cleanupError } = await db.auth.admin.deleteUser(created.user.id);
        if (cleanupError) console.error('New employee account cleanup failed', cleanupError.code);
      }
      throw error;
    }
  } catch (error) {
    if (error.message === 'forbidden') return problem('forbidden', 403);
    if (error.code === 'P0001') return problem('invalidEmployee');
    console.error('Employee management failed', error.code || error.name);
    return problem('operation', 503);
  }
}
