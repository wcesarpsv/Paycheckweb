import test from 'node:test';
import assert from 'node:assert/strict';
import { amount, datePreset, group, payrollCsv, payrollEntry, periodStart, summarize } from '../lib/payroll.mjs';
import { database, admin, worker } from './fixtures/database.mjs';

const entry = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', employee_id: worker, site_id: '1',
  work_date: '2026-11-03', pay_type: 'hourly', quantity: '2.75', rate: '27.50', notes: ' Shifts ',
};

test('validate amounts and dates and format business periods', () => {
  assert.equal(payrollEntry(entry).notes, 'Shifts');
  assert.equal(payrollEntry({ ...entry, quantity: '25' }), null);
  assert.equal(payrollEntry({ ...entry, quantity: '1e1' }), null);
  assert.equal(payrollEntry({ ...entry, work_date: '2026-02-30' }), null);
  assert.equal(payrollEntry({ ...entry, pay_type: 'daily', quantity: '0.5' }).quantity, 0.5);
  assert.equal(amount(2.75, 27.50), 75.63);
  assert.equal(amount(1.5, 199.99), 299.99);
  assert.equal(periodStart('2026-11-01', 'weekly'), '2026-10-26');
  assert.equal(periodStart('2026-11-01', 'monthly'), '2026-11-01');
});

test('migration preserves payroll, validates permissions and protects rate snapshots', async t => {
  const db = await database();
  t.after(() => db.close());
  const rpc = async (name, slots, args) => (await db.query('select public.paycheckrb_' + name + '(' + slots + ') as result', args)).rows[0].result;
  const record = (row, actor = admin) => rpc('payroll_record', '$1, $2', [actor, JSON.stringify(row)]);
  const list = (start = null, end = null) => rpc('payroll_history', '$1, $2, $3', [admin, start, end]);
  const manage = (action, payload) => rpc('manage_employee', '$1, $2, $3', [admin, action, JSON.stringify(payload)]);
  const site = (action, payload) => rpc('workflow', '$1, $2, $3', [admin, action, JSON.stringify(payload)]);
  const before = (await list()).entries;
  assert.equal((await rpc('workflow', '$1, $2, $3', [worker, 'entries', '{}'])).entries.length, 4);
  const legacy = await rpc('payroll_summary', '$1', [admin]);
  assert.equal(legacy.rows[0].total, 368.01);
  assert.equal(summarize(before).cents, 36801);
  assert.deepEqual(group(before, e => e.site_id, e => e.site_id).map(e => e.cents).sort(), [13334, 23467]);
  await assert.rejects(record(entry, worker), /forbidden/);
  await assert.rejects(db.exec(`set role anon; select public.paycheckrb_payroll_history('${admin}',null,null);`), /permission denied/);

  const hourly = await record(entry);
  assert.equal(hourly.total, 75.63);
  assert.deepEqual(await record(entry), hourly);
  await assert.rejects(record({ ...entry, rate: 30 }), /entry_conflict/);
  const daily = { ...entry, id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', site_id: '2', pay_type: 'daily', quantity: 1.5, rate: 199.99 };
  assert.equal((await record(daily)).total, 299.99);
  await assert.rejects(record({ ...daily, id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', quantity: -1 }), /check constraint/);

  await manage('status', { id: worker, active: false });
  assert.equal((await manage('list', {})).employees.find(e => e.id === worker).active, false);
  await assert.rejects(record({ ...entry, id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }), /employee_unavailable/);
  assert.equal((await list()).entries.length, 6);
  await manage('status', { id: worker, active: true });
  await manage('employee_update', { id: worker, name: 'Worker renamed', pay_type: 'hourly', daily_rate: 300, hourly_rate_override: 42, role_id: 1, is_admin: false });
  const filtered = (await list('2026-11-03', '2026-11-03')).entries;
  assert.deepEqual(summarize(filtered), { cents: 37562, hours: 2.75, days: 1.5, daily: 1 });
  assert.deepEqual((await list(null, '2026-10-03')).entries, before);
  assert.deepEqual(filtered.map(e => e.rate), [27.5, 199.99]);

  const sites = (await site('sites', {})).sites;
  await site('site_save', { ...sites.find(s => s.id === 1), active: false });
  await assert.rejects(record({ ...entry, id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }), /site_unavailable/);
  assert.equal((await list()).entries.length, 6);
  const clock = await rpc('workflow', '$1, $2, $3', [worker, 'arrive', JSON.stringify({ latitude: 43.67, longitude: -79.39, accuracy: 9 })]);
  assert.equal((await db.query('select hourly_rate from paycheckrb.time_entries where id = $1', [clock.id])).rows[0].hourly_rate, '42');
  await rpc('workflow', '$1, $2, $3', [worker, 'checkout', '{}']);
});

test('payroll presets use Toronto dates and CSV protects spreadsheet cells', () => {
  const now = new Date('2026-11-26T02:00:00Z');
  assert.deepEqual(datePreset('biweekly', now), { start: '2026-11-12', end: '2026-11-25', preset: 'biweekly' });
  assert.deepEqual(datePreset('all', now), { start: '', end: '', preset: 'all' });
  assert.equal(payrollCsv(['Name', 'Total'], [['=1+2', 4.5]]), "\uFEFF\"Name\",\"Total\"\r\n\"'=1+2\",\"4.5\"");
});
