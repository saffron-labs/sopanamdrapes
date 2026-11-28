/** localStorage / sessionStorage that never throws (private mode, blocked storage). */
export function readJson(key, fallback, store = 'local') {
  try {
    const raw = (store === 'session' ? sessionStorage : localStorage).getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(key, value, store = 'local') {
  try {
    (store === 'session' ? sessionStorage : localStorage).setItem(key, JSON.stringify(value));
  } catch {
    // storage blocked: the value just won't persist
  }
}

export function readString(key, store = 'local') {
  try {
    return (store === 'session' ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}

export function writeString(key, value, store = 'local') {
  try {
    (store === 'session' ? sessionStorage : localStorage).setItem(key, value);
  } catch {
    // storage blocked
  }
}
