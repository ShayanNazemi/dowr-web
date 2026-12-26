// GitHub Pages tells browsers to keep the page for 10 minutes. This asks the
// server directly whether a newer version is out, and reloads if so.

const versionIn = (doc) => doc.querySelector('meta[name=version]')?.content;

async function check(canReload) {
  try {
    // 'reload' skips the saved copy and replaces it with the fresh one.
    const res = await fetch(location.pathname, { cache: 'reload' });
    if (!res.ok) return;
    const latest = versionIn(new DOMParser().parseFromString(await res.text(), 'text/html'));
    // Try each version only once, so a slow update can't cause endless reloads.
    if (!latest || latest === versionIn(document) || sessionStorage.getItem('yedowr.version') === latest) return;
    if (!canReload()) return;
    sessionStorage.setItem('yedowr.version', latest);
    location.reload();
  } catch {
    // Offline, or storage is blocked: carry on with this version.
  }
}

/** Check now, and whenever the player comes back to the page. */
export function stayUpdated(canReload) {
  check(canReload);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && canReload()) check(canReload);
  });
}
