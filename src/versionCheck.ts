const RELOAD_KEY = 'vector-rocks-reloaded-for';
const CACHE_BUST_PARAM = '_vr';

function isHttpApp(): boolean {
  return location.protocol === 'http:' || location.protocol === 'https:';
}

async function fetchRemoteVersion(): Promise<string | null> {
  try {
    const url = new URL('version.json', location.href);
    // Unique query so GitHub Pages' max-age=600 cannot reuse a stale response.
    url.searchParams.set('_', String(Date.now()));
    const res = await fetch(url.href, { cache: 'no-store' });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (
      typeof data === 'object' &&
      data !== null &&
      'version' in data &&
      typeof (data as { version: unknown }).version === 'string'
    ) {
      return (data as { version: string }).version;
    }
    return null;
  } catch {
    // Offline or unreachable — keep the running build.
    return null;
  }
}

function scrubCacheBustParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has(CACHE_BUST_PARAM)) return;
  url.searchParams.delete(CACHE_BUST_PARAM);
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function reloadWithFreshDocument(remoteVersion: string): void {
  sessionStorage.setItem(RELOAD_KEY, remoteVersion);
  const url = new URL(location.href);
  // Change the document URL so a cached index.html is not reused.
  url.searchParams.set(CACHE_BUST_PARAM, remoteVersion);
  location.replace(url.href);
}

async function checkForNewVersion(): Promise<void> {
  if (!isHttpApp()) return;

  const remote = await fetchRemoteVersion();
  if (!remote) return;

  if (remote === __BUILD_VERSION__) {
    sessionStorage.removeItem(RELOAD_KEY);
    scrubCacheBustParam();
    return;
  }

  // Already reloaded once for this remote version — avoid a loop if the
  // document is still somehow stale after the first attempt.
  if (sessionStorage.getItem(RELOAD_KEY) === remote) return;

  reloadWithFreshDocument(remote);
}

/** One-shot version probe on launch and when the home-screen app resumes. */
export function startVersionCheck(): void {
  if (!isHttpApp()) return;

  void checkForNewVersion();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkForNewVersion();
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void checkForNewVersion();
  });
}
