import type { ReactNode } from 'react';
import '@fontsource-variable/urbanist';
import './corbel.css';

export const metadata = { title: 'Corbel dashboard (reference)', robots: { index: false, follow: false } };
export default function CorbelLayout({ children }: { children: ReactNode }) { return children; }
