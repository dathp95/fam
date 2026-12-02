/** Service worker registration (production only) and the "new version" signal for the UpdateBanner. */

const UPDATE_EVENT = 'fam:sw-update'

let waiting: ServiceWorker | null = null
let reloadRequested = false
/** The server has a newer build than the one this page is running (found by comparing the entry script). */
let outdated = false

/** A new version is ready: a worker waiting for the learner to accept it, or a newer build on the server. */
export const hasWaitingUpdate = () => waiting !== null || outdated

/** The name of the hashed entry script in a page or in a script address ("assets/index-AbC123.js"), or null. */
export const entryScript = (text: string): string | null => /assets\/index-[\w-]+\.js/.exec(text)?.[0] ?? null

const CHECK_EVERY_MS = 30 * 60 * 1000
const MIN_GAP_MS = 60 * 1000
let lastCheck = 0

/**
 * The service worker file rarely changes, so the browser does not report a new version by itself, and a phone
 * keeps the page alive for days. Ask the server for the page and compare its entry script with the running one.
 */
export async function checkForNewVersion(now = Date.now()): Promise<boolean> {
  if (!import.meta.env.PROD || now - lastCheck < MIN_GAP_MS) return outdated
  lastCheck = now
  try {
    const running = entryScript([...document.scripts].map((s) => s.src).join(' '))
    const res = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
    if (!res.ok) return outdated
    const latest = entryScript(await res.text())
    if (running && latest && running !== latest && !outdated) {
      outdated = true
      window.dispatchEvent(new Event(UPDATE_EVENT))
    }
  } catch {
    /* offline: try again later */
  }
  return outdated
}

export const onUpdateAvailable = (listener: () => void): (() => void) => {
  window.addEventListener(UPDATE_EVENT, listener)
  return () => window.removeEventListener(UPDATE_EVENT, listener)
}

function setWaiting(worker: ServiceWorker) {
  waiting = worker
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

/** Ask the waiting worker to take over; the page reloads once it has (see registerServiceWorker). */
export function applyUpdate(): void {
  if (!waiting) {
    if (outdated) window.location.reload() // the page is fetched from the network first, so this loads the new build
    return
  }
  reloadRequested = true
  waiting.postMessage({ type: 'SKIP_WAITING' })
}

/** Register `<BASE_URL>sw.js`. Does nothing in development (it would break HMR) or without support. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const base = import.meta.env.BASE_URL
  // Look for a new build when the app comes back to the front, when the network returns, and now and then.
  const recheck = () => void checkForNewVersion()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') recheck()
  })
  window.addEventListener('online', recheck)
  window.setInterval(recheck, CHECK_EVERY_MS)
  window.addEventListener('load', () => {
    recheck()
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((registration) => {
        // A worker may already be waiting from a previous visit.
        if (registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting)
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) setWaiting(worker)
          })
        })
      })
      .catch(() => {
        /* offline support is optional: the app works without it */
      })
  })
  // Reload only when the learner asked for the update, never on its own (e.g. during practice).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) window.location.reload()
  })
}
