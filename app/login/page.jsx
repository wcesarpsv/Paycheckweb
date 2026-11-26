'use client';

import { useState } from 'react';
import { browserAuth, request } from '../../lib/browser-api';
import { LanguageSwitch, useLanguage } from '../language';

import ThemeSwitch from '../theme';

export default function Login() {
  const { t, message } = useLanguage();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData(e.currentTarget);
      const auth = browserAuth();
      const { error } = await auth.signInWithPassword({ email: form.get('email'), password: form.get('password') });
      if (error) {
        setError('credentials');
        return;
      }
      try {
        await request('/api/me');
      } catch (error) {
        await auth.signOut();
        throw error;
      }
      window.location.assign('/dashboard');
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main>
    <header className="app-header"><a href="/" className="brand">Paycheck<span>RB</span></a><div className="row header-actions"><LanguageSwitch /><ThemeSwitch /></div></header>
    <section className="card stack" style={{ maxWidth: 440, margin: 'clamp(1rem, 8vh, 5rem) auto' }}>
      <h1>{t('Sign in', 'Entrar')}</h1>
      <form onSubmit={submit} className="stack">
        <label>{t('Email', 'E-mail')}<input name="email" type="email" required autoComplete="username" /></label>
        <label>{t('Password', 'Senha')}<input name="password" type="password" required autoComplete="current-password" /></label>
        {error && <p role="alert" className="error">{error === 'credentials' ? t('Invalid email or password.', 'E-mail ou senha inválidos.') : message(error)}</p>}
        <button className="button" disabled={busy}>{busy ? t('Signing in…', 'Entrando…') : t('Sign in', 'Entrar')}</button>
      </form>
      <p className="muted">{t('Your administrator creates your account.', 'Seu administrador cadastra sua conta.')}</p>
    </section>
  </main>;
}
