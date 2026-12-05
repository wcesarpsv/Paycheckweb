import { NextResponse } from 'next/server';
import { problem, requireAdmin } from '../../../lib/admin-response';
import { drywallFloors, drywallLine, drywallLocation, validSiteId } from '../../../lib/drywall.mjs';
import { getServerDatabase } from '../../../lib/supabase';

async function handle(request, write) {
  try {
    const { actor, response } = await requireAdmin(request);
    if (response) return response;
    const site = new URL(request.url).searchParams.get('site');
    if (!validSiteId(site)) return problem('invalid_drywall');
    let lines = null;
    let locations = null;
    if (write) {
      const body = await request.json().catch(() => null);
      if (!Array.isArray(body?.lines) || body.lines.length > 100) return problem('invalid_drywall');
      lines = body.lines.map(drywallLine);
      if (lines.some(line => !line)) return problem('invalid_drywall');
      if (body.locations !== undefined) {
        if (!Array.isArray(body.locations) || body.locations.length > 100) return problem('invalid_drywall');
        locations = body.locations.map(location => ({ floor: location?.floor, name: drywallLocation(location?.name) }));
        if (locations.some(location => !drywallFloors.includes(location.floor) || !location.name)) return problem('invalid_drywall');
      }
    }
    const { data, error } = await getServerDatabase().rpc('paycheckrb_drywall_receivable', {
      p_actor: actor.id, p_site: site, p_lines: lines, p_locations: locations,
    });
    if (error?.message === 'forbidden') return problem('forbidden', 403);
    if (error?.message === 'site_unavailable') return problem('site_unavailable', 404);
    if (error?.message === 'invalid_drywall') return problem('invalid_drywall');
    if (error) throw error;
    return NextResponse.json({ worksheet: data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Drywall worksheet failed', error.code || error.name);
    return problem('operation', 503);
  }
}

export async function GET(request) {
  return handle(request, false);
}

export async function POST(request) {
  return handle(request, true);
}
