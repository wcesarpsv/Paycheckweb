'use client';

import { useEffect, useState } from 'react';
import { request, workflow } from '../../lib/browser-api';
import { group } from '../../lib/payroll.mjs';
import { useLanguage } from '../language';
import Drywall from './Drywall';

const emptySite = { name: '', address: '', latitude: '', longitude: '', radius_m: 100, active: true };

export default function WorkManager({ kind, admin, actorId, onHistory }) {
  const { t, money, number, date, locale, message } = useLanguage();
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [siteView, setSiteView] = useState('all');
  const [drywallSite, setDrywallSite] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(emptySite);
  const [busy, setBusy] = useState(false);
  const [adjustment, setAdjustment] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let current = true;
    const load = kind === 'sites'
      ? Promise.all([workflow('sites'), request('/api/admin'), request('/api/payroll')]).then(([sites, directory, payroll]) => ({
        sites: sites.sites, employees: directory.employees, payroll: payroll.entries,
      }))
      : workflow('entries');
    load.then(value => {
      if (current) setData(value);
    }).catch(error => {
      if (current) setNotice({ error: error.message });
    });
    return () => { current = false; };
  }, [kind, refresh]);

  async function action(name, payload, after) {
    setBusy(true);
    setNotice(null);
    try {
      after(await workflow(name, payload));
      setRefresh(value => value + 1);
    } catch (error) {
      setNotice({ error: error.message });
    } finally {
      setBusy(false);
    }
  }

  function arrival() {
    if (!navigator.geolocation) {
      setNotice({ key: 'gpsUnavailable' });
      return;
    }
    setBusy(true);
    setNotice({ key: 'locating' });
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      action('arrive', { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy },
        result => setNotice({ key: 'arrived', value: result.distance_m }));
    }, () => {
      setNotice({ key: 'gpsUnavailable' });
      setBusy(false);
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  function saveSite(e) {
    e.preventDefault();
    const payload = {
      ...form, latitude: Number(form.latitude), longitude: Number(form.longitude), radius_m: Number(form.radius_m),
    };
    action('site_save', payload, () => {
      setForm(emptySite);
      setNotice({ key: 'siteSaved' });
    });
  }

  const notices = {
    gpsUnavailable: t('Location is unavailable. Check your browser permissions.', 'Localização indisponível. Confira as permissões do navegador.'),
    locating: t('Finding your location…', 'Buscando sua localização…'),
    arrived: t('Check-in recorded. Distance to job site', 'Entrada registrada. Distância até a obra'),
    finished: t('Check-out recorded. Hours worked', 'Saída registrada. Horas trabalhadas'),
    siteSaved: t('Job site saved.', 'Obra salva.'),
    adjusted: t('Hours corrected and logged.', 'Horas corrigidas e auditadas.'),
  };
  const searchTerm = search.trim().toLowerCase();
  const entries = data?.entries || [];
  const open = entries.find(entry => entry.status === 'OPEN' && entry.employee_id === actorId);
  const siteTotals = new Map(group(data?.payroll || [], e => e.site_id, e => e.site_id).map(site => [site.id, site]));
  const people = new Map(data?.employees?.map(employee => [employee.id, employee.name]));
  const visibleSites = data?.sites?.filter(site =>
    (siteView === 'all' || site.active === (siteView === 'active')) &&
    [site.name, site.address].some(value => value.toLowerCase().includes(searchTerm))
  ) || [];

  return <div className="stack">
    {notice?.error && <p className="error card" role="alert">{message(notice.error)}</p>}
    {notice?.key && <p className="card" role="status">{notices[notice.key]}{notice.value != null && ' · ' + number(notice.value) + (notice.key === 'arrived' ? ' m' : '')}</p>}
    {!data && !notice?.error && <p role="status">{t('Loading…', 'Carregando…')}</p>}
    {kind === 'sites' && data && <>
      {drywallSite && <Drywall key={drywallSite.id} site={drywallSite} onClose={() => setDrywallSite(null)} />}
      <form className="card stack" onSubmit={saveSite}>
        <h2>{form.id ? t('Edit job site', 'Editar obra') : t('Add job site', 'Adicionar obra')}</h2>
        <div className="fields">
          <label>{t('Job site name', 'Nome da obra')}<input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label>{t('Street address', 'Endereço completo')}<input required minLength={5} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></label>
          <label>{t('Latitude', 'Latitude')}<input type="number" step="any" min="-90" max="90" required value={form.latitude} onChange={e => setForm({ ...form, latitude: e.target.value })} /></label>
          <label>{t('Longitude', 'Longitude')}<input type="number" step="any" min="-180" max="180" required value={form.longitude} onChange={e => setForm({ ...form, longitude: e.target.value })} /></label>
          <label>{t('GPS radius in metres', 'Raio GPS em metros')}<input type="number" min="25" max="1000" required value={form.radius_m} onChange={e => setForm({ ...form, radius_m: e.target.value })} /></label>
        </div>
        <div className="row">
          <button className="button" disabled={busy}>{t('Save job site', 'Salvar obra')}</button>
          {form.id && <button type="button" className="button secondary" onClick={() => setForm(emptySite)}>{t('Cancel', 'Cancelar')}</button>}
        </div>
      </form>
      <div className="card stack">
        <div className="card-heading">
          <label>{t('Project status', 'Status das obras')}<select value={siteView} onChange={event => setSiteView(event.target.value)}>
            <option value="all">{t('All job sites', 'Todas as obras')}</option>
            <option value="active">{t('Active', 'Ativas')}</option>
            <option value="completed">{t('Completed / Archived', 'Concluídas / Arquivadas')}</option>
          </select></label>
        </div>
        <label>{t('Search job sites', 'Buscar obras')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        {!visibleSites.length && <p className="muted">{t('No job sites match these filters.', 'Nenhuma obra corresponde aos filtros.')}</p>}
        <div className="site-grid">{visibleSites.map(site => {
          const totals = siteTotals.get(String(site.id));
          const employees = Array.from(new Set(totals?.entries.map(entry => entry.employee_id)), id => people.get(id) || id);
          return <article className="card stack" key={site.id}>
            <div className="row"><h3>{site.name}</h3><span className={'badge' + (site.active ? '' : ' off')}>{site.active ? t('Active', 'Ativa') : t('Archived', 'Arquivada')}</span></div>
            <p className="muted">{site.address}</p>
            <div className="site-totals">
              <div><span className="muted">{t('Total labor cost', 'Custo total de mão de obra')}</span><strong>{money((totals?.cents || 0) / 100)}</strong></div>
              <div><span className="muted">{t('Hours', 'Horas')}</span><strong>{number(totals?.hours || 0)}</strong></div>
              <div><span className="muted">{t('Daily payments', 'Diárias')}</span><strong>{number(totals?.daily || 0)}</strong></div>
            </div>
            <p>{t('Crew with recorded work', 'Equipe com trabalho registrado')} · {employees.join(', ') || '—'}</p>
            <div className="row">
              <button className="button secondary" disabled={busy} onClick={() => setForm(site)}>{t('Edit', 'Editar')}</button>
              <button className="button secondary" onClick={() => setDrywallSite(site)}>Drywall</button>
              <button className="button secondary" onClick={() => onHistory(String(site.id))}>{t('History', 'Histórico')}</button>
              <button className="button secondary" disabled={busy} onClick={() => {
                const prompt = site.active ? t('Archive this job site?', 'Arquivar esta obra?') : t('Reactivate this job site?', 'Reativar esta obra?');
                if (window.confirm(prompt)) action('site_save', { ...site, active: !site.active }, () => {
                  if (form.id === site.id) setForm(emptySite);
                  setNotice({ key: 'siteSaved' });
                });
              }}>{site.active ? t('Archive', 'Arquivar') : t('Reactivate', 'Reativar')}</button>
            </div>
          </article>;
        })}</div>
      </div>
    </>}
    {kind === 'time' && data && <>
      <section className="card stack">
        <h2>{t('My job site attendance', 'Minha presença na obra')}</h2>
        {open ? <>
          <p>{open.site_name || '—'} · {new Date(open.check_in).toLocaleString(locale)}</p>
          <div><button className="button" disabled={busy} onClick={() => action('checkout', {}, result => setNotice({ key: 'finished', value: result.hours }))}>{t('Finish work / Check out', 'Finalizar trabalho / Registrar saída')}</button></div>
        </> : <>
          <p>{t('Check in at the job site. Your browser will request your GPS location.', 'Registre sua entrada na obra. O navegador solicitará sua localização GPS.')}</p>
          <div><button className="button" disabled={busy} onClick={arrival}>{t('Arrived / Check in', 'Cheguei / Registrar entrada')}</button></div>
        </>}
      </section>
      <section className="card stack">
        <h2>{admin ? t('Team time entries', 'Pontos da equipe') : t('Recent time entries', 'Pontos recentes')}</h2>
        <label>{t('Search time entries', 'Buscar registros de ponto')}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <div className="table-scroll"><table>
          <thead><tr>{[
            t('Employee', 'Funcionário'), t('Job site', 'Obra'), t('Date', 'Data'), t('In', 'Entrada'), t('Out', 'Saída'),
            t('Hours', 'Horas'), t('Status', 'Status'), ...(admin ? [t('Correction', 'Correção')] : []),
          ].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{entries.filter(entry => [entry.employee_name, entry.site_name, entry.work_date].some(value => value?.toLowerCase().includes(searchTerm))).map(entry => <tr key={entry.id}>
            <td>{entry.employee_name}</td><td>{entry.site_name || '—'}</td><td>{date(entry.work_date)}</td>
            <td>{new Date(entry.check_in).toLocaleTimeString(locale)}</td><td>{entry.check_out ? new Date(entry.check_out).toLocaleTimeString(locale) : '—'}</td>
            <td>{entry.hours_worked == null ? '—' : number(entry.hours_worked)}</td>
            <td>{entry.status === 'OPEN' ? t('Open', 'Aberto') : t('Closed', 'Fechado')}</td>
            {admin && <td><button className="button secondary" disabled={entry.status !== 'CLOSED'} onClick={() => setAdjustment({ id: entry.id, hours_worked: entry.hours_worked || 0, reason: '' })}>{t('Adjust', 'Ajustar')}</button></td>}
          </tr>)}</tbody>
        </table></div>
      </section>
      {admin && adjustment && <form className="card stack" onSubmit={e => {
        e.preventDefault();
        action('adjust', { ...adjustment, hours_worked: Number(adjustment.hours_worked) }, () => {
          setAdjustment(null);
          setNotice({ key: 'adjusted' });
        });
      }}>
        <h2>{t('Correct hours', 'Corrigir horas')}</h2>
        <label>{t('Recognized hours', 'Horas reconhecidas')}<input type="number" min="0" max="24" step=".01" required value={adjustment.hours_worked} onChange={e => setAdjustment({ ...adjustment, hours_worked: e.target.value })} /></label>
        <label>{t('Reason for correction', 'Motivo da correção')}<textarea required minLength={5} value={adjustment.reason} onChange={e => setAdjustment({ ...adjustment, reason: e.target.value })} /></label>
        <div className="row"><button className="button" disabled={busy}>{t('Save correction', 'Salvar correção')}</button><button type="button" className="button secondary" onClick={() => setAdjustment(null)}>{t('Cancel', 'Cancelar')}</button></div>
      </form>}
    </>}
  </div>;
}
