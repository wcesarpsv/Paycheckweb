'use client';

import { useEffect, useState } from 'react';
import { browserAuth, request } from '../../lib/browser-api';
import { LanguageSwitch, useLanguage } from '../language';
import ThemeSwitch from '../theme';
import AdminManager from './AdminManager';
import WorkManager from './WorkManager';
import Payroll from './Payroll';

export default function Dashboard() {
  const { t, message } = useLanguage();
  const [employee, setEmployee] = useState(null);
  const [status, setStatus] = useState('');
  const [section, setSection] = useState('overview');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState('');
  const [period, setPeriod] = useState({ start: '', end: '', preset: 'all' });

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
    ['overview', '▦', t('Dashboard', 'Painel')],
    ['employees', '♙', t('Employees', 'Funcionários'), true],
    ['sites', '⌂', t('Job Sites', 'Obras'), true],
    ['time', '◷', t('Time Entries', 'Registro de ponto')],
    ['payments', '＄', t('Payroll', 'Folha de pagamento'), true],
    ['reports', '▤', t('Reports', 'Relatórios'), true],
    ['settings', '⚙', t('Settings', 'Configurações')],
  ].filter(([, , , restricted]) => !restricted || admin);
  const reportSections = [
    ['employeeReport', t('Payroll by Employee', 'Folha por funcionário')],
    ['siteReport', t('Payroll by Job Site', 'Folha por obra')],
  ];
  const title = sections.find(([id]) => id === section)?.[2] || reportSections.find(([id]) => id === section)?.[1];
  const descriptions = {
    overview: t('Track labor costs and payroll across your workforce.', 'Acompanhe a folha e os custos de mão de obra da sua equipe.'),
    employees: t('Manage employee records, pay rates and access.', 'Gerencie cadastros, tarifas e acesso da equipe.'),
    sites: t('Manage project locations and review labor costs.', 'Gerencie as obras e acompanhe os custos de mão de obra.'),
    payments: t('Record hourly and daily payments and review the payroll ledger.', 'Registre pagamentos por hora e por diária e consulte o histórico.'),
    time: t('Review work hours and record attendance.', 'Acompanhe as horas trabalhadas e registre a presença.'),
  };

  return <main className="workspace" data-compact={compact}>
    <aside className="workspace-side" data-open={navigationOpen} id="dashboard-navigation" onKeyDown={event => {
      if (event.key === 'Escape') setNavigationOpen(false);
    }}>
      <div className="sidebar-brand">
        <a className="brand" href="/" aria-label="PaycheckRB"><span className="brand-mark" aria-hidden="true">P</span><span className="brand-name">Paycheck<b>RB</b></span></a>
        <button type="button" className="icon-button desktop-toggle" aria-pressed={compact} aria-label={t('Collapse sidebar', 'Recolher menu')} onClick={() => setCompact(!compact)}>{compact ? '›' : '‹'}</button>
      </div>
      {employee && <nav className="sidebar" aria-label={t('Main navigation', 'Navegação principal')}>
        {sections.map(([id, icon, label]) => <div key={id}>
          <button aria-label={label} title={compact ? label : undefined} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <span className="nav-icon" aria-hidden="true">{icon}</span><span className="nav-label">{label}</span>
          </button>
          {id === 'reports' && <div className="subnav">
            {reportSections.map(([route, label]) => <button key={route} aria-current={route === section ? 'page' : undefined} onClick={() => navigate(route)}>{label}</button>)}
          </div>}
        </div>)}
      </nav>}
      <div className="sidebar-footer"><span className="avatar">{employee?.name?.slice(0, 2).toUpperCase() || 'PR'}</span><span className="nav-label"><strong>{employee?.name || 'PaycheckRB'}</strong><small>{admin ? t('Administrator', 'Administrador') : t('Workspace', 'Área de trabalho')}</small></span></div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-header">
        <div className="row">
          <button type="button" className="button secondary mobile-nav" aria-expanded={navigationOpen} aria-controls="dashboard-navigation" onClick={() => setNavigationOpen(!navigationOpen)}>{t('Menu', 'Menu')}</button>
          <span className="workspace-context">PaycheckRB <span aria-hidden="true">/</span> {title}</span>
        </div>
        <div className="row header-actions"><LanguageSwitch /><ThemeSwitch />{employee && <button className="button secondary" onClick={logout}>{t('Sign out', 'Sair')}</button>}</div>
      </header>
      {navigationOpen && <button className="nav-backdrop" aria-label={t('Close menu', 'Fechar menu')} onClick={() => setNavigationOpen(false)} />}
      {!employee ? <div className="card" role={status ? 'alert' : 'status'}>
        {status ? message(status) : t('Checking access…', 'Verificando acesso…')}
        {status && <p><a href="/login">{t('Sign in', 'Entrar')}</a></p>}
      </div> : <section className="workspace-content stack">
        <div className="page-heading">
          <div><h1>{title}</h1>{descriptions[section] && <p className="muted">{descriptions[section]}</p>}</div>
          {admin && section === 'overview' && <button className="button" onClick={() => navigate('payments')}>+ {t('New payroll entry', 'Novo lançamento')}</button>}
        </div>
        {section === 'employees' && admin && <AdminManager kind="employees" actor={employee} onHistory={id => navigate('employeeReport', id)} />}
        {section === 'sites' && admin && <WorkManager key="sites" kind="sites" admin onHistory={id => navigate('siteReport', id)} />}
        {(section === 'time' || (!admin && section === 'overview')) && <WorkManager key="time" kind="time" admin={admin} actorId={employee.id} />}
        {admin && ['overview', 'payments', 'employeeReport', 'siteReport', 'reports'].includes(section) &&
          <Payroll key={section + selected} kind={section} period={period} setPeriod={setPeriod} selected={selected} navigate={navigate} />}
        {section === 'settings' && <div className="stack">
          <div className="card row"><span>{t('Language', 'Idioma')}</span><LanguageSwitch /></div>
          {admin && <AdminManager kind="roles" actor={employee} />}
        </div>}
      </section>}
    </div>
  </main>;
}
