// Sauvegarde automatique dans un dossier de l'ordinateur (File System Access API).
// Si ce dossier est celui de « Google Drive pour ordinateur », Drive l'envoie ensuite dans le cloud.
// Disponible sur Chrome / Edge (ordinateur). Le choix du dossier est conservé dans IndexedDB.

interface FichierEcriture {
  write(donnees: Blob | string): Promise<void>;
  close(): Promise<void>;
}
interface HandleFichier {
  createWritable(): Promise<FichierEcriture>;
}
interface HandleDossier {
  readonly name: string;
  queryPermission(o: { mode: 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission(o: { mode: 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  getFileHandle(nom: string, o?: { create: boolean }): Promise<HandleFichier>;
  getDirectoryHandle(nom: string, o?: { create: boolean }): Promise<HandleDossier>;
}
type Selecteur = (o: { id: string; mode: 'readwrite' }) => Promise<HandleDossier>;

/** inactif : aucun dossier choisi ; a-autoriser : dossier connu mais le navigateur redemande l'accès ; actif : prêt à écrire */
export type EtatSync = 'inactif' | 'a-autoriser' | 'actif';

const BASE = 'dessin-rgie';
const TABLE = 'projets';
const CLE = 'dossier-sauvegarde';

let courant: HandleDossier | null = null;

export function synchroDisponible(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: Selecteur }).showDirectoryPicker === 'function';
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB indisponible'));
  });
}

async function lireCle(): Promise<HandleDossier | null> {
  const db = await ouvrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, 'readonly');
    const req = tx.objectStore(TABLE).get(CLE);
    tx.oncomplete = () => {
      db.close();
      resolve((req.result as HandleDossier | undefined) ?? null);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Lecture impossible'));
    };
  });
}

async function ecrireCle(valeur: HandleDossier | null): Promise<void> {
  const db = await ouvrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TABLE, 'readwrite');
    if (valeur === null) tx.objectStore(TABLE).delete(CLE);
    else tx.objectStore(TABLE).put(valeur, CLE);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error ?? new Error('Écriture impossible'));
    };
  });
}

/** Nom du dossier choisi (pour l'affichage), ou null. */
export function nomDossier(): string | null {
  return courant?.name ?? null;
}

/** Relit le dossier mémorisé et dit s'il est utilisable sans nouvelle autorisation. */
export async function etatDossier(): Promise<EtatSync> {
  if (!synchroDisponible()) return 'inactif';
  try {
    courant ??= await lireCle();
    if (courant === null) return 'inactif';
    return (await courant.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'actif' : 'a-autoriser';
  } catch {
    return 'inactif';
  }
}

/** À appeler depuis un clic : ouvre le sélecteur de dossier. */
export async function choisirDossier(): Promise<EtatSync> {
  const selecteur = (window as unknown as { showDirectoryPicker: Selecteur }).showDirectoryPicker;
  try {
    const h = await selecteur.call(window, { id: 'dessin-rgie', mode: 'readwrite' });
    courant = h;
    try {
      await ecrireCle(h);
    } catch {
      // le choix ne sera pas retenu au prochain démarrage, mais il reste valable pour cette session
    }
    return etatDossier();
  } catch {
    // annulé par l'utilisateur
    return etatDossier();
  }
}

/** À appeler depuis un clic : redemande l'accès au dossier déjà choisi. */
export async function reautoriserDossier(): Promise<EtatSync> {
  if (courant === null) return 'inactif';
  try {
    return (await courant.requestPermission({ mode: 'readwrite' })) === 'granted' ? 'actif' : 'a-autoriser';
  } catch {
    return 'a-autoriser';
  }
}

export async function oublierDossier(): Promise<void> {
  courant = null;
  try {
    await ecrireCle(null);
  } catch {
    // rien à faire : le dossier n'est plus utilisé dans cette session
  }
}

/**
 * Écrit un fichier dans le dossier choisi (dans un sous-dossier si `sousDossier` est donné).
 * Renvoie false si ce n'est pas possible (aucun dossier, accès refusé, erreur) : l'appelant peut alors télécharger le fichier.
 */
export async function ecrireDansDossier(nom: string, contenu: Blob | string, sousDossier?: string): Promise<boolean> {
  if (courant === null) return false;
  try {
    if ((await courant.queryPermission({ mode: 'readwrite' })) !== 'granted') return false;
    const dossier = sousDossier === undefined ? courant : await courant.getDirectoryHandle(sousDossier, { create: true });
    const f = await dossier.getFileHandle(nom, { create: true });
    const w = await f.createWritable();
    await w.write(contenu);
    await w.close();
    return true;
  } catch {
    return false;
  }
}

/** Vrai si un dossier est choisi et que l'écriture y est autorisée maintenant. */
export async function dossierPret(): Promise<boolean> {
  if (courant === null) return false;
  try {
    return (await courant.queryPermission({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

/** Vrai si un dossier a été choisi (même si l'accès doit être réautorisé). */
export function dossierChoisi(): boolean {
  return courant !== null;
}
