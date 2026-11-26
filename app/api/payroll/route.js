import { NextResponse } from 'next/server';
import { problem, requireAdmin } from '../../../lib/admin-response';
import { getServerDatabase } from '../../../lib/supabase';
import { payrollEntry, validDate } from '../../../lib/payroll.mjs';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const params = new URL(request.url).searchParams;
    const start = params.get('start') || null;
    const end = params.get('end') || null;
    if ((start && !validDate(start)) || (end && !validDate(end)) || (start && end && start > end)) {
      return problem('invalidDates');
    }
    const { data, error } = await getServerDatabase().rpc('paycheckrb_payroll_history', {
      p_actor: actor.id, p_start: start, p_end: end,
    });
    if (error?.message === 'forbidden') return problem('forbidden', 403);
    if (error) throw error;
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Payroll history failed', error.code || error.name);
    return problem('operation', 503);
  }
}

export async function POST(request) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const entry = payrollEntry(await request.json().catch(() => null));
    if (!entry) return problem('invalidEntry');
    const { data, error } = await getServerDatabase().rpc('paycheckrb_payroll_record', {
      p_actor: actor.id, p_payload: entry,
    });
    if (error?.message === 'forbidden') return problem('forbidden', 403);
    if (['employee_unavailable', 'site_unavailable', 'entry_conflict'].includes(error?.message)) {
      return problem(error.message, 409);
    }
    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error('Payroll registration failed', error.code || error.name);
    return problem('operation', 503);
  }
}
