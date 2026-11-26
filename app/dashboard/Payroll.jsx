'use client';

import { useEffect, useState } from 'react';
import { request, workflow } from '../../lib/browser-api';
import { amount, decimal, group, periodStart, summarize } from '../../lib/payroll.mjs';
import { useLanguage } from '../language';

function Transactions({ entries }) {
  const { t, money, number, date, method } = useLanguage();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const rows = entries.filter(e => [e.employee, e.site, e.work_date, e.notes].some(value => value?.toLowerCase().includes(query)));
  return <div className="stack">
    <label>{t('Search transactions', 'Buscar lançamentos')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
    {!rows.length ? <p>{t('No transactions found.', 'Nenhum lançamento encontrado.')}</p> :
      <div className="table-scroll"><table>
        <thead><tr>{[
          t('Work date', 'Data de trabalho'), t('Employee', 'Funcionário'), t('Job site', 'Obra'), t('Type', 'Tipo'),
          t('Hours', 'Horas'), t('Days', 'Dias'), t('Rate', 'Tarifa'), t('Total', 'Total'), t('Source', 'Origem'), t('Notes', 'Observações'),
        ].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(e => <tr key={e.id}>
          <td>{date(e.work_date)}</td><td>{e.employee}</td><td>{e.site}</td><td>{method(e.pay_type)}</td>
          <td>{number(e.hours)}</td><td>{number(e.days)}</td><td>{e.rate == null ? '—' : money(e.rate)}</td>
          <td>{money(e.total)}</td><td>{e.source === 'manual' ? t('Manual', 'Manual') : t('Time clock', 'Registro de ponto')}</td><td>{e.notes || '—'}</td>
        </tr>)}</tbody>
      </table></div>}
  </div>;
}

function EntryForm({ directory, sites, refresh }) {
  const { t, money, method, message, locale } = useLanguage();
  const [form, setForm] = useState({
    employee_id: '', site_id: '', work_date: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
    pay_type: 'hourly', quantity: '', rate: '', notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [state, setState] = useState({});
  const employees = directory.employees.filter(employee => employee.active);
  const daily = form.pay_type === 'daily';
  const maximum = daily ? 366 : 24;
  const preview = decimal(form.quantity, maximum, .01) && decimal(form.rate, 100000) ? amount(form.quantity, form.rate) : null;

  function field(e) {
    const { name, value } = e.target;
    const next = { ...form, [name]: value };
    if (name === 'employee_id' || name === 'pay_type') {
      const employee = employees.find(item => item.id === next.employee_id);
      if (name === 'employee_id') next.pay_type = employee?.pay_type || 'hourly';
      next.rate = next.pay_type === 'daily' ? employee?.daily_rate ?? '' :
        directory.rates[next.employee_id] ?? employee?.hourly_rate ?? '';
    }
    setForm(next);
    setState({});
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const id = submission || crypto.randomUUID();
    setSubmission(id);
    setBusy(true);
    setState({});
    try {
      const saved = await request('/api/payroll', { ...form, id });
      setState({ total: saved.total });
      setForm(old => ({ ...old, quantity: '', notes: '' }));
      setSubmission(null);
      refresh();
    } catch (error) {
      setState({ error: error.message });
    } finally {
      setBusy(false);
    }
  }

  return <form className="card stack" onSubmit={submit}>
    <h2>{t('New payroll entry', 'Novo lançamento de folha')}</h2>
    <fieldset className="fields" style={{ padding: 0, border: 0, margin: 0, minWidth: 0 }} disabled={busy}>
      <label>{t('Employee', 'Funcionário')}<select name="employee_id" value={form.employee_id} onChange={field} required>
        <option value="">{t('Choose an employee', 'Selecione um funcionário')}</option>
        {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
      </select></label>
      <label>{t('Job site', 'Obra')}<select name="site_id" value={form.site_id} onChange={field} required>
        <option value="">{t('Choose a job site', 'Selecione uma obra')}</option>
        {sites.filter(site => site.active).map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
      </select></label>
      <label>{t('Work date', 'Data de trabalho')}<input name="work_date" type="date" lang={locale} required value={form.work_date} onChange={field} /></label>
      <label>{t('Payment type', 'Tipo de pagamento')}<select name="pay_type" value={form.pay_type} onChange={field}>
        {['hourly', 'daily'].map(key => <option key={key} value={key}>{method(key)}</option>)}
      </select></label>
      <label>{daily ? t('Days worked', 'Dias trabalhados') : t('Hours worked', 'Horas trabalhadas')}
        <input name="quantity" type="number" min=".01" max={maximum} step=".01" required value={form.quantity} onChange={field} />
      </label>
      <label>{t('Applied rate (CAD)', 'Tarifa aplicada (CAD)')}<input name="rate" type="number" min="0" max="100000" step=".01" required value={form.rate} onChange={field} /></label>
    </fieldset>
    <label>{t('Notes (optional)', 'Observações (opcional)')}<textarea name="notes" maxLength={500} value={form.notes} onChange={field} disabled={busy} /></label>
    <p>{t('Total', 'Total')} <output aria-live="polite">{preview === null ? '—' : money(preview)}</output></p>
    <div><button className="button" disabled={busy}>{t('Register entry', 'Registrar lançamento')}</button></div>
    {state.error && <p className="error" role="alert">{message(state.error)}</p>}
    {state.total != null && <p role="status">{t('Entry registered.', 'Lançamento registrado.')} {money(state.total)}</p>}
  </form>;
}

function Chart({ title, items }) {
  const { t, money } = useLanguage();
  const [selected, setSelected] = useState(null);
  const maximum = items.reduce((max, item) => Math.max(max, item.cents), 1);
  const active = items.find(item => item.id === selected);
  return <section className="card stack">
    <h2>{title}</h2>
    {!items.length ? <p>{t('No transactions in this period.', 'Nenhum lançamento neste período.')}</p> : <div className="chart">
      {items.map(item => <button type="button" key={item.id} className="bar" aria-pressed={selected === item.id} onClick={() => setSelected(selected === item.id ? null : item.id)}>
        <span>{item.name}</span>
        <span aria-hidden="true" className="bar-track"><span style={{ width: Math.max(0, item.cents / maximum * 100) + '%' }} /></span>
        <strong>{money(item.cents / 100)}</strong>
      </button>)}
    </div>}
    {active && <p role="status">{active.name} · {active.entries.length} {t('transactions', 'lançamentos')}</p>}
  </section>;
}

function Report({ items, bySite, selected, available }) {
  const { t, money, number } = useLanguage();
  const [search, setSearch] = useState(available.find(item => String(item.id) === selected)?.name || '');
  const visible = items.filter(item => item.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="card stack">
    <label>{t('Search by name', 'Buscar por nome')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
    {!visible.length && <p>{t('No payroll in this period.', 'Nenhum lançamento neste período.')}</p>}
    {visible.map(item => {
      const related = bySite ? group(item.entries, e => e.employee_id, e => e.employee) : group(item.entries, e => e.site_id, e => e.site);
      return <details key={item.id} open={selected === item.id || undefined}>
        <summary><strong>{item.name}</strong> {money(item.cents / 100)} · {number(item.hours)} {t('hours', 'horas')} · {number(item.daily)} {t('daily entries', 'lançamentos de diária')}
          {bySite && ' · ' + related.length + ' ' + t('employees', 'funcionários')}
        </summary>
        <div className="stack">
          <p>{bySite ? t('Employee costs', 'Custos por funcionário') : t('Associated job sites', 'Obras associadas')}</p>
          <ul>{related.map(row => <li key={row.id || 'unknown'}>{row.name} · {money(row.cents / 100)}</li>)}</ul>
          <Transactions entries={item.entries} />
        </div>
      </details>;
    })}
  </section>;
}

export default function Payroll({ kind, period, setPeriod, selected, navigate }) {
  const { t, money, number, date, message } = useLanguage();
  const [directory, setDirectory] = useState(null);
  const [sites, setSites] = useState([]);
  const [state, setState] = useState({});
  const [directoryError, setDirectoryError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [unit, setUnit] = useState('weekly');
  const { start, end } = period;
  const key = start + '|' + end + '|' + refresh;

  useEffect(() => {
    let current = true;
    Promise.all([request('/api/admin'), workflow('sites')]).then(([directory, result]) => {
      if (current) {
        setDirectory(directory);
        setSites(result.sites);
        setDirectoryError('');
      }
    }).catch(error => {
      if (current) setDirectoryError(error.message);
    });
    return () => { current = false; };
  }, [refresh]);

  useEffect(() => {
    let current = true;
    if (start && end && start > end) return;
    const query = new URLSearchParams({ start, end });
    request('/api/payroll?' + query).then(result => {
      if (current) setState({ key, entries: result.entries, openCount: result.open_count });
    }).catch(error => {
      if (current) setState({ key, error: error.message });
    });
    return () => { current = false; };
  }, [start, end, key]);

  if (kind === 'reports') return <div className="card stack">
    <button className="button secondary" onClick={() => navigate('employeeReport')}>{t('Payroll by Employee', 'Folha por funcionário')}</button>
    <button className="button secondary" onClick={() => navigate('siteReport')}>{t('Payroll by Job Site', 'Folha por obra')}</button>
  </div>;

  const invalid = start && end && start > end;
  const history = state.key === key && state.entries && directory && !invalid;
  const people = new Map(directory?.employees.map(employee => [employee.id, employee.name]));
  const locations = new Map(sites.map(site => [String(site.id), site.name]));
  const entries = history ? state.entries.map(entry => ({
    ...entry, employee: people.get(entry.employee_id) || entry.employee_id,
    site: locations.get(entry.site_id) || t('Unassigned job site', 'Obra não atribuída'),
  })) : [];
  const ranked = (key, label) => group(entries, key, label).sort((a, b) => b.cents - a.cents);
  const byEmployee = ranked(e => e.employee_id, e => e.employee);
  const bySite = ranked(e => e.site_id, e => e.site);
  const trend = group(entries, e => periodStart(e.work_date, unit), e => date(periodStart(e.work_date, unit))).sort((a, b) => a.id.localeCompare(b.id));
  const totals = summarize(entries);
  const error = invalid ? 'invalidDates' : directoryError || (state.key === key && state.error);
  return <div className="stack">
    {kind === 'payments' && directory && <EntryForm directory={directory} sites={sites} refresh={() => setRefresh(n => n + 1)} />}
    <div className="card row">
      <label>{t('From', 'De')}<input type="date" value={start} onChange={e => setPeriod({ start: e.target.value, end })} /></label>
      <label>{t('To', 'Até')}<input type="date" value={end} onChange={e => setPeriod({ start, end: e.target.value })} /></label>
      <button className="button secondary" onClick={() => setPeriod({ start: '', end: '' })}>{t('Clear dates', 'Limpar datas')}</button>
      <button className="button secondary" onClick={() => setRefresh(n => n + 1)}>{t('Refresh', 'Atualizar')}</button>
    </div>
    {error ? <p className="error" role="alert">{message(error)}</p> : !history ? <p role="status">{t('Loading payroll…', 'Carregando folha…')}</p> : <>
      {kind === 'overview' && <>
        <div className="grid">{[
          [t('Total payroll expenses', 'Custo total da folha'), money(totals.cents / 100)],
          [t('Active employees', 'Funcionários ativos'), number(directory.employees.filter(e => e.active).length)],
          [t('Open time entries', 'Registros de ponto abertos'), number(state.openCount)],
          [t('Hours worked', 'Horas trabalhadas'), number(totals.hours)],
          [t('Daily entries', 'Lançamentos de diária'), number(totals.daily)],
        ].map(([label, value]) => <div className="card metric" key={label}><span className="muted">{label}</span><strong>{value}</strong></div>)}</div>
        <div className="card row">
          <label>{t('Chart grouping', 'Agrupamento do gráfico')}<select value={unit} onChange={e => setUnit(e.target.value)}>
            <option value="weekly">{t('Weekly', 'Semanal')}</option>
            <option value="monthly">{t('Monthly', 'Mensal')}</option>
          </select></label>
        </div>
        <Chart title={t('Payroll over time', 'Folha ao longo do tempo')} items={trend} />
        <div className="grid">
          <Chart title={t('Employee earnings ranking', 'Ranking de ganhos por funcionário')} items={byEmployee} />
          <Chart title={t('Payroll by job site', 'Folha por obra')} items={bySite} />
        </div>
      </>}
      {['overview', 'payments'].includes(kind) && <section className="card stack">
        <h2>{t('Payroll history', 'Histórico da folha')}</h2>
        <Transactions entries={entries} />
      </section>}
      {kind === 'employeeReport' && <Report items={byEmployee} selected={selected} available={directory.employees} />}
      {kind === 'siteReport' && <Report items={bySite} selected={selected} available={sites} bySite />}
    </>}
  </div>;
}
