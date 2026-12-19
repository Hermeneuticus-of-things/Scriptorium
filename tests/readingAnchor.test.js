import { describe, expect, it, vi } from 'vitest';
import { captureReadingAnchor, restoreReadingAnchor } from '../src/editor/readingAnchor.js';

function fixture() {
  const host = {
    parentElement: null,
    scrollTop: 140,
    clientTop: 2,
    clientHeight: 100,
    scrollHeight: 600,
    getBoundingClientRect: () => ({ top: 10 }),
    ownerDocument: { defaultView: { getComputedStyle: () => ({ overflowY: 'auto' }) } },
    contains: (x) => x.parentElement === host,
  };
  const dom = { parentElement: host, children: [] };
  const layout = (y, height = 60) => ({
    parentElement: dom,
    getBoundingClientRect() { return { top: y - host.scrollTop, bottom: y + height - host.scrollTop }; },
  });
  const a = layout(40), b = layout(145), c = layout(205);
  dom.children.push(a, b, c);
  const view = {
    dom,
    posAtDOM: vi.fn(() => 21),
    nodeDOM: vi.fn(),
    focus: vi.fn(),
    state: { doc: { resolve: () => ({ depth: 1, before: () => 20 }), content: { size: 60 } } },
  };
  return { host, view, dom, a, b, c, layout };
}

describe('reading position on external updates', () => {
  it('uses the first visible block and moves scroll by the height of content inserted above it', () => {
    const { host, view, dom, b, layout } = fixture();
    const snapshot = captureReadingAnchor(view);
    expect(snapshot.block).toBe(b);
    expect(snapshot.pos).toBe(20);
    const replacementBlock = layout(200);
    b.parentElement = null;
    dom.children[1] = replacementBlock;
    const map = vi.fn(() => 38);
    view.nodeDOM.mockReturnValue(replacementBlock);
    expect(restoreReadingAnchor(view, snapshot, { map })).toBe(true);
    expect(map).toHaveBeenCalledWith(20, 1);
    expect(host.scrollTop).toBe(195);
    expect(view.focus).not.toHaveBeenCalled();
  });

  it('restores an existing block after a wrapped title and does not anchor at the document start', () => {
    const { host, view, b } = fixture();
    const snapshot = captureReadingAnchor(view);
    b.getBoundingClientRect = () => ({ top: 173 - host.scrollTop });
    expect(restoreReadingAnchor(view, snapshot)).toBe(true);
    expect(host.scrollTop).toBe(168);
    host.scrollTop = 0;
    expect(captureReadingAnchor(view)).toBeNull();
    expect(view.focus).not.toHaveBeenCalled();
  });

  it('rejects a stale snapshot after opening another editor surface', () => {
    const { host, view } = fixture();
    const snapshot = captureReadingAnchor(view);
    const other = fixture().view;
    expect(restoreReadingAnchor(other, snapshot)).toBe(false);
    expect(host.scrollTop).toBe(140);
    expect(other.focus).not.toHaveBeenCalled();
  });
});
