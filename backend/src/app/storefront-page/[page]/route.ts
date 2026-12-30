import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/db/client';
import { getLiveSite } from '@/lib/site-content';
import { withPageMeta, type ProductMeta } from '@/lib/storefront-meta';
import { shareProduct } from '@/services/catalogue';
import { STOREFRONT_SHELL } from '@/generated/storefront-shell';

export const dynamic = 'force-dynamic';

/**
 * Serves the storefront's app shell for '/' and each page address (next.config rewrites them here) with that page's
 * title, description and share image already in the HTML, so WhatsApp, Facebook and Google show what the owner set on
 * /admin/content (link previews never run JavaScript). The live content is inlined too, so the page needs no extra
 * request before it draws. If anything fails, the plain shell is served and the site still works.
 */

let diskShell: string | undefined;
async function shell(origin: string): Promise<string> {
  if (STOREFRONT_SHELL) return STOREFRONT_SHELL;
  if (diskShell) return diskShell;
  try { diskShell = await fs.readFile(path.join(process.cwd(), 'public', 'index.html'), 'utf8'); return diskShell; } catch { /* not on disk (serverless) */ }
  const res = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`shell ${res.status}`);
  diskShell = await res.text();
  return diskShell;
}

export async function GET(req: Request, { params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const { origin, searchParams } = new URL(req.url);
  const html = await shell(origin).catch(() => '');
  if (!html) return Response.redirect(`${origin}/index.html`, 302);
  try {
    // A saree or accessory shared on WhatsApp shows its own name, price and photo.
    const id = searchParams.get('id') ?? '';
    const [content, product] = await Promise.all([
      getLiveSite(db()),
      page === 'saree.html' || page === 'accessory.html' ? shareProduct(db(), id).catch((): ProductMeta | null => null) : null,
    ]);
    return new Response(withPageMeta(html, content, page, origin, product), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120' } });
  } catch (e) {
    console.error('[storefront page] content unavailable, serving the plain shell', e);
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
}
