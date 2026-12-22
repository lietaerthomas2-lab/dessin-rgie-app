/** Identifiant court. Fonctionne aussi hors contexte sécurisé (http sur le réseau local). */
export function genererId(prefixe: string): string {
  const c = globalThis.crypto;
  let suffixe: string;
  if (c !== undefined && typeof c.randomUUID === 'function') suffixe = c.randomUUID().slice(0, 8);
  else if (c !== undefined && typeof c.getRandomValues === 'function') {
    suffixe = Array.from(c.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
  } else suffixe = Math.random().toString(16).slice(2, 10).padEnd(8, '0');
  return `${prefixe}-${suffixe}`;
}
