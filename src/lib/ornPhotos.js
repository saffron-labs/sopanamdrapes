import { useEffect, useState } from 'react';
import { ornUploads } from '../data/catalog';

/** What the "worn" photo shows, by accessory type. Same wording as the admin's photo slots. */
const WORN_LABEL = {
  necklace: 'Worn on the neck',
  bangles: 'On a hand',
  earrings: 'Worn on the ear',
  ring: 'On a finger',
  anklet: 'On an ankle',
  bracelet: 'On a wrist',
  waistband: 'On the waist',
};

const url = (id, key) => `img/orn/${id}${key ? `-${key}` : ''}.jpg`;

const probed = new Map();
/** Resolves true if the image file exists and decodes. Cached, so each file is asked for once. */
function exists(src) {
  if (!probed.has(src)) {
    probed.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = src;
      })
    );
  }
  return probed.get(src);
}

/**
 * The photos of one accessory, in order: the owner's uploads if there are any. Otherwise the bundled product photo, then "worn" and "close-up"
 * (img/orn/<id>-worn.jpg and <id>-close.jpg) once those files exist.
 * Until a real close-up exists, a zoomed crop of the product photo stands in as "Detail".
 */
export function useOrnPhotos(o) {
  const [found, setFound] = useState({ worn: false, close: false });
  const own = ornUploads(o.id);
  const uploaded = own.length > 0;

  useEffect(() => {
    let live = true;
    setFound({ worn: false, close: false });
    if (uploaded) return undefined;
    Promise.all([exists(url(o.id, 'worn')), exists(url(o.id, 'close'))]).then(([worn, close]) => live && setFound({ worn, close }));
    return () => {
      live = false;
    };
  }, [o.id, uploaded]);

  if (uploaded) return own.map((src, i) => ({ key: i ? `photo-${i + 1}` : 'product', label: i ? `Photo ${i + 1}` : 'Product photo', src, thumb: src }));

  const views = [{ key: 'product', label: 'Product photo', src: url(o.id, ''), thumb: url(o.id, 's') }];
  if (found.worn) views.push({ key: 'worn', label: WORN_LABEL[o.slot] || 'Worn', src: url(o.id, 'worn') });
  if (found.close) views.push({ key: 'close', label: 'Close-up', src: url(o.id, 'close') });
  else views.push({ key: 'detail', label: 'Detail', src: url(o.id, ''), zoom: true });
  return views;
}

export const accessoryLink = (id) => `/accessory.html?id=${id}`;
