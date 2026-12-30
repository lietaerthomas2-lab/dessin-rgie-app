import type { ReactNode } from 'react';
import { useState } from 'react';
import type { Commande, Contact, Projet, TypeTension } from '@dessin-rgie/core';
import { T } from '../textes.ts';
import { Bloc } from './Bloc.tsx';

interface Props {
  projet: Projet;
  onCommande: (c: Commande) => void;
}

function Champ({ label, valeur, onValider, type = 'text' }: { label: string; valeur: string; onValider: (v: string) => void; type?: 'text' | 'number' }) {
  return (
    <label className="champ champ-texte">
      <span>{label}</span>
      <input
        type={type}
        inputMode={type === 'number' ? 'decimal' : undefined}
        key={valeur}
        defaultValue={valeur}
        onBlur={(e) => {
          if (e.currentTarget.value !== valeur) onValider(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

type Role = 'client' | 'controleur' | 'dessinateur';

/** Groupe repliable (menu déroulant) ; l'état ouvert/fermé est mémorisé. */
function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  const cle = `dessin-rgie:groupe:${titre}`;
  let ouvert = false;
  try {
    ouvert = window.localStorage.getItem(cle) === '1';
  } catch {
    /* stockage indisponible */
  }
  return (
    <details
      className="groupe-deroulant"
      open={ouvert}
      data-groupe={titre}
      onToggle={(e) => {
        try {
          window.localStorage.setItem(cle, e.currentTarget.open ? '1' : '0');
        } catch {
          /* ignoré */
        }
      }}
    >
      <summary>{titre}</summary>
      <div className="groupe-corps">{children}</div>
    </details>
  );
}

/** Réduit l'image choisie (côté max 400 px) et la renvoie en PNG (transparence conservée). */
async function logoDepuisFichier(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/png');
}

export function PanneauInfos({ projet, onCommande }: Props) {
  const { infos } = projet;
  const [erreurLogo, setErreurLogo] = useState<string | null>(null);
  const contact = (role: Role, titre: string, avecLogo: boolean) => {
    const c: Contact = infos[role];
    const maj = (patch: Partial<Contact>) => {
      const nouveau: Contact = { ...c, ...patch };
      // Une valeur vide retire le champ facultatif.
      for (const k of ['organisme', 'adresse', 'telephone', 'email', 'tva', 'logo', 'signature'] as const) if (nouveau[k] === '') delete nouveau[k];
      onCommande({ type: 'modifierInfos', patch: { [role]: nouveau } });
    };
    return (
      <Groupe titre={titre} key={role}>
        <Champ label={T.nom} valeur={c.nom} onValider={(v) => maj({ nom: v })} />
        <Champ label={T.organisme} valeur={c.organisme ?? ''} onValider={(v) => maj({ organisme: v })} />
        <Champ label={T.adresse} valeur={c.adresse ?? ''} onValider={(v) => maj({ adresse: v })} />
        <Champ label={T.telephone} valeur={c.telephone ?? ''} onValider={(v) => maj({ telephone: v })} />
        <Champ label={T.email} valeur={c.email ?? ''} onValider={(v) => maj({ email: v })} />
        {role !== 'client' && <Champ label={T.numeroTva} valeur={c.tva ?? ''} onValider={(v) => maj({ tva: v })} />}
        {avecLogo &&
          ([
            { cle: 'logo', label: T.logo, retirer: T.logoRetirer, zone: 'logo' },
            { cle: 'signature', label: T.signature, retirer: T.signatureRetirer, zone: 'signature' },
          ] as const).map(({ cle, label, retirer, zone }) => (
            <div className="champ champ-logo" data-zone={zone} key={cle}>
              <span>{label}</span>
              {c[cle] !== undefined && <img className="logo-apercu" src={c[cle]} alt={label} />}
              <input
                type="file"
                accept="image/*"
                data-champ={`${zone}-fichier`}
                aria-label={T.logoAjouter}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (f === undefined) return;
                  setErreurLogo(null);
                  logoDepuisFichier(f).then((img) => maj({ [cle]: img }), () => setErreurLogo(T.logoErreur));
                }}
              />
              {c[cle] !== undefined && (
                <button type="button" data-action={`${zone}-retirer`} onClick={() => maj({ [cle]: '' })}>
                  {retirer}
                </button>
              )}
            </div>
          ))}
        {erreurLogo !== null && <span className="avertissement" role="alert">{erreurLogo}</span>}
      </Groupe>
    );
  };
  const inst = infos.installation;
  const majInst = (patch: Partial<typeof inst>) => onCommande({ type: 'modifierInfos', patch: { installation: { ...inst, ...patch } } });
  return (
    <Bloc titre={T.informations}>
      <Groupe titre={T.nomDossier}>
        <Champ
          label={T.dateDossier}
          valeur={infos.dateDossier ?? ''}
          onValider={(v) => {
            if (/^\d{4}-\d{2}-\d{2}$/.test(v.trim())) onCommande({ type: 'modifierInfos', patch: { dateDossier: v.trim() } });
          }}
        />
        <p className="aide" data-zone="nom-dossier">
          {infos.titreManuel === true ? T.nomDossierManuel : T.nomDossierAuto} : <strong>{infos.titre === '' ? '—' : infos.titre}</strong>
        </p>
        {infos.titreManuel === true && (
          <button type="button" data-action="titre-auto" onClick={() => onCommande({ type: 'modifierInfos', patch: { titreManuel: false } })}>
            {T.nomDossierRendreAuto}
          </button>
        )}
      </Groupe>
      {contact('client', T.client, false)}
      {contact('controleur', T.controleur, false)}
      {contact('dessinateur', T.dessinateur, true)}
      <Groupe titre={T.compteur}>
        <Champ label={T.numeroCompteur} valeur={inst.numeroCompteur} onValider={(v) => majInst({ numeroCompteur: v })} />
        <Champ
          label={T.codeEan}
          valeur={inst.codeEan ?? ''}
          onValider={(v) => {
            const { codeEan: _ancien, ...reste } = inst;
            onCommande({ type: 'modifierInfos', patch: { installation: v.trim() === '' ? reste : { ...reste, codeEan: v.trim() } } });
          }}
        />
        <Champ
          label={T.amperage}
          type="number"
          valeur={String(inst.amperageA)}
          onValider={(v) => {
            const n = Number(v.replace(',', '.'));
            if (Number.isFinite(n) && n > 0) majInst({ amperageA: n });
          }}
        />
        <label className="champ champ-texte">
          <span>{T.tension}</span>
          <select value={inst.tension} onChange={(e) => majInst({ tension: e.currentTarget.value as TypeTension })}>
            <option value="mono_230">{T.tensionMono}</option>
            <option value="tri_3x230">{T.tensionTri230}</option>
            <option value="tri_3x400_n">{T.tensionTri400}</option>
          </select>
        </label>
      </Groupe>
      <div className="actions">
        <span className="aide">
          {T.revision} v{infos.revision}
        </span>
        <button type="button" onClick={() => onCommande({ type: 'nouvelleRevision' })}>
          {T.nouvelleVersion}
        </button>
      </div>
    </Bloc>
  );
}
