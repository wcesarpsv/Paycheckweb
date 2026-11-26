import { NextResponse } from 'next/server';
import { getCurrentEmployee } from '../../../lib/auth';

export async function GET(request) {
  try {
    const employee = await getCurrentEmployee(request);
    if (!employee) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    return NextResponse.json({ employee });
  } catch (error) {
    console.error('Auth verification error', error.message);
    return NextResponse.json({ error: 'operation' }, { status: 503 });
  }
}
