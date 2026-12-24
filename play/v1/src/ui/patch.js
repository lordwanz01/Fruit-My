// Update live HTML from `was` to `now` without replacing any element: only texts and
// attributes that differ are written, so buttons keep their handlers and a tap or scroll
// in progress. Returns false, having changed nothing, when the elements differ.
const parse = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };

export function patchHtml(live, was, now) {
  const todo = [];
  const walk = (l, a, b) => {
    const L = l.childNodes, A = a.childNodes, B = b.childNodes;
    if (A.length !== B.length || L.length !== A.length) return false;
    for (let i = 0; i < A.length; i++) {
      const x = L[i], p = A[i], q = B[i];
      if (p.nodeName !== q.nodeName || x.nodeName !== p.nodeName) return false;
      if (p.nodeType !== 1) { if (p.data !== q.data) todo.push(() => { x.data = q.data; }); continue; }
      if (p.id !== q.id) return false;
      for (const n of new Set([...p.getAttributeNames(), ...q.getAttributeNames()])) {
        const v = q.getAttribute(n);
        if (p.getAttribute(n) !== v) todo.push(() => v === null ? x.removeAttribute(n) : x.setAttribute(n, v));
      }
      if (!walk(x, p, q)) return false;
    }
    return true;
  };
  if (!walk(live, parse(was), parse(now))) return false;
  todo.forEach(f => f());
  return true;
}
