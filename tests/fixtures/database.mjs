import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const admin = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const worker = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const migration = new URL('../../supabase/migrations/20261126003022_payroll_management.sql', import.meta.url);

export async function database() {
  const db = new PGlite();
  await db.exec(await readFile(new URL('./baseline.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into paycheckrb.roles(name, hourly_rate) values ('Carpenter', 27);
    insert into paycheckrb.employees(id, name, email, role_id, is_admin)
      values ('${admin}', 'Payroll Admin', 'admin@example.test', 1, true),
             ('${worker}', 'Existing Worker', 'worker@example.test', 1, false);
    insert into paycheckrb.sites(name, address, latitude, longitude, radius_m)
      values ('Downtown', '123 King Street', 43.65, -79.38, 100),
             ('Lakeshore', '456 Lake Street', 43.67, -79.39, 100);
    insert into paycheckrb.time_entries(employee_id, site_id, work_date, pay_type, hours_worked, hourly_rate, daily_rate, total_pay, status) values
      ('${worker}', 1, '2026-10-01', 'daily', 2, 27, 200.01, 0, 'CLOSED'),
      ('${worker}', 2, '2026-10-01', 'daily', 4, 27, 199, 0, 'CLOSED'),
      ('${worker}', 1, '2026-10-02', null, 3, 26, null, 78, 'CLOSED'),
      ('${worker}', 1, '2026-10-03', 'daily', 4, 27, 180, 0, 'CLOSED');
  `);
  await db.exec(await readFile(migration, 'utf8'));
  await db.exec(await readFile(new URL('../../supabase/migrations/20261126123414_drywall_receivables.sql', import.meta.url), 'utf8'));
  return db;
}
