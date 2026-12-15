/**
 * Counts visits with Vercel Web Analytics: no cookies, nothing personal stored.
 * Web only. The Cozy Hill app promises no tracking, so this does nothing there.
 */
export function setupAnalytics() {
  const w = window as unknown as { Cozy?: unknown; COZY_GAME?: string };
  if (!import.meta.env.PROD || location.protocol !== 'https:' || w.Cozy || w.COZY_GAME) return;
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  document.head.append(script);
}
