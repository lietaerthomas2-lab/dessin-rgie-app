// Sauvegarde locale dans IndexedDB : fonctionne sans réseau.
import type { Projet } from '@dessin-rgie/core';

const BASE = 'dessin-rgie';
const TABLE = 'projets';
const CLE = 'courant';

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB indisponible'));
  });
}

function transaction<T>(mode: IDBTransactionMode, action: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return ouvrir().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(TABLE, mode);
        const req = action(tx.objectStore(TABLE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('Transaction interrompue'));
        };
      }),
  );
}

export async function sauvegarder(projet: Projet): Promise<void> {
  await transaction('readwrite', (s) => s.put(JSON.parse(JSON.stringify(projet)), CLE));
}

/** Renvoie le projet enregistré (non validé : à passer par validerProjet), ou null. */
export async function charger(): Promise<unknown> {
  const v = await transaction('readonly', (s) => s.get(CLE));
  return v ?? null;
}
