'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  '/admin/intelligence': <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" />,
  '/admin': <path d="M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6V11h-6v9Zm0-16v4h6V4h-6Z" />,
  '/admin/orders': <path d="M6 7h12l-1 13H7L6 7Zm3 0a3 3 0 0 1 6 0" />,
  '/admin/catalog': <path d="M3 12 12 3h8v8l-9 9-8-8Zm13-4h.01" />,
  '/admin/customers': <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-15a3 3 0 0 1 0 6m2 4c2.3.6 4 2.6 4 5" />,
  '/admin/promos': <path d="M19 5 5 19M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm9 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />,
  '/admin/settings': <path d="M4 7h10m4 0h2M4 17h2m4 0h10M14 4v6m-4 4v6" />,
  '/admin/team': <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4" />,
  '/admin/audit': <path d="M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
};

export function Nav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  return <nav className="nav">{links.map((l) => {
    const on = l.href === '/admin' ? path === '/admin' : path.startsWith(l.href);
    return (
      <Link key={l.href} href={l.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[l.href]}</svg>
        {l.label}
      </Link>
    );
  })}</nav>;
}
