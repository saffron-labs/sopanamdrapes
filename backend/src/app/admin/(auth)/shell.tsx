'use client';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { ADMIN_SLIDES } from '../slides';

const Mark = () => (
  <svg width="30" height="30" viewBox="0 0 34 34" fill="none" aria-hidden="true"><path d="M3 31h28M7 31V23h6M13 23v-8h6M19 15V7h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function Slider({ images, interval = 4500 }: { images: string[]; interval?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (images.length < 2) return;
    const t = setInterval(() => setI((n) => (n === images.length - 1 ? 0 : n + 1)), interval);
    return () => clearInterval(t);
  }, [images, interval]);
  return (
    <div className="slider">
      <AnimatePresence initial={false}>
        <motion.img key={i} src={images[i]} alt="" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: 0.8, ease: 'easeInOut' }} />
      </AnimatePresence>
      {images.length > 1 && <div className="dots">
        {images.map((_, n) => (
          <button key={n} type="button" aria-label={`Show photo ${n + 1}`} aria-current={n === i} onClick={() => setI(n)} />
        ))}
      </div>}
    </div>
  );
}

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const has = ADMIN_SLIDES.length > 0;
  return (
    <MotionConfig reducedMotion="user">
      <div className="authwrap">
        <motion.div className="authframe" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
          <aside className="authart">
            {has ? <Slider images={ADMIN_SLIDES} /> : (
              <div className="authfallback">
                <h2>Steps to a finer look</h2>
                <p>Orders, sarees and customers, all in one place.</p>
              </div>
            )}
            <div className="brand"><Mark /><div><b>Sopanam Drapes</b><small>Store admin</small></div></div>
          </aside>
          <div className="authpane">
            <div className="authcard">
              <h1>{title}</h1>
              <p className="sub">{sub}</p>
              {children}
            </div>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
