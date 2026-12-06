import type { ReactNode } from 'react';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource-variable/figtree';
import './admin.css';

export const metadata = { title: 'Sopanam Admin' };
export default function AdminRoot({ children }: { children: ReactNode }) { return children; }
