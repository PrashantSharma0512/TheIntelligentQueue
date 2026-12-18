import type { Metadata } from 'next';
import { Navbar } from '@/shared/ui/Navbar';
import './globals.css';

export const metadata: Metadata = {
  title: 'The Intelligent Queue — Diagnostic Centre Operations',
  description: 'Fair, transparent, and predictable patient queue management',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col overflow-x-clip">
        <Navbar />
        <main className="flex-1 min-w-0">{children}</main>
      </body>
    </html>
  );
}
