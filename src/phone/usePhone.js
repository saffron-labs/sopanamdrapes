import { useSyncExternalStore } from 'react';

const QUERY = '(max-width: 640px)';
const subscribe = (cb) => {
  const mq = matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/** True on phone-width screens; the app-style screens render instead of the desktop pages. */
export const usePhone = () => useSyncExternalStore(subscribe, () => matchMedia(QUERY).matches, () => false);
