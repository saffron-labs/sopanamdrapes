import { useInView } from '../lib/motion';

/**
 * A heading whose words rise in one after another when it scrolls into view.
 * The words stay plain text with spaces between them, so the heading reads and
 * wraps exactly as before (and with reduced motion, nothing moves).
 */
export function RevealHeading({ as: Tag = 'h2', children, className, ...rest }) {
  const [ref, inView] = useInView();
  const words = String(children).split(' ');
  return (
    <Tag ref={ref} className={['sd-words', inView && 'is-in', className].filter(Boolean).join(' ')} {...rest}>
      {words.map((w, i) => (
        <span key={i}>
          {i > 0 && ' '}
          <span className="sd-word" style={{ '--i': i }}>
            {w}
          </span>
        </span>
      ))}
    </Tag>
  );
}
