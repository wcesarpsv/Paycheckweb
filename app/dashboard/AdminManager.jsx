'use client';

import { useEffect, useState } from 'react';
import { request } from '../../lib/browser-api';
import { useLanguage } from '../language';

const empty = {
  name: '', email: '', password: '', role_id: '', is_admin: false,
  hourly_rate_override: '', hourly_rate: '25', daily_rate: '0', pay_type: 'hourly', active: true,
};

export default function AdminManager({ kind, actor, onHistory }) {
  const { t, money, method, message } = useLanguage();
  const [directory, setDirectory] = useState({ employees: [], roles: [], rates: {} });
  const [form, setForm] = useState(empty);
  const [blocked, setBlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const isRole = kind === 'roles';
  const { employees, roles, rates } = directory;

  useEffect(() => {
    let current = true;
    request('/api/admin').then(data => {
      if (current) setDirectory(data);
    }).catch(error => {
      if (current) setError(error.message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, []);

  function field(e) {
    const { name, type, value, checked } = e.target;
    setForm(old => ({ ...old, [name]: type === 'checkbox' ? checked : value }));
  }

  async function change(action, payload, reset = false) {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await request('/api/admin', { action, payload });
      if (reset) setForm(empty);
      setSaved(true);
      setDirectory(await request('/api/admin'));
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (form.id === actor.id && !form.is_admin) return;
    if (!isRole && (directory.employees.find(e => e.id === form.id)?.is_admin ?? false) !== form.is_admin &&
        !window.confirm(t('Change this employee’s administrator access?', 'Alterar o acesso administrativo deste funcionário?'))) return;
    const action = (isRole ? 'role_' : 'employee_') + (form.id ? 'update' : 'create');
    change(action, { ...form, hourly_rate_override: form.hourly_rate_override === '' ? null : form.hourly_rate_override }, true);
  }

  const visible = (isRole ? roles : employees.filter(employee => employee.active !== blocked))
    .filter(item => (item.name + ' ' + (item.email || '')).toLowerCase().includes(search.trim().toLowerCase()));

  return <div className="stack">
    <form className="card stack" onSubmit={submit}>
      <h2>{isRole ? (form.id ? t('Edit classification', 'Editar classificação') : t('Add classification', 'Adicionar classificação')) :
        (form.id ? t('Edit employee', 'Editar funcionário') : t('Add employee', 'Adicionar funcionário'))}</h2>
      <fieldset className="fields" disabled={busy || loading} style={{ padding: 0, border: 0, margin: 0, minWidth: 0 }}>
        <label>{t('Name', 'Nome')}<input name="name" value={form.name} onChange={field} required minLength={2} maxLength={120} disabled={isRole && !!form.id} /></label>
        {isRole ? <>
          <label>{t('Hourly rate (CAD)', 'Valor por hora (CAD)')}<input name="hourly_rate" type="number" step=".01" min="0" max="10000" required value={form.hourly_rate} onChange={field} /></label>
          {form.id && <label><input name="active" type="checkbox" checked={form.active} onChange={field} /> {t('Active classification', 'Classificação ativa')}</label>}
        </> : <>
          <label>{t('Login email', 'E-mail de acesso')}<input name="email" type="email" value={form.email} onChange={field} required readOnly={!!form.id} /></label>
          {!form.id && <label>{t('Initial password', 'Senha inicial')}<input name="password" type="password" autoComplete="new-password" minLength={8} value={form.password} onChange={field} required /></label>}
          <label>{t('Classification', 'Classificação')}<select name="role_id" value={form.role_id} onChange={field} required>
            <option value="">{t('Choose a classification', 'Selecione uma classificação')}</option>
            {roles.filter(role => role.active || String(role.id) === String(form.role_id)).map(role => <option key={role.id} value={role.id}>{role.name} · {money(role.hourly_rate)}/h</option>)}
          </select></label>
          <label>{t('Hourly rate override (CAD)', 'Valor por hora personalizado (CAD)')}
            <input name="hourly_rate_override" type="number" min="0" max="10000" step=".01" value={form.hourly_rate_override} onChange={field} placeholder={t('Use classification rate', 'Usar valor da classificação')} />
          </label>
          <label>{t('Daily rate (CAD)', 'Valor da diária (CAD)')}<input name="daily_rate" type="number" min="0" max="100000" step=".01" value={form.daily_rate} onChange={field} required /></label>
          <label>{t('Default payment type', 'Tipo de pagamento padrão')}<select name="pay_type" value={form.pay_type} onChange={field}>{['hourly', 'daily'].map(key => <option key={key} value={key}>{method(key)}</option>)}</select></label>
          <label><input name="is_admin" type="checkbox" checked={form.is_admin} onChange={field} disabled={form.id === actor.id} /> {t('Administrator', 'Administrador')}</label>
        </>}
      </fieldset>
      <div className="row">
        <button className="button" disabled={busy || loading}>{form.id ? t('Save changes', 'Salvar alterações') : t('Add', 'Adicionar')}</button>
        {form.id && <button type="button" className="button secondary" onClick={() => setForm(empty)}>{t('Cancel', 'Cancelar')}</button>}
      </div>
      {error && <p className="error" role="alert">{message(error)}</p>}
      {saved && <p role="status">{t('Saved.', 'Salvo.')}</p>}
    </form>
    <section className="card stack">
      {!isRole && <div className="row">
        <button className={blocked ? 'button secondary' : 'button'} aria-pressed={!blocked} onClick={() => setBlocked(false)}>{t('Active Employees', 'Funcionários ativos')} ({employees.filter(e => e.active).length})</button>
        <button className={blocked ? 'button' : 'button secondary'} aria-pressed={blocked} onClick={() => setBlocked(true)}>{t('Blocked Employees', 'Funcionários bloqueados')} ({employees.filter(e => !e.active).length})</button>
      </div>}
      <label>{t('Search by name', 'Buscar por nome')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
      {loading ? <p role="status">{t('Loading…', 'Carregando…')}</p> : !visible.length ? <p>{t('No records found.', 'Nenhum registro encontrado.')}</p> :
        <div className="table-scroll"><table>
          <thead><tr>{[
            t('Name', 'Nome'), ...(!isRole ? [t('Email', 'E-mail'), t('Classification', 'Classificação')] : []),
            t('Hourly rate', 'Valor por hora'), ...(!isRole ? [t('Daily rate', 'Valor da diária')] : []),
            t('Status', 'Status'), t('Actions', 'Ações'),
          ].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{visible.map(item => <tr key={item.id}>
            <th scope="row">{item.name}</th>
            {!isRole && <><td>{item.email}</td><td>{item.role_name || '—'}</td></>}
            <td>{money(rates[item.id] ?? item.hourly_rate ?? 0)}</td>
            {!isRole && <td>{money(item.daily_rate ?? 0)}</td>}
            <td><span className={'badge' + (item.active ? '' : ' off')}>{item.active ? t('Active', 'Ativo') : isRole ? t('Inactive', 'Inativa') : t('Blocked', 'Bloqueado')}</span></td>
            <td><div className="row">
              <button className="button secondary" disabled={busy} onClick={() => setForm({
                ...empty, ...item, hourly_rate_override: rates[item.id] ?? '', daily_rate: item.daily_rate ?? 0, pay_type: item.pay_type || 'hourly',
              })}>{t('Edit', 'Editar')}</button>
              {!isRole && <>
                <button className="button secondary" onClick={() => onHistory(item.id)}>{t('History', 'Histórico')}</button>
                <button className="button secondary" disabled={busy || item.id === actor.id} onClick={() => {
                  const prompt = item.active ? t('Block this employee?', 'Bloquear este funcionário?') : t('Reactivate this employee?', 'Reativar este funcionário?');
                  if (window.confirm(prompt)) change('status', { id: item.id, active: !item.active });
                }}>{item.active ? t('Block', 'Bloquear') : t('Reactivate', 'Reativar')}</button>
              </>}
            </div></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}
