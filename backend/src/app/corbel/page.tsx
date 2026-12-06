import { redirect } from 'next/navigation';

// The dashboard now lives at /admin.
export default function Corbel() { redirect('/admin'); }
