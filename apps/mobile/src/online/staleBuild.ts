/**
 * Web: a tab opened before a deploy asks for scripts of the old build, which are gone. When a
 * script fails to load (or the bundle can't find a module), reload once to get the new build.
 * Once per minute at most, so a real outage doesn't loop.
 */
const KEY = 'bao.staleReloadAt';

function reloadOnce(): void {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // No session storage: still reload, the browser keeps this rare.
  }
  window.location.reload();
}

const stale = (message: unknown) =>
  typeof message === 'string' && /Requiring unknown module|Loading chunk|Unexpected token '<'|Failed to fetch dynamically imported module|ChunkLoadError/i.test(message);

export function watchStaleBuild(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener(
    'error',
    (e) => {
      const target = e.target as HTMLScriptElement | null;
      if ((target?.tagName === 'SCRIPT' && target.src.includes('/_expo/')) || stale(e.message)) reloadOnce();
    },
    true,
  );
  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e as PromiseRejectionEvent).reason as { message?: unknown } | undefined;
    if (stale(reason?.message ?? reason)) reloadOnce();
  });
}
