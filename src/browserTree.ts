const MARK_DOWN = '0,1 8,1 4,8';
const MARK_RIGHT = '1,0 8,4 1,8';

/** Collapse or expand one indented membership row (9.2.20.2.2). */
export function toggleBrowserBranch(row: Element): void {
  const path = row.getAttribute('data-path') ?? '';
  const next = !row.classList.contains('sysml-browser-collapsed');
  row.classList.toggle('sysml-browser-collapsed', next);
  row.querySelector('.sysml-browser-mark')?.setAttribute('points', next ? MARK_RIGHT : MARK_DOWN);
  const root = row.closest('.sysml-browser');
  if (!root) {
    return;
  }
  for (const other of Array.from(root.querySelectorAll('.sysml-browser-row'))) {
    const otherPath = other.getAttribute('data-path') ?? '';
    if (!otherPath.startsWith(`${path}/`)) {
      continue;
    }
    if (other instanceof SVGElement) {
      other.style.display = next ? 'none' : '';
    }
    if (!next) {
      other.classList.remove('sysml-browser-collapsed');
      other.querySelector('.sysml-browser-mark')?.setAttribute('points', MARK_DOWN);
    }
  }
}
