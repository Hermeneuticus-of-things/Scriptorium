// Read-only viewport capture. External transactions already map the ProseMirror selection;
// keep the reading block in view without focusing a different pane or moving its selection.
function scrollHost(dom) {
  for (let el = dom?.parentElement; el; el = el.parentElement) {
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const style = el.ownerDocument?.defaultView?.getComputedStyle(el);
    if (style && /^(?:auto|scroll|overlay)$/.test(style.overflowY)) return el;
  }
  return null;
}

function visibleBlock(dom, top, bottom) {
  const blocks = dom.children;
  let lo = 0, hi = blocks.length;
  // Direct ProseMirror blocks are laid out in vertical document order.
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (blocks[mid].getBoundingClientRect().bottom <= top) lo = mid + 1;
    else hi = mid;
  }
  const block = blocks[lo];
  return block && block.getBoundingClientRect().top < bottom ? block : null;
}

export function captureReadingAnchor(view) {
  const dom = view?.dom, host = scrollHost(dom);
  // A reader at the start should see the renamed title rather than hiding it.
  if (!host || host.scrollTop <= 1) return null;
  const rect = host.getBoundingClientRect();
  const top = rect.top + host.clientTop;
  const block = visibleBlock(dom, top, top + host.clientHeight);
  if (!block) return null;
  let pos = null;
  try {
    const inside = view.state.doc.resolve(view.posAtDOM(block, 0));
    // posAtDOM can report the position inside a textblock; anchor its outer boundary.
    pos = inside.depth ? inside.before(1) : inside.pos;
  } catch { /* title-only changes can still use the same DOM node */ }
  return { host, dom, block, pos, top: block.getBoundingClientRect().top - top };
}

export function restoreReadingAnchor(view, anchor, mapping) {
  if (!anchor || view?.dom !== anchor.dom || !anchor.host.contains(anchor.dom)) return false;
  const { host, dom, pos, top } = anchor;
  let block = anchor.block.parentElement === dom ? anchor.block : null;
  if (mapping && Number.isInteger(pos)) {
    const mapped = mapping.map(pos, 1);
    const at = view.nodeDOM(mapped);
    if (at?.parentElement === dom) block = at;
    else if (!block) {
      // If the original block was deleted, use the nearest surviving block at the mapped position.
      const size = view.state.doc.content.size;
      const inside = view.state.doc.resolve(Math.max(0, Math.min(mapped, size)));
      const near = view.nodeDOM(inside.depth ? inside.before(1) : inside.nodeAfter ? inside.pos : Math.max(0, inside.pos - (inside.nodeBefore?.nodeSize ?? 0)));
      if (near?.parentElement === dom) block = near;
    }
  }
  if (!block) return false;
  const current = block.getBoundingClientRect().top - host.getBoundingClientRect().top - host.clientTop;
  if (Math.abs(current - top) > 0.5) host.scrollTop += current - top;
  return true;
}

