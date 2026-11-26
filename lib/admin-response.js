import { NextResponse } from 'next/server';
import { getCurrentEmployee } from './auth';

export function problem(error, status = 400) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function requireAdmin(request) {
  const actor = await getCurrentEmployee(request);
  if (!actor) return { response: problem('session', 401) };
  if (!actor.is_admin) return { response: problem('forbidden', 403) };
  return { actor };
}
