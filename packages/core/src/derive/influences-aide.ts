/** Aide à la saisie du tableau des influences externes : ce que signifie chaque code et chaque chiffre. */
export interface AideInfluence {
  /** À quoi sert la colonne, en une phrase */
  explication: string;
  /** Signification de chaque chiffre (ou zone) */
  niveaux?: Record<number, string>;
  /** Exemple de local concerné */
  exemple?: string;
}

export const AIDE_INFLUENCE: Record<string, AideInfluence> = {
  AA: {
    explication: 'Plage de température de l’air autour du matériel.',
    niveaux: { 1: 'Frigorifique (−60 à +5 °C)', 2: 'Très froid (−40 à +5 °C)', 3: 'Froid (−25 à +5 °C)', 4: 'Tempéré (−5 à +40 °C)', 5: 'Chaud (+5 à +40 °C)', 6: 'Très chaud (+5 à +60 °C)', 7: 'Extérieur abrité (−25 à +55 °C)', 8: 'Extérieur (−50 à +40 °C)' },
    exemple: 'Chambre froide : 2 ou 3. Local chaufferie très chaud : 6.',
  },
  AB: {
    explication: 'Humidité de l’air (et température associée). Le chiffre monte avec l’humidité.',
    niveaux: { 4: 'Valeur courante : local d’habitation ordinaire' },
    exemple: 'Cave ou local très humide : valeur plus élevée que 4 (voir le tableau officiel).',
  },
  AC: { explication: 'Altitude du site.', niveaux: { 1: 'Jusqu’à 2 000 m', 2: 'Plus de 2 000 m' } },
  AD: {
    explication: 'Présence d’eau : le chiffre monte avec la quantité d’eau et sa force.',
    niveaux: { 1: 'Négligeable (local sec)', 2: 'Chutes de gouttes (condensation)', 3: 'Aspersion (pluie)', 4: 'Projections', 5: 'Jets', 6: 'Paquets d’eau (mer)', 7: 'Immersion', 8: 'Submersion' },
    exemple: 'Salle de bain, buanderie : 2 à 4 selon la zone. Extérieur : 3 ou 4. Cave inondable : 7.',
  },
  AE: {
    explication: 'Corps solides étrangers, dont les poussières.',
    niveaux: { 1: 'Négligeable', 2: 'Petits objets (≥ 2,5 mm)', 3: 'Très petits objets (≥ 1 mm)', 4: 'Poussières' },
    exemple: 'Atelier du bois, garage, grenier poussiéreux : 3 ou 4.',
  },
  AF: {
    explication: 'Substances corrosives ou polluantes.',
    niveaux: { 1: 'Négligeable', 2: 'D’origine atmosphérique', 3: 'Intermittentes ou accidentelles', 4: 'Permanentes' },
    exemple: 'Local de piscine (chlore), étable : 3 ou 4.',
  },
  AG: { explication: 'Chocs mécaniques.', niveaux: { 1: 'Faibles', 2: 'Moyens', 3: 'Importants' }, exemple: 'Garage, atelier : 2.' },
  AH: { explication: 'Vibrations.', niveaux: { 1: 'Faibles', 2: 'Moyennes', 3: 'Importantes' } },
  AJ: { explication: 'Autres contraintes mécaniques. 2 est la valeur courante.' },
  AK: { explication: 'Végétation et moisissures.', niveaux: { 1: 'Négligeable', 2: 'Risques (moisissures, végétation)' } },
  AL: { explication: 'Animaux (insectes, rongeurs, oiseaux).', niveaux: { 1: 'Négligeable', 2: 'Nuisibles' } },
  AM: { explication: 'Courants vagabonds et perturbations électromagnétiques. 1 = négligeable ; les chiffres suivants indiquent des influences croissantes (voir le tableau officiel du RGIE).' },
  AN: { explication: 'Rayonnement solaire.', niveaux: { 1: 'Négligeable', 2: 'Important' } },
  AP: { explication: 'Séismes.', niveaux: { 1: 'Négligeable', 2: 'Faible', 3: 'Moyenne', 4: 'Forte' } },
  AQ: { explication: 'Foudre.', niveaux: { 1: 'Négligeable', 2: 'Indirecte (réseau)', 3: 'Directe' } },
  AR: { explication: 'Déplacement d’air.', niveaux: { 1: 'Faible', 2: 'Moyen', 3: 'Fort' } },
  AS: { explication: 'Vent.', niveaux: { 1: 'Faible', 2: 'Moyen', 3: 'Fort' }, exemple: 'Installation en extérieur exposée : 2 ou 3.' },
  BA: {
    explication: 'Qui utilise le local : plus la personne est « avertie », plus le chiffre est élevé.',
    niveaux: { 1: 'Ordinaires (non avertis)', 2: 'Enfants', 3: 'Handicapés', 4: 'Instruits', 5: 'Qualifiés (électriciens)' },
    exemple: 'Logement : 1. École : 2. Local technique réservé : 4 ou 5.',
  },
  BB: {
    explication: 'Résistance électrique du corps humain : plus il y a d’eau, plus elle est faible.',
    niveaux: { 1: 'Normale (peau sèche)', 2: 'Faible (peau mouillée)', 3: 'Très faible (corps immergé)' },
    exemple: 'Salle de bain, piscine : 2 ou 3.',
  },
  BC: {
    explication: 'Risque de toucher une masse métallique reliée à la terre en même temps qu’un matériel électrique.',
    niveaux: { 1: 'Nuls (sol et parois isolants)', 2: 'Faibles', 3: 'Fréquents (locaux ordinaires)', 4: 'Continus (cuve métallique, chaudière…)' },
  },
  BD: {
    explication: 'Facilité à évacuer le local en cas de danger.',
    niveaux: { 1: 'Normale', 2: 'Difficile (immeuble élevé)', 3: 'Encombrée (foule)', 4: 'Difficile et encombrée' },
    exemple: 'Salle de réunion, café : 3.',
  },
  BE: {
    explication: 'Danger lié à ce qui est stocké ou fabriqué.',
    niveaux: { 1: 'Négligeable', 2: 'Risque d’incendie', 3: 'Risque d’explosion', 4: 'Risque de contamination' },
    exemple: 'Dépôt de bois, de papier, de carburant : 2 ou 3.',
  },
  CA: { explication: 'Matériaux de construction des parois.', niveaux: { 1: 'Non combustibles', 2: 'Combustibles' }, exemple: 'Structure ou cloisons en bois : 2.' },
  CB: {
    explication: 'Structure du bâtiment.',
    niveaux: { 1: 'Négligeable', 2: 'Propagation d’incendie', 3: 'Mouvements (dilatation, tassement)', 4: 'Flexible ou instable (tentes, structures gonflables)' },
  },
  GAZ: {
    explication: 'Atmosphère explosive due à des gaz ou vapeurs. Colonne vide si aucun risque.',
    niveaux: { 0: 'Zone 0 : présente en permanence ou très longtemps', 1: 'Zone 1 : présente occasionnellement en fonctionnement normal', 2: 'Zone 2 : peu probable, et brève si elle apparaît' },
  },
  POUSSIERE: {
    explication: 'Atmosphère explosive due à des poussières. Colonne vide si aucun risque.',
    niveaux: { 20: 'Zone 20 : présente en permanence ou très longtemps', 21: 'Zone 21 : présente occasionnellement en fonctionnement normal', 22: 'Zone 22 : peu probable, et brève si elle apparaît' },
  },
};
