// Envoi direct dans Google Drive (tablette, téléphone, ou ordinateur sans « Drive pour ordinateur »).
// Connexion « Google Identity Services » (jeton valable 1 h, aucun serveur) + API Drive v3.
// Droit demandé : drive.file = l'application ne voit QUE les fichiers qu'elle a créés elle-même.
// Elle crée le dossier « Dessin RGIE » (et son sous-dossier « Exports ») à la racine du Drive.

const CLE_CLIENT = 'dessin-rgie.drive.clientId';
const CLE_ACTIF = 'dessin-rgie.drive.actif';
const PORTEE = 'https://www.googleapis.com/auth/drive.file';
const NOM_RACINE = 'Dessin RGIE';
const API = 'https://www.googleapis.com/drive/v3';
const API_ENVOI = 'https://www.googleapis.com/upload/drive/v3';

export type EtatDrive = 'inactif' | 'a-connecter' | 'actif';

interface ReponseJeton {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}
interface ClientJeton {
  requestAccessToken(o?: { prompt?: string }): void;
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(c: { client_id: string; scope: string; callback: (r: ReponseJeton) => void; error_callback?: () => void }): ClientJeton;
      revoke?(jeton: string, fini?: () => void): void;
    };
  };
}

let jeton: { valeur: string; expire: number } | null = null;
let client: { id: string; jeton: ClientJeton } | null = null;
let attente: ((ok: boolean) => void) | null = null;
let chargement: Promise<void> | null = null;
const dossiers = new Map<string, string>();

const gis = (): Gis | undefined => (window as unknown as { google?: Gis }).google;

export function driveClientId(): string {
  try {
    return localStorage.getItem(CLE_CLIENT) ?? '';
  } catch {
    return '';
  }
}

export function driveDefinirClientId(id: string): void {
  try {
    localStorage.setItem(CLE_CLIENT, id.trim());
  } catch {
    // stockage indisponible : l'identifiant ne sera pas retenu
  }
  client = null;
}

/** Vrai si l'envoi vers Drive a été activé (identifiant renseigné et connexion déjà réussie une fois). */
export function driveActive(): boolean {
  try {
    return driveClientId() !== '' && localStorage.getItem(CLE_ACTIF) === '1';
  } catch {
    return false;
  }
}

export function driveEtat(): EtatDrive {
  if (!driveActive()) return 'inactif';
  return jeton !== null && jeton.expire > Date.now() + 60_000 ? 'actif' : 'a-connecter';
}

/** Charge la bibliothèque de connexion de Google (en avance, pour que le clic de connexion reste immédiat). */
export function prechargerGoogle(): Promise<void> {
  if (gis() !== undefined) return Promise.resolve();
  chargement ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      chargement = null;
      reject(new Error('Bibliothèque Google inaccessible (hors ligne ?)'));
    };
    document.head.appendChild(s);
  });
  return chargement;
}

function clientJeton(): ClientJeton | null {
  const g = gis();
  const id = driveClientId();
  if (g === undefined || id === '') return null;
  if (client?.id === id) return client.jeton;
  const c = g.accounts.oauth2.initTokenClient({
    client_id: id,
    scope: PORTEE,
    callback: (r) => {
      if (r.access_token !== undefined && r.access_token !== '') {
        jeton = { valeur: r.access_token, expire: Date.now() + Number(r.expires_in ?? 3600) * 1000 };
        try {
          localStorage.setItem(CLE_ACTIF, '1');
        } catch {
          // sans importance
        }
        attente?.(true);
      } else attente?.(false);
      attente = null;
    },
    error_callback: () => {
      attente?.(false);
      attente = null;
    },
  });
  client = { id, jeton: c };
  return c;
}

/**
 * Connexion à Google. À appeler depuis un clic (fenêtre de connexion) ;
 * `silencieux` tente un renouvellement sans fenêtre (marche si la session Google est encore ouverte).
 */
