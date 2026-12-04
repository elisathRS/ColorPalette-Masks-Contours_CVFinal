// Library list with delete → Undo (HIG: no alert for common, undoable actions). Keyboard first; focus is never lost.
export function createLibrary({ list, toast, status, items, toastMs = 6000 }) {
  let pending = null;                                    // { item, index, timer }
  const announce = (t) => { status.textContent = ''; requestAnimationFrame(() => { status.textContent = t; }); };
  function render(focusId) {
    list.replaceChildren(...items.map((p) => {
      const li = document.createElement('li'); li.dataset.id = p.id; li.tabIndex = -1;
      const name = Object.assign(document.createElement('span'), { textContent: p.name });
      const del = Object.assign(document.createElement('button'), { textContent: 'Delete' });
      del.setAttribute('aria-label', `Delete “${p.name}”`);
      del.addEventListener('click', () => remove(p.id));
      li.append(name, del); return li;
    }));
    if (focusId) list.querySelector(`[data-id="${focusId}"]`)?.focus();
  }
  function commit() { if (!pending) return; clearTimeout(pending.timer); pending = null; toast.hidden = true; }   // real IDB delete happens here
  function remove(id) {
    commit();                                            // only one pending delete at a time
    const index = items.findIndex(p => p.id === id); const [item] = items.splice(index, 1);
    pending = { item, index, timer: setTimeout(commit, toastMs) };
    render();
    toast.querySelector('.msg').textContent = `Deleted “${item.name}”`; toast.hidden = false;
    const next = list.children[Math.min(index, list.children.length - 1)];
    (next?.querySelector('button') ?? toast.querySelector('button')).focus();   // focus moves to a sensible place, never to <body>
    announce(`Deleted ${item.name}. Undo available`);
  }
  function undo() {
    if (!pending) return false;
    clearTimeout(pending.timer); const { item, index } = pending; pending = null;
    items.splice(index, 0, item); toast.hidden = true;
    render(item.id);                                     // show the result: restored tile is focused (and scrolled into view)
    list.querySelector(`[data-id="${item.id}"]`).scrollIntoView({ block: 'nearest' });
    announce(`Restored ${item.name}`); return true;
  }
  toast.querySelector('button').addEventListener('click', undo);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && pending) { e.preventDefault(); undo(); } });
  render();
  return { undo, get items() { return items.map(p => p.name); }, get pending() { return !!pending; } };
}
