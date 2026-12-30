/** Identifiant du build en cours (horodatage). */
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export const EVENEMENT_NOUVELLE_VERSION = 'dessin-rgie:nouvelle-version';

/** Date lisible du build (« 30/12/2026 18:53 »), ou « développement ». */
export function dateDuBuild(): string {
  const n = Number(BUILD);
  return Number.isFinite(n) ? new Date(n).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' }) : 'développement';
}

/** Branche la détection des nouvelles versions : à signaler à l'utilisateur, jamais de rechargement surprise. */
export function surveillerMiseAJour(): void {
  if (!('serviceWorker' in navigator)) return;
  const dejaControle = navigator.serviceWorker.controller !== null;
  let signale = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // premier contrôle après la toute première visite : pas une mise à jour
    if (!dejaControle || signale) return;
    signale = true;
    window.dispatchEvent(new Event(EVENEMENT_NOUVELLE_VERSION));
  });
  navigator.serviceWorker
    .register('sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      const verifier = () => void reg.update().catch(() => undefined);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') verifier();
      });
      window.setInterval(verifier, 30 * 60 * 1000);
    })
    .catch(() => undefined);
}

/**
 * Dernier recours : supprime le service worker et les copies hors ligne, puis recharge depuis le réseau.
 * Les projets (stockés dans le navigateur) ne sont pas touchés.
 */
export async function forcerMiseAJour(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    const noms = await caches.keys();
    await Promise.all(noms.map((n) => caches.delete(n)));
  } catch {
    /* on recharge quand même */
  }
  window.location.reload();
}
