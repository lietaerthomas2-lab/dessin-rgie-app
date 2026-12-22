// Icônes de l'interface (trait simple, 24×24).
const CHEMINS = {
  selection: 'M5 3l14 8-6 2-2 6z',
  mur: 'M4 20V6h16M4 12h8M12 6v6',
  porte: 'M6 21V3h12v18M3 21h18M14.5 12h.01',
  fenetre: 'M4 4h16v16H4zM12 4v16M4 12h16',
  escalier: 'M3 20h5v-5h5v-5h5V5h3M3 20v0',
  ajouter: 'M12 5v14M5 12h14',
  rectangle: 'M4 6h16v12H4z',
  baie: 'M5 21V3M19 21V3M3 21h18M5 3h2M17 3h2M9 12h6',
  colimacon: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 12V3M12 12l7.8 4.5M12 12l-7.8 4.5',
  symbole: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v8M8 12h8',
  grille: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  ortho: 'M5 19V5M5 19h14M5 15h4v4',
  annuler: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 12',
  refaire: 'M15 7l5 5-5 5M20 12H10a6 6 0 000 12',
  exporter: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  ouvrir: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  nouveau: 'M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6',
  plus: 'M12 5v14M5 12h14',
  moins: 'M5 12h14',
  ajuster: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  pivoter: 'M20 12a8 8 0 11-3-6.2M20 4v5h-5',
  supprimer: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  legende: 'M4 6h3M10 6h10M4 12h3M10 12h10M4 18h3M10 18h10',
  fermer: 'M6 6l12 12M18 6L6 18',
  ok: 'M5 12l5 5 9-10',
  lien: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
} as const;

export type NomIcone = keyof typeof CHEMINS;

export function Icone({ nom }: { nom: NomIcone }) {
  return (
    <svg
      className="icone"
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={CHEMINS[nom]} />
    </svg>
  );
}
