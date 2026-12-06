const W = 600;
const H = 150;

/** Daily visitors drawn as steps, matching the sales chart on the dashboard. */
export function Steps({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  const w = W / Math.max(1, values.length);
  const y = (v: number) => H - 6 - (v / max) * (H - 26);
  let line = '';
  values.forEach((v, i) => { line += `${i === 0 ? 'M' : 'L'}${(i * w).toFixed(1)},${y(v).toFixed(1)} L${((i + 1) * w).toFixed(1)},${y(v).toFixed(1)} `; });
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs><linearGradient id="zari2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: "var(--cb-primary)" }} stopOpacity=".22" /><stop offset="1" style={{ stopColor: "var(--cb-primary)" }} stopOpacity=".03" /></linearGradient></defs>
      <line className="base" x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} />
      <g className="reveal"><path d={`${line}L${W},${H} L0,${H} Z`} fill="url(#zari2)" /><path className="line" d={line} /></g>
    </svg>
  );
}
