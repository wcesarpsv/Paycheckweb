'use client';

import { useEffect, useState } from 'react';
import { useLanguage } from './language';

export default function ThemeSwitch() {
  const { t } = useLanguage();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const preference = localStorage.getItem('paycheck-theme') === 'dark';
    setDark(preference);
    document.documentElement.dataset.theme = preference ? 'dark' : 'light';
  }, []);

  return <button type="button" className="icon-button" aria-label={t('Dark mode', 'Modo escuro')} aria-pressed={dark} onClick={() => {
    localStorage.setItem('paycheck-theme', dark ? 'light' : 'dark');
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    setDark(!dark);
  }}><span aria-hidden="true">{dark ? '☀' : '☾'}</span></button>;
}
