import { redirect } from 'next/navigation';

// The dashboard now lives in the Corbel design at /corbel.
export default function AdminHome() { redirect('/corbel'); }
