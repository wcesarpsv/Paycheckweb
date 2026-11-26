import { NextResponse } from 'next/server';
import { getServerDatabase } from '../../../lib/supabase';
export async function GET() {
  try {
    const db = getServerDatabase();
    const { error } = await db.rpc('paycheckrb_server_employee_lookup', { p_user_id: '00000000-0000-0000-0000-000000000000' });
    if (error) throw error;
    return NextResponse.json({ app: 'PaycheckRB', database: 'connected' });
  } catch (e) {
    console.error('Database health check failed', e.message);
    return NextResponse.json({ app: 'PaycheckRB', database: 'unavailable' }, { status: 503 });
  }
}
