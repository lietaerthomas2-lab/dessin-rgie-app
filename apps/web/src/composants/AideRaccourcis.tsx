import { useEffect } from 'react';
import { GROUPES_RACCOURCIS } from '../lib/raccourcis.ts';
import { dateDuBuild, forcerMiseAJour } from '../lib/miseAJour.ts';
import { T } from '../textes.ts';

/** Fenêtre qui liste tous les raccourcis clavier (touche « ? »). */
export function AideRaccourcis({ onFermer }: { onFermer: () => void }) {
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onFermer();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onFermer]);
  return (
    <div className="aide-raccourcis-fond" data-zone="aide-raccourcis" onClick={onFermer}>
      <div className="aide-raccourcis" role="dialog" aria-modal="true" aria-label={T.raccourcis} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{T.raccourcis}</h2>
          <button type="button" data-action="aide-fermer" onClick={onFermer} aria-label={T.fermer}>
            ✕
          </button>
        </header>
        {GROUPES_RACCOURCIS.map((g) => (
          <section key={g.titre}>
            <h3>{g.titre}</h3>
            <dl>
              {g.lignes.map((l) => (
                <div key={l.touches + l.action}>
                  <dt>
                    <kbd>{l.touches}</kbd>
                  </dt>
                  <dd>{l.action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section data-zone="version">
          <h3>{T.version}</h3>
          <p>
            {T.versionBuild} : <strong data-zone="version-build">{dateDuBuild()}</strong>
          </p>
          <button type="button" data-action="forcer-mise-a-jour" onClick={() => void forcerMiseAJour()}>
            {T.forcerMiseAJour}
          </button>
          <p className="aide">{T.forcerMiseAJourAide}</p>
        </section>
      </div>
    </div>
  );
}
