const STEPS = ['Saree', 'Accessories', 'Bag', 'Checkout'];

/** Progress steps: saree -> ornaments -> bag -> checkout. */
export function Journey({ at }) {
  return (
    <ol className="sd-journey" aria-label="Your progress">
      {STEPS.map((name, i) => (
        <li key={name} className={i < at ? 'done' : i === at ? 'now' : undefined} aria-current={i === at ? 'step' : undefined}>
          <span aria-hidden="true">{i < at ? '✓' : i + 1}</span>
          {name}
        </li>
      ))}
    </ol>
  );
}
