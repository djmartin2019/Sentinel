import { hasSession } from '@/lib/auth/session';
import { getLiveSnapshot } from '@/lib/data/server/private';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  if (!(await hasSession())) {
    return Response.json({ error: 'locked' }, { status: 401, headers });
  }
  return Response.json(await getLiveSnapshot(), { headers });
}
