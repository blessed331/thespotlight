import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import './globals.css';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display', weight: ['700', '800'] });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata = { title: 'The Spotlight Trivia', description: 'Live team trivia. Join with a PIN.' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0A1633' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable}`}>{children}</body>
    </html>
  );
}