export async function driveConnecter(silencieux = false): Promise<EtatDrive> {
  try {
    await prechargerGoogle();
  } catch {
    return driveEtat();
  }
  const c = clientJeton();
  if (c === null) return driveEtat();
  const ok = await new Promise<boolean>((resolve) => {
    const delai = window.setTimeout(() => resolve(false), silencieux ? 8000 : 180_000);
    attente = (v) => {
      window.clearTimeout(delai);
      resolve(v);
    };
    c.requestAccessToken({ prompt: silencieux ? 'none' : '' });
  });
  attente = null;
  if (ok && !silencieux) dossiers.clear();
  return ok ? 'actif' : driveEtat();
}

export function driveDeconnecter(): void {
  const j = jeton?.valeur;
  jeton = null;
  dossiers.clear();
  try {
    localStorage.removeItem(CLE_ACTIF);
  } catch {
    // sans importance
  }
  if (j !== undefined) gis()?.accounts.oauth2.revoke?.(j);
}

async function appel(url: string, init: RequestInit = {}): Promise<Response> {
  if (jeton === null) throw new Error('non connecté');
  const r = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${jeton.valeur}` } });
  if (r.status === 401) {
    jeton = null;
    throw new Error('jeton expiré');
  }
  if (!r.ok) throw new Error(`Drive ${r.status}`);
  return r;
}

const echapper = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function trouver(q: string): Promise<string | null> {
  const r = await appel(`${API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('files(id)')}&pageSize=1&spaces=drive`);
  const j = (await r.json()) as { files?: { id: string }[] };
  return j.files?.[0]?.id ?? null;
}

async function idDossier(nom: string, parent: string | null): Promise<string> {
  const cle = `${parent ?? 'racine'}/${nom}`;
  const connu = dossiers.get(cle);
  if (connu !== undefined) return connu;
  const q = `name='${echapper(nom)}' and mimeType='application/vnd.google-apps.folder' and '${parent ?? 'root'}' in parents and trashed=false`;
  let id = await trouver(q);
  if (id === null) {
    const r = await appel(`${API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nom, mimeType: 'application/vnd.google-apps.folder', ...(parent === null ? {} : { parents: [parent] }) }),
    });
    id = ((await r.json()) as { id: string }).id;
  }
  dossiers.set(cle, id);
  return id;
}

/** Vrai si le jeton est valable, sinon tente un renouvellement silencieux. */
async function jetonValide(): Promise<boolean> {
  if (!driveActive()) return false;
  if (driveEtat() === 'actif') return true;
  return (await driveConnecter(true)) === 'actif';
}

/**
 * Crée ou remplace un fichier dans « Dessin RGIE » (ou dans son sous-dossier).
 * Renvoie false si ce n'est pas possible (déconnecté, hors ligne, erreur).
 */
export async function driveEcrire(nom: string, contenu: Blob | string, sousDossier?: string): Promise<boolean> {
  if (!(await jetonValide())) return false;
  const blob = typeof contenu === 'string' ? new Blob([contenu], { type: 'text/plain' }) : contenu;
  const type = blob.type === '' ? 'application/octet-stream' : blob.type;
  for (let essai = 0; essai < 2; essai++) {
    try {
      const racine = await idDossier(NOM_RACINE, null);
      const parent = sousDossier === undefined ? racine : await idDossier(sousDossier, racine);
      const existant = await trouver(`name='${echapper(nom)}' and '${parent}' in parents and trashed=false`);
      if (existant !== null) {
        await appel(`${API_ENVOI}/files/${existant}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': type }, body: blob });
      } else {
        const f = `dessinrgie${Date.now()}`;
        const corps = new Blob([`--${f}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: nom, parents: [parent] })}\r\n--${f}\r\nContent-Type: ${type}\r\n\r\n`, blob, `\r\n--${f}--`]);
        await appel(`${API_ENVOI}/files?uploadType=multipart`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${f}` }, body: corps });
      }
      return true;
    } catch {
      // dossier supprimé ou renommé entre-temps : on oublie les identifiants et on réessaie une fois
      dossiers.clear();
      if (jeton === null) return false;
    }
  }
  return false;
}
