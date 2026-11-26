import { NextResponse } from 'next/server';
import { problem, requireAdmin } from '../../../../lib/admin-response';
import { drywallLine } from '../../../../lib/drywall.mjs';
import { getServerDatabase } from '../../../../lib/supabase';

async function handle(request, write) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const board = write ? drywallLine({ ...await request.json().catch(() => null), quantity: 1 }) : null;
    if (write && !board) return problem('invalid_drywall');
    const { data, error } = await getServerDatabase().rpc('paycheckrb_drywall_catalog', {
      p_actor: actor.id, p_board: board,
    });
    if (error?.message === 'forbidden') return problem('forbidden', 403);
    if (error) throw error;
    return NextResponse.json({ boards: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Drywall catalog failed', error.code || error.name);
    return problem('operation', 503);
  }
}

export async function GET(request) {
  return handle(request, false);
}

export async function POST(request) {
  return handle(request, true);
}
