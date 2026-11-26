import { createClient } from '@supabase/supabase-js';

let client;

export function browserAuth() {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return client.auth;
}

export async function request(path, body) {
  const { data, error } = await browserAuth().getSession();
  if (error || !data.session) throw new Error('session');
  const headers = { Authorization: 'Bearer ' + data.session.access_token };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'operation');
  return result;
}

export function workflow(action, payload) {
  return payload === undefined
    ? request('/api/workflow?action=' + action)
    : request('/api/workflow', { action, payload });
}
