// Windows only: is the point under the pointer the bare desktop (wallpaper / icon layer)?
// Used so Duggu only answers clicks on empty desktop and ignores clicks while you work.
let impl = null;

function load() {
  const koffi = require('koffi');
  const user32 = koffi.load('user32.dll');
  const POINT = koffi.struct('POINT', { x: 'int32', y: 'int32' });
  const WindowFromPoint = user32.func('void* WindowFromPoint(POINT pt)');
  const GetParent = user32.func('void* GetParent(void* hwnd)');
  const GetClassNameW = user32.func('int GetClassNameW(void* hwnd, void* buf, int n)');
  const cls = (h) => {
    if (!h) return '';
    const buf = Buffer.alloc(512);
    const n = GetClassNameW(h, buf, 256);
    return buf.toString('utf16le', 0, n * 2);
  };
  return function isDesktop(x, y) {
    const h = WindowFromPoint({ x, y });
    const c = cls(h);
    if (c === 'Progman' || c === 'WorkerW' || c === 'SHELLDLL_DefView') return true;
    if (c === 'SysListView32') return cls(GetParent(h)) === 'SHELLDLL_DefView';   // the desktop icon layer
    return false;
  };
}

module.exports = function isDesktopAt(x, y) {
  if (process.platform !== 'win32') return process.env.DUGGU_ANYWHERE === '1';
  try {
    if (!impl) impl = load();
    return impl(x, y);
  } catch (e) {
    console.error('desktop detection failed', e);
    return false;
  }
};
