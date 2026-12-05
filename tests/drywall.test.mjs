import test from 'node:test';
import assert from 'node:assert/strict';
import { drywallLine } from '../lib/drywall.mjs';
import { admin, worker, database } from './fixtures/database.mjs';

const thin = { width: 4, length: 8, thickness: '1/2', rate: 0.55 };
const thick = { width: 4, length: 10, thickness: '5/8', rate: 0.72 };
const long = { width: 4, length: 12, thickness: '5/8', rate: 0.76 };

test('drywall uses the board dimensions and rounds each line in CAD', () => {
  assert.deepEqual(drywallLine({ ...thin, quantity: 300 }), { ...thin, quantity: 300, board_type: 'standard', floor: 'main', area: 9600, total: 5280 });
  assert.equal(drywallLine({ ...thick, quantity: 200 }).total, 5760);
  assert.equal(drywallLine({ ...long, quantity: 60 }).area, 2880);
  assert.equal(drywallLine({ width: 1, length: 1, thickness: '', quantity: 1, rate: .005 }).total, .01);
  assert.equal(drywallLine({ ...thin, quantity: 1.5 }), null);
});

test('catalog rates and saved job-site receivables stay separate from payroll', async t => {
  const db = await database();
  t.after(() => db.close());
  const call = async (sql, args) => (await db.query(sql, args)).rows[0].value;
  const catalog = (actor, board) => call('select public.paycheckrb_drywall_catalog($1, $2) as value', [actor, board && JSON.stringify(board)]);
  const sheet = (actor, site, lines) => call('select public.paycheckrb_drywall_receivable($1, $2, $3) as value', [actor, site, lines && JSON.stringify(lines)]);
  await catalog(admin, thin);
  await catalog(admin, thick);
  await catalog(admin, long);
  await catalog(admin, { ...thin, board_type: 'Type C', rate: .8 });
  assert.equal((await catalog(admin, null)).length, 4);
  assert.equal(await sheet(admin, 1, null), null);
  await assert.rejects(sheet(worker, 1, null), /forbidden/);
  await assert.rejects(catalog(worker, null), /forbidden/);
  await assert.rejects(sheet(admin, 1, [{ ...thin, quantity: 1.5 }]), /invalid_drywall/);
  const lines = [{ ...thin, quantity: 300 }, { ...thick, quantity: 200, floor: 'second' }, { ...long, quantity: 60, floor: 'third', board_type: 'Type C' }];
  const saved = await sheet(admin, 1, lines);
  assert.equal(saved.area, 20480);
  assert.equal(saved.total, 13228.8);
  assert.deepEqual(saved.lines.map(line => line.length), [8, 10, 12]);
  assert.deepEqual(saved.lines.map(line => line.floor), ['main', 'second', 'third']);
  assert.equal(saved.lines[2].board_type, 'Type C');
  await catalog(admin, { ...thick, rate: 0.9 });
  assert.deepEqual(await sheet(admin, 1, null), saved);
  assert.equal(await sheet(admin, 2, null), null);
  const payroll = await call('select public.paycheckrb_payroll_history($1, null, null) as value', [admin]);
  assert.equal(payroll.entries.length, 4);
});
