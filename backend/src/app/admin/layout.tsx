import type { ReactNode } from 'react';
import '@fontsource-variable/urbanist';
import './admin.css';

export const metadata = { title: 'Sopanam Admin' };

export default function AdminRoot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
