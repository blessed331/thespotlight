import './globals.css';

export const metadata = { title: 'Qwik, powered by The Spotlight', description: 'Live multiplayer quiz games. Grab a ticket, join with a PIN, answer fast.' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#101827' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Sora:wght@700;800&family=Figtree:wght@400;500;600;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
