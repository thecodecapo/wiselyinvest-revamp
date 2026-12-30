export const inr = (n: number) =>
  '₹' + Math.round(n).toLocaleString('en-IN');
export const pct = (n: number) => `${n}%`;
export const yrs = (n: number) => `${n} ${n === 1 ? 'yr' : 'yrs'}`;

type Fmt = Record<string, (v: number) => string>;
type Out = Record<string, string | number>;

/** Wires range inputs inside `root` to a compute function and writes results to [data-out] elements. */
export function bindCalc(rootSel: string, fmt: Fmt, compute: (v: Record<string, number>) => Out) {
  const root = document.querySelector<HTMLElement>(rootSel);
  if (!root) return;
  const inputs = [...root.querySelectorAll<HTMLInputElement>('input[type=range]')];
  const run = () => {
    const vals: Record<string, number> = {};
    for (const i of inputs) {
      vals[i.id] = Number(i.value);
      const o = root.querySelector(`output[data-for="${i.id}"]`);
      if (o) o.textContent = fmt[i.id] ? fmt[i.id](vals[i.id]) : i.value;
    }
    const res = compute(vals);
    for (const [k, v] of Object.entries(res)) {
      const el = root.querySelector<HTMLElement>(`[data-out="${k}"]`);
      if (!el) continue;
      if (k === 'bar') el.style.width = `${v}%`;
      else el.textContent = String(v);
    }
  };
  inputs.forEach((i) => i.addEventListener('input', run));
  run();
}
