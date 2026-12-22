import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';

const racine = document.getElementById('racine');
if (racine === null) throw new Error('Élément #racine introuvable');
createRoot(racine).render(<App />);

// Correcteur orthographique : tous les champs de texte (présents et à venir) sont en français avec correction
// (celle du navigateur : soulignement rouge, clic droit pour corriger). Les champs de nombres, codes et URL sont ignorés.
document.documentElement.lang = 'fr';
const TYPES_SANS_CORRECTION = new Set(['number', 'password', 'email', 'url', 'tel', 'file', 'color', 'range', 'date', 'checkbox', 'radio']);
function activerCorrection(racineDom: ParentNode): void {
  const champs = [...racineDom.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')];
  if (racineDom instanceof HTMLInputElement || racineDom instanceof HTMLTextAreaElement) champs.push(racineDom);
  for (const champ of champs) {
    if (champ instanceof HTMLInputElement && TYPES_SANS_CORRECTION.has(champ.type)) continue;
    if (champ.dataset['sansCorrection'] !== undefined) continue;
    champ.spellcheck = true;
    champ.lang = 'fr';
    champ.setAttribute('autocorrect', 'on');
    champ.setAttribute('autocapitalize', 'sentences');
  }
}
activerCorrection(document);
new MutationObserver((mutations) => {
  for (const m of mutations) for (const n of m.addedNodes) if (n instanceof Element) activerCorrection(n);
}).observe(document.body, { childList: true, subtree: true });

// Hors ligne : le service worker n'est actif que dans la version de production.
if (__PROD__ && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => undefined);
  });
}
