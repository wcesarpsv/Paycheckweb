import { LanguageProvider } from './language';
import './styles.css';

export const metadata = { title: 'PaycheckRB', description: 'Payroll and workforce management' };

export default function RootLayout({ children }) {
  return <html lang="en"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
