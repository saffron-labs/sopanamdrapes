'use client';

import { useEffect, useRef, useState } from 'react';

/** Product photo for the catalogue list. If the file is missing or blocked, shows the "No photo" tile instead of a broken image. */
export function ProductThumb({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // An image can fail before React hydrates, when onError is not attached yet: check once after mount.
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  if (!src || failed) return <i>No photo</i>;
  return <img ref={ref} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}
