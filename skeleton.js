/* ---------- the outline shown while the app opens ----------
   Remembers where the dashboard's boxes and lines of text are and what colours
   they have, never what they say. The desktop app keeps it in its data folder and
   skeleton.html draws it the next time, before the real page is ready. */
const SKELETON_MAX = 700;
let skeletonTimer = 0;

function queueSkeleton() {
  if (!window.goalAPI || !window.goalAPI.setSkeleton) return;
  clearTimeout(skeletonTimer);
  skeletonTimer = setTimeout(() => requestIdleCallback(sendSkeleton, { timeout: 2000 }), 2000);
}

function sendSkeleton() {
  // only the plain dashboard at the size the app opens at
  if (currentPage !== 'dashboard' || dashEditing || panelPart || document.hidden) return;
  if (innerWidth !== screen.width || innerHeight < screen.height - 1) return;
  if ($('#page-dashboard').scrollTop) return;
  window.goalAPI.setSkeleton(JSON.stringify(takeSkeleton()));
}

function takeSkeleton() {
  const boxes = [], seen = /rgba\(0, 0, 0, 0\)|transparent/;
  const roots = [$('.weekly-bar-wrap'), ...$('#page-dashboard').children, $('.dock')];
  const range = document.createRange();
  const add = (r, clip, more) => {
    const x = Math.max(r.left, clip.left), y = Math.max(r.top, clip.top);
    const w = Math.min(r.right, clip.right) - x, h = Math.min(r.bottom, clip.bottom) - y;
    if (w >= 3 && h >= 3 && boxes.length < SKELETON_MAX) boxes.push({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), ...more });
  };
  const walk = (node, clip) => {
    const r = node.getBoundingClientRect();
    if (!r.width || !r.height || r.top > innerHeight || r.bottom < 0) return;
    const c = getComputedStyle(node);
    if (c.visibility === 'hidden' || Number(c.opacity) < 0.1) return;
    // a gradient counts as its first colour
    const fill = seen.test(c.backgroundColor)
      ? (c.backgroundImage.startsWith('url') ? '' : (c.backgroundImage.match(/(?:rgba?|oklab|oklch|color)\([^()]*\)/) || [''])[0])
      : c.backgroundColor;
    const edge = parseFloat(c.borderTopWidth) && !seen.test(c.borderTopColor) ? `${c.borderTopWidth} solid ${c.borderTopColor}` : '';
    if ((fill || edge) && c.backgroundClip !== 'text' && r.width > 40 && r.height > 18) add(r, clip, { c: fill, e: edge, r: c.borderTopLeftRadius });
    const cuts = c.overflowY !== 'visible' || c.overflowX !== 'visible';
    const inner = !cuts ? clip : {
      left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top),
      right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom)
    };
    node.childNodes.forEach((kid) => {
      if (kid.nodeType === 1 && kid.tagName !== 'svg' && kid.tagName !== 'CANVAS') walk(kid, inner);
      else if (kid.nodeType === 3 && kid.nodeValue.trim()) {
        range.selectNodeContents(kid);
        for (const line of range.getClientRects()) {
          const h = line.height * 0.5, top = line.top + (line.height - h) / 2;
          add({ left: line.left, right: line.right, top, bottom: top + h }, inner, { t: c.color });
        }
      }
    });
  };
  roots.forEach((n) => n && walk(n, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }));
  return { w: innerWidth, h: innerHeight, ground: getComputedStyle(document.body).backgroundColor, boxes };
}
