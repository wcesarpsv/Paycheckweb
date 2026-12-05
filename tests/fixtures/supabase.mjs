import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { admin, worker, database } from './database.mjs';

const db = await database();
const users = new Map([
  ['admin@example.test', { id: admin, email: 'admin@example.test', password: 'test-password' }],
  ['worker@example.test', { id: worker, email: 'worker@example.test', password: 'test-password' }],
]);
const tokens = new Map();
const rpcSignatures = new Map([
  ['paycheckrb_server_employee_lookup', ['p_user_id']],
  ['paycheckrb_admin_data', ['p_action', 'p_payload']],
  ['paycheckrb_manage_employee', ['p_actor', 'p_action', 'p_payload']],
  ['paycheckrb_payroll_history', ['p_actor', 'p_start', 'p_end']],
  ['paycheckrb_payroll_record', ['p_actor', 'p_payload']],
  ['paycheckrb_drywall_catalog', ['p_actor', 'p_board']],
  ['paycheckrb_drywall_receivable', ['p_actor', 'p_site', 'p_lines', 'p_locations']],
  ['paycheckrb_workflow', ['p_actor', 'p_action', 'p_payload']],
]);

function publicUser(user) {
  return { id: user.id, email: user.email, role: 'authenticated', app_metadata: {}, user_metadata: {} };
}

createServer(async (req, res) => {
  function reply(status, result) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': 'http://localhost:5549',
      'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info, x-supabase-api-version',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    });
    res.end(JSON.stringify(result));
  }
  if (req.method === 'OPTIONS') return reply(200, {});
  try {
    const url = new URL(req.url, 'http://127.0.0.1:5548');
    const buffers = [];
    for await (const chunk of req) buffers.push(chunk);
    const body = buffers.length ? JSON.parse(Buffer.concat(buffers)) : {};
    if (url.pathname === '/health') return reply(200, { ok: true });
    if (url.pathname === '/auth/v1/token') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) return reply(400, { message: 'Bad credentials' });
      const expires_at = Math.floor(Date.now() / 1000) + 3600;
      const segment = value => Buffer.from(JSON.stringify(value)).toString('base64url');
      const token = segment({ alg: 'HS256' }) + '.' + segment({ sub: user.id, exp: expires_at }) + '.local-test';
      tokens.set('Bearer ' + token, user);
      return reply(200, { access_token: token, refresh_token: 'local-refresh', expires_in: 3600, expires_at, token_type: 'bearer', user: publicUser(user) });
    }
    if (url.pathname === '/auth/v1/user') {
      const user = tokens.get(req.headers.authorization);
      return user ? reply(200, publicUser(user)) : reply(401, { message: 'No user' });
    }
    if (url.pathname === '/auth/v1/logout') return reply(200, {});
    if (req.headers.apikey !== 'local-test-server-key') return reply(403, { message: 'Service key required' });
    if (url.pathname === '/auth/v1/admin/users' && req.method === 'POST') {
      if (users.has(body.email)) return reply(422, { message: 'Duplicate email' });
      const user = { id: randomUUID(), email: body.email, password: body.password };
      users.set(body.email, user);
      return reply(200, publicUser(user));
    }
    const rpc = url.pathname.split('/').at(-1);
    const args = rpcSignatures.get(rpc);
    if (url.pathname.startsWith('/rest/v1/rpc/') && args) {
      const params = args.map(key => typeof body[key] === 'object' && body[key] !== null ? JSON.stringify(body[key]) : body[key]);
      const call = 'public.' + rpc + '(' + args.map((_, i) => '$' + (i + 1)).join(', ') + ')';
      if (rpc === 'paycheckrb_server_employee_lookup') {
        const rows = (await db.query('select * from ' + call, params)).rows;
        if (req.headers.accept === 'application/vnd.pgrst.object+json') {
          return rows.length === 1 ? reply(200, rows[0]) : reply(406, { code: 'PGRST116', details: 'The result contains 0 rows' });
        }
        return reply(200, rows);
      }
      const result = await db.query('select ' + call + ' as result', params);
      return reply(200, result.rows[0].result);
    }
    return reply(404, { message: 'Unknown fixture route' });
  } catch (error) {
    return reply(400, { code: error.code, message: error.message });
  }
}).listen(5548, '127.0.0.1');
