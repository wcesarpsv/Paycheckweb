'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const Language = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState('en');
  useEffect(() => {
    if (localStorage.getItem('paycheck-language') === 'pt') setLanguage('pt');
  }, []);
  useEffect(() => {
    document.documentElement.lang = language === 'pt' ? 'pt-BR' : 'en';
  }, [language]);
  return <Language.Provider value={{ language, setLanguage: value => {
    localStorage.setItem('paycheck-language', value);
    setLanguage(value);
  } }}>{children}</Language.Provider>;
}

export function LanguageSwitch() {
  const { language, setLanguage, t } = useLanguage();
  return <select aria-label={t('Language', 'Idioma')} value={language} onChange={e => setLanguage(e.target.value)}>
    <option value="en">English</option>
    <option value="pt">Português (Brasil)</option>
  </select>;
}

export function useLanguage() {
  const { language, setLanguage } = useContext(Language);
  const locale = language === 'pt' ? 'pt-BR' : 'en-CA';
  const t = (en, pt) => language === 'pt' ? pt : en;
  const errors = {
    session: t('Sign in again to continue.', 'Entre novamente para continuar.'),
    unauthorized: t('Your account does not have active access.', 'Sua conta não tem acesso ativo.'),
    forbidden: t('Administrator access required.', 'Acesso exclusivo de administrador.'),
    invalidDates: t('Enter a valid date range.', 'Informe um intervalo de datas válido.'),
    invalid_drywall: t('Check the drywall dimensions, quantities and rates.', 'Confira as dimensões, as quantidades e as tarifas do drywall.'),
    invalidEntry: t('Check the date, quantity and rate.', 'Confira a data, a quantidade e a tarifa.'),
    invalidEmployee: t('Check the employee details and permissions.', 'Confira os dados e as permissões do funcionário.'),
    invalidRole: t('Check the classification details.', 'Confira os dados da classificação.'),
    accountCreateFailed: t('The login could not be created. Check whether the email is already registered.', 'Não foi possível criar o login. Confira se o e-mail já está cadastrado.'),
    employee_unavailable: t('This employee is no longer active.', 'Este funcionário não está mais ativo.'),
    site_unavailable: t('This job site is no longer active.', 'Esta obra não está mais ativa.'),
    gpsAccuracy: t('Location is inaccurate. Enable high-accuracy GPS and try again.', 'Localização imprecisa. Ative o GPS de alta precisão e tente novamente.'),
    alreadyOpen: t('Check out before starting another shift.', 'Finalize o registro aberto antes de iniciar outro.'),
    outsideSite: t('Your location is outside the permitted area of every active job site.', 'Sua localização está fora da área permitida das obras ativas.'),
    noOpen: t('There is no open time entry.', 'Nenhum registro de ponto está aberto.'),
    correctionReason: t('Enter a reason for the correction.', 'Informe o motivo da correção.'),
    entry_conflict: t('This submission was already used with different details. Check payroll history before retrying.', 'Este envio já foi usado com outros dados. Confira o histórico antes de tentar novamente.'),
  };
  return {
    language, setLanguage, locale, t,
    message: code => errors[code] || t('The operation could not be completed.', 'Não foi possível concluir a operação.'),
    money: value => new Intl.NumberFormat(locale, { style: 'currency', currency: 'CAD', currencyDisplay: 'code' }).format(Number(value)),
    number: value => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(value)),
    date: value => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value)),
    method: value => value === 'daily' ? t('Daily', 'Por diária') : t('Hourly', 'Por hora'),
  };
}
