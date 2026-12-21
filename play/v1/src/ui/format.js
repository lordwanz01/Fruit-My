// FRUIT MY V1 — number/time formatting helpers.
export function fmtCoins(n, short = false) {
  n = Math.floor(n);
  if (short || n >= 1e6) {
    if (n >= 1e9) return +(n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return +(n / 1e6).toFixed(2) + 'M';
    if (n >= 1e4 && short) return +(n / 1e3).toFixed(1) + 'K';
  }
  return n.toLocaleString('en-US');
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
export const fmtPct = p => p>0 && p<0.01 ? Number(p.toPrecision(4))+'%' : Number(p.toFixed(5))+'%';
export const fmtRate = n => n>=10000 ? fmtCoins(n,true) : +n.toFixed(3)+'';
