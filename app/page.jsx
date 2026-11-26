'use client';

import Link from 'next/link';
import { LanguageSwitch, useLanguage } from './language';

import ThemeSwitch from './theme';

export default function Home() {
  const { t } = useLanguage();
  return <main>
    <header className="app-header">
      <Link href="/" className="brand">Paycheck<span>RB</span></Link>
      <div className="row header-actions"><LanguageSwitch /><ThemeSwitch /></div>
    </header>
    <section className="card stack" style={{ maxWidth: 900, margin: 'clamp(1rem, 8vh, 5rem) auto' }}>
      <h1>{t('Payroll and workforce management', 'Gestão de equipe e folha de pagamento')}</h1>
      <p>{t('Manage employees, record hours and daily work, and track labour costs across job sites.', 'Gerencie funcionários, registre horas e diárias e acompanhe custos de mão de obra por obra.')}</p>
      <div className="row">
        <Link className="button" href="/login">{t('Sign in', 'Entrar')}</Link>
        <Link className="button secondary" href="/demo">{t('Open demo', 'Abrir demonstração')}</Link>
      </div>
    </section>
  </main>;
}
