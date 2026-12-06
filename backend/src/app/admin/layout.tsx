import type { ReactNode } from 'react';
import '@fontsource-variable/urbanist';
import './admin.css';

export const metadata = { title: 'Sopanam Admin' };

// Applies the saved theme/palette before first paint so there is no flash.
const THEME_BOOT = `try{var r=document.getElementById('cb-root'),t=localStorage.getItem('sd-admin-theme'),p=localStorage.getItem('sd-admin-palette');if(t==='dark'||t==='light')r.dataset.theme=t;else if(matchMedia('(prefers-color-scheme: dark)').matches)r.dataset.theme='dark';if(p==='mono'||p==='pastel'||p==='ocean'||p==='sage')r.dataset.palette=p}catch(e){}`;

export default function AdminRoot({ children }: { children: ReactNode }) {
  return (
    <div id="cb-root" className="cb" data-theme="light" data-palette="mono" suppressHydrationWarning>
      <div className="cb-mesh" aria-hidden="true"><i /><i /><i /></div>
      {children}
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
    </div>
  );
}
