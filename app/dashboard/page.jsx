'use client';

import { useEffect, useState } from 'react';
import { browserAuth, request } from '../../lib/browser-api';
import { LanguageSwitch, useLanguage } from '../language';
import AdminManager from './AdminManager';
import WorkManager from './WorkManager';
import Payroll from './Payroll';

export default function Dashboard() {
  const { t, message } = useLanguage();
  const [employee, setEmployee] = useState(null);
  const [status, setStatus] = useState('');
  const [section, setSection] = useState('overview');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [period, setPeriod] = useState({ start: '', end: '' });

  useEffect(() => {
    let current = true;
    request('/api/me').then(result => {
      if (current) setEmployee(result.employee);
    }).catch(error => {
      if (!current) return;
      if (error.message === 'session') window.location.replace('/login');
      else setStatus(error.message);
    });
    return () => { current = false; };
  }, []);

  async function logout() {
    await browserAuth().signOut();
    window.location.replace('/login');
  }

  function navigate(id, filter = '') {
    setSelected(filter);
    setSection(id);
    setNavigationOpen(false);
  }

  const admin = employee?.is_admin;
  const sections = [
    ['overview', t('Dashboard', 'Painel')],
    ['employees', t('Employees', 'Funcionários'), true],
    ['sites', t('Job Sites', 'Obras'), true],
    ['payments', t('Payroll Entries', 'Lançamentos de folha'), true],
    ['employeeReport', t('Payroll by Employee', 'Folha por funcionário'), true],
    ['siteReport', t('Payroll by Job Site', 'Folha por obra'), true],
    ['reports', t('Reports', 'Relatórios'), true],
    ['time', t('Time Clock', 'Registro de ponto')],
    ['settings', t('Settings', 'Configurações')],
  ].filter(([, , restricted]) => !restricted || admin);

  return <main>
    <header className="app-header">
      <a className="brand" href="/">Paycheck<span>RB</span></a>
      <div className="row">
        <LanguageSwitch />
        {employee && <><span>{employee.name}</span><button className="button secondary" onClick={logout}>{t('Sign out', 'Sair')}</button></>}
      </div>
    </header>
    {!employee ? <div className="card" role={status ? 'alert' : 'status'}>
      {status ? message(status) : t('Checking access…', 'Verificando acesso…')}
      {status && <p><a href="/login">{t('Sign in', 'Entrar')}</a></p>}
    </div> : <div className="shell">
      <button className="button secondary mobile-nav" aria-expanded={navigationOpen} aria-controls="dashboard-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>
        {t('Menu', 'Menu')}
      </button>
      <nav className="card sidebar" id="dashboard-navigation" data-open={navigationOpen} aria-label={t('Main navigation', 'Navegação principal')}>
        {sections.map(([id, label]) => <button key={id} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}>{label}</button>)}
      </nav>
      <section className="stack">
        <h1>{sections.find(([id]) => section === id)?.[1]}</h1>
        {section === 'employees' && admin && <AdminManager kind="employees" actor={employee} onHistory={id => navigate('employeeReport', id)} />}
        {section === 'sites' && admin && <WorkManager key="sites" kind="sites" admin onHistory={id => navigate('siteReport', id)} />}
        {(section === 'time' || (!admin && section === 'overview')) && <WorkManager key="time" kind="time" admin={admin} actorId={employee.id} />}
        {admin && ['overview', 'payments', 'employeeReport', 'siteReport', 'reports'].includes(section) &&
          <Payroll key={section + selected} kind={section} period={period} setPeriod={setPeriod} selected={selected} navigate={navigate} />}
        {section === 'settings' && <div className="stack">
          <div className="card row"><span>{t('Language', 'Idioma')}</span><LanguageSwitch /></div>
          {admin && <AdminManager kind="roles" actor={employee} />}
        </div>}
      </section>
    </div>}
  </main>;
}
