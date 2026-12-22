import { commandesImporterDxf, detecterMurs, echelleDepuisDistance, mursImageEnMm, seuilOtsu } from '@dessin-rgie/core';
import type { Commande, Id, ImageGris, MurImporte, Point, Projet } from '@dessin-rgie/core';
import { useMemo, useState } from 'react';
import { T } from '../textes.ts';

interface Props {
  projet: Projet;
  etageId: Id;
  onCommande: (c: Commande) => void;
  onFermer: () => void;
}

const MAX_COTE = 1600;

interface Chargee {
  nom: string;
  url: string;
  img: ImageGris;
}

async function charger(f: File): Promise<Chargee> {
  const url = URL.createObjectURL(f);
  const im = new Image();
  im.src = url;
  await im.decode();
  const k = Math.min(1, MAX_COTE / Math.max(im.naturalWidth, im.naturalHeight));
  const L = Math.max(1, Math.round(im.naturalWidth * k));
  const H = Math.max(1, Math.round(im.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = L;
  c.height = H;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('Image illisible.');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, L, H);
  ctx.drawImage(im, 0, 0, L, H);
  const d = ctx.getImageData(0, 0, L, H).data;
  const gris = new Uint8Array(L * H);
  for (let i = 0; i < L * H; i++) gris[i] = Math.round(0.299 * (d[i * 4] ?? 0) + 0.587 * (d[i * 4 + 1] ?? 0) + 0.114 * (d[i * 4 + 2] ?? 0));
  return { nom: f.name, url: c.toDataURL('image/png'), img: { largeur: L, hauteur: H, gris } };
}

/** Import d'un plan depuis une image : échelle par deux points, détection des murs droits, import en un lot. */
export function ImportPhoto({ projet, etageId, onCommande, onFermer }: Props) {
  const [ch, setCh] = useState<Chargee | null>(null);
  const [seuil, setSeuil] = useState(128);
  const [epMin, setEpMin] = useState(4);
  const [points, setPoints] = useState<Point[]>([]);
  const [distance, setDistance] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = async (f: File | undefined) => {
    if (f === undefined) return;
    setErreur(null);
    try {
      const c = await charger(f);
      setSeuil(seuilOtsu(c.img));
      setEpMin(Math.max(3, Math.round(c.img.largeur / 250)));
      setPoints([]);
      setCh(c);
    } catch {
      setCh(null);
      setErreur("Cette image n'a pas pu être lue (formats : JPEG, PNG, WebP).");
    }
  };

  const murs = useMemo(
    () => (ch === null ? [] : detecterMurs(ch.img, { seuil, epaisseurMinPx: epMin, epaisseurMaxPx: Math.max(epMin * 6, 14), longueurMinPx: Math.max(20, Math.round(ch.img.largeur / 25)) })),
    [ch, seuil, epMin],
  );

  const metres = Number(distance.replace(',', '.'));
  let importes: MurImporte[] = [];
  let echelleOk = false;
  if (points.length === 2 && metres > 0) {
    try {
      importes = mursImageEnMm(murs, echelleDepuisDistance(points[0] as Point, points[1] as Point, metres * 1000));
      echelleOk = true;
    } catch {
      echelleOk = false;
    }
  }

  const clic = (e: React.MouseEvent<SVGSVGElement>) => {
    if (ch === null) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: ((e.clientX - r.left) / r.width) * ch.img.largeur, y: ((e.clientY - r.top) / r.height) * ch.img.hauteur };
    setPoints((q) => (q.length >= 2 ? [p] : [...q, p]));
  };

  const importer = () => {
    try {
      onCommande({ type: 'lot', commandes: commandesImporterDxf(projet, etageId, importes, 200) });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="modale" role="dialog" aria-modal="true" aria-label={T.importPhotoTitre} data-zone="import-photo">
      <div className="modale-corps">
        <h2>{T.importPhotoTitre}</h2>
        <p className="aide">{T.importPhotoAide}</p>
        <label className="champ">
          <span>{T.importPhotoFichier}</span>
          <input type="file" accept="image/*" data-champ="photo-fichier" onChange={(e) => void ouvrir(e.currentTarget.files?.[0])} />
        </label>
        {erreur !== null && (
          <p className="avertissement" role="alert" data-zone="photo-erreur">
            {erreur}
          </p>
        )}
        {ch !== null && (
          <>
            <p>{T.importPhotoEchelle} ({points.length}/2 {T.importPhotoPoints})</p>
            <svg className="dxf-apercu photo-apercu" viewBox={`0 0 ${ch.img.largeur} ${ch.img.hauteur}`} data-zone="photo-apercu" onClick={clic}>
              <image href={ch.url} width={ch.img.largeur} height={ch.img.hauteur} opacity={0.6} />
              {murs.map((m, i) => (
                <line key={i} data-mur-detecte x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke="#d4380d" strokeWidth={Math.max(2, m.epaisseurPx * 0.6)} strokeLinecap="round" />
              ))}
              {points.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={Math.max(4, ch.img.largeur / 120)} fill="#1677ff" />
              ))}
              {points.length === 2 && <line x1={points[0]!.x} y1={points[0]!.y} x2={points[1]!.x} y2={points[1]!.y} stroke="#1677ff" strokeWidth={2} />}
            </svg>
            <label className="champ champ-texte">
              <span>{T.importPhotoDistance}</span>
              <input type="text" inputMode="decimal" data-champ="photo-distance" value={distance} onChange={(e) => setDistance(e.currentTarget.value)} />
            </label>
            <div className="ligne-champs">
              <label className="champ champ-texte">
                <span>{T.importPhotoSeuil}</span>
                <input type="range" min={20} max={235} value={seuil} data-champ="photo-seuil" onChange={(e) => setSeuil(Number(e.currentTarget.value))} />
              </label>
              <label className="champ champ-texte">
                <span>{T.importPhotoEpais}</span>
                <input type="number" min={1} max={60} value={epMin} data-champ="photo-epaisseur" onChange={(e) => setEpMin(Math.max(1, Number(e.currentTarget.value) || 3))} />
              </label>
            </div>
            <p data-zone="photo-resume">
              <strong>{murs.length}</strong> {T.importPhotoResume} « {projet.etages[etageId]?.nom ?? ''} ».
            </p>
            <p className="avertissement">{T.importPhotoAvert}</p>
          </>
        )}
        <div className="actions">
          <button type="button" className="primaire" data-action="photo-importer" disabled={!echelleOk || importes.length === 0} onClick={importer}>
            {T.importPhotoLancer}
          </button>
          <button type="button" data-action="photo-fermer" onClick={onFermer}>
            {T.importDxfFermer}
          </button>
        </div>
      </div>
    </div>
  );
}
