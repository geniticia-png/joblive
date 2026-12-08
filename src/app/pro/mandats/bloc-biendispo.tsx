'use client';

import { useState } from 'react';
import { appeller } from '@/lib/appels';
import {
  RUBRIQUES_DEFAUT_INTERVENANT,
  RUBRIQUES_LIVRET,
  TOUTES_RUBRIQUES_LIVRET,
  type BienBiendispoAnnuaire,
  type BienBiendispoSnap,
  type RubriqueLivret,
} from '@/lib/livret-biendispo';

// ═══════════════════════════════════════════════════════════════════
// BlocBiendispo — CARTE « LE BIEN BIENDISPO — LIVRET D'ACCUEIL »
// dans /pro/mandats. Miroir du bloc RésaCap, avec 2 doses indépendantes
// par cible et par rubrique (Propriétaire /j et Intervenants /m).
// ═══════════════════════════════════════════════════════════════════

export type MandatLivretFields = {
  id: string;
  bien_biendispo: BienBiendispoSnap | null;
  livret_proprietaire_visible: boolean;
  livret_proprietaire_rubriques: RubriqueLivret[] | null;
  livret_intervenant_visible: boolean;
  livret_intervenant_rubriques: RubriqueLivret[] | null;
};

function filtrerBiens(biens: BienBiendispoAnnuaire[], q: string): BienBiendispoAnnuaire[] {
  const plat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const a = plat(q.trim());
  if (!a) return biens;
  return biens.filter((b) => plat(`${b.titre} ${b.ville ?? ''}`).includes(a));
}

export function BlocBiendispo({
  mandat,
  emailInitial,
  biensCache,
  onBiensCharges,
  onChange,
}: {
  mandat: MandatLivretFields;
  emailInitial: string | null;
  biensCache: BienBiendispoAnnuaire[] | null;
  onBiensCharges: (biens: BienBiendispoAnnuaire[], email: string) => void;
  onChange: () => Promise<void>;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [changerEmail, setChangerEmail] = useState(false);
  const [emailSaisi, setEmailSaisi] = useState(emailInitial ?? '');
  const [recherche, setRecherche] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const infoBienLie =
    mandat.bien_biendispo && biensCache
      ? biensCache.find((b) => b.id === mandat.bien_biendispo!.id) ?? null
      : null;

  const rubriquesBiendispo = infoBienLie ? infoBienLie.rubriques_autorisees : null;

  async function chargerBiens() {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await appeller<{ biens: BienBiendispoAnnuaire[]; email: string }>(
        '/api/pro/biendispo',
        { action: 'biens' }
      );
      onBiensCharges(r.biens ?? [], r.email);
      if ((r.biens ?? []).length === 0) {
        setErreur('Aucun hébergement trouvé sur ce compte Biendispo.');
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Biendispo ne répond pas.');
    } finally {
      setEnCours(false);
    }
  }

  async function ouvrirSelecteur() {
    setOuvert(true);
    setRecherche('');
    setChangerEmail(false);
    setErreur(null);
    if (!biensCache) {
      await chargerBiens();
    }
  }

  async function poserEmail() {
    if (!emailSaisi.trim()) return;
    setEnCours(true);
    setErreur(null);
    try {
      await appeller('/api/pro/biendispo', { action: 'email', email: emailSaisi.trim() });
      setChangerEmail(false);
      await chargerBiens();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur enregistrement email.');
      setEnCours(false);
    }
  }

  async function lierBien(bien: BienBiendispoSnap | null) {
    setEnCours(true);
    setErreur(null);
    try {
      await appeller('/api/pro/biendispo', { action: 'lier', mandat_id: mandat.id, bien });
      setOuvert(false);
      await onChange();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur liaison.');
    } finally {
      setEnCours(false);
    }
  }

  async function reglerDose(patch: {
    livret_proprietaire_visible?: boolean;
    livret_proprietaire_rubriques?: RubriqueLivret[] | null;
    livret_intervenant_visible?: boolean;
    livret_intervenant_rubriques?: RubriqueLivret[] | null;
  }) {
    setEnCours(true);
    setErreur(null);
    try {
      await appeller('/api/pro/biendispo', {
        action: 'regler-livret',
        mandat_id: mandat.id,
        ...patch,
      });
      await onChange();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Erreur réglage.');
    } finally {
      setEnCours(false);
    }
  }

  const rubriquesProprioActives =
    mandat.livret_proprietaire_rubriques ?? TOUTES_RUBRIQUES_LIVRET;
  const rubriquesIntervActives =
    mandat.livret_intervenant_rubriques ?? RUBRIQUES_DEFAUT_INTERVENANT;

  function basculerRubrique(
    cible: 'proprio' | 'interv',
    cle: RubriqueLivret
  ) {
    const courantes = cible === 'proprio' ? rubriquesProprioActives : rubriquesIntervActives;
    const suivantes = courantes.includes(cle)
      ? courantes.filter((r) => r !== cle)
      : [...courantes, cle];
    if (cible === 'proprio') {
      reglerDose({ livret_proprietaire_rubriques: suivantes });
    } else {
      reglerDose({ livret_intervenant_rubriques: suivantes });
    }
  }

  return (
    <div className="mt-3 rounded-carte bg-pierre p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-vert">
          Le bien Biendispo — livret d&apos;accueil
        </p>
        {mandat.bien_biendispo && !biensCache && (
          <button
            type="button"
            onClick={chargerBiens}
            disabled={enCours}
            className="text-[11px] font-bold text-vert hover:underline"
          >
            actualiser
          </button>
        )}
      </div>

      {erreur && <p className="mt-2 text-xs text-vermillon">{erreur}</p>}

      {mandat.bien_biendispo ? (
        <>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-champ bg-white px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-encre">
                {mandat.bien_biendispo.titre}
                {mandat.bien_biendispo.ville ? ` · ${mandat.bien_biendispo.ville}` : ''}
              </p>
              {infoBienLie && (
                <p className="text-[11px] text-graphite">
                  {infoBienLie.partage_actif
                    ? infoBienLie.livret_rempli
                      ? `Partage actif côté Biendispo (${infoBienLie.rubriques_autorisees.length} rubrique${infoBienLie.rubriques_autorisees.length > 1 ? 's' : ''})`
                      : 'Partage actif — livret encore vide côté Biendispo'
                    : 'Partage fermé côté Biendispo (activez-le dans l’onglet LIVRET)'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => lierBien(null)}
              disabled={enCours}
              className="shrink-0 text-xs font-bold text-vermillon"
            >
              délier
            </button>
          </div>

          {/* ── DOSE 1 : JOURNAL PROPRIÉTAIRE (/j/[code]) ── */}
          <div className="mt-3 rounded-champ border border-pierre-sombre bg-white p-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-encre">
                Journal propriétaire (/j)
                <span className="block text-[11px] font-normal text-graphite">
                  Montrer le livret préparé pour les voyageurs
                </span>
              </span>
              <input
                type="checkbox"
                checked={mandat.livret_proprietaire_visible}
                disabled={enCours}
                onChange={(e) =>
                  reglerDose({ livret_proprietaire_visible: e.target.checked })
                }
                className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-pierre-sombre transition checked:bg-vert after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition checked:after:translate-x-5"
              />
            </label>
            {mandat.livret_proprietaire_visible && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-pierre-sombre pt-2.5">
                {RUBRIQUES_LIVRET.map((r) => {
                  const autoriseeBiendispo =
                    rubriquesBiendispo === null || rubriquesBiendispo.includes(r.cle);
                  const actif = autoriseeBiendispo && rubriquesProprioActives.includes(r.cle);
                  return (
                    <button
                      key={r.cle}
                      type="button"
                      disabled={enCours || !autoriseeBiendispo}
                      title={
                        autoriseeBiendispo
                          ? r.detail
                          : 'Rubrique coupée côté Biendispo (onglet LIVRET)'
                      }
                      onClick={() => basculerRubrique('proprio', r.cle)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        !autoriseeBiendispo
                          ? 'cursor-not-allowed border-pierre-sombre bg-pierre text-graphite/50 line-through'
                          : actif
                            ? 'border-vert bg-vert text-white'
                            : 'border-pierre-sombre bg-white text-graphite'
                      }`}
                    >
                      {r.label} {actif ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── DOSE 2 : INTERVENANTS TERRAIN (/m/[jeton], APRÈS ACCEPTATION) ── */}
          <div className="mt-2.5 rounded-champ border border-pierre-sombre bg-white p-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-encre">
                Intervenants terrain (/m)
                <span className="block text-[11px] font-normal text-graphite">
                  Infos pratiques visibles uniquement après acceptation de la mission
                </span>
              </span>
              <input
                type="checkbox"
                checked={mandat.livret_intervenant_visible}
                disabled={enCours}
                onChange={(e) =>
                  reglerDose({ livret_intervenant_visible: e.target.checked })
                }
                className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-pierre-sombre transition checked:bg-vert after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition checked:after:translate-x-5"
              />
            </label>
            {mandat.livret_intervenant_visible && (
              <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-pierre-sombre pt-2.5">
                {RUBRIQUES_LIVRET.map((r) => {
                  const autoriseeBiendispo =
                    rubriquesBiendispo === null || rubriquesBiendispo.includes(r.cle);
                  const actif = autoriseeBiendispo && rubriquesIntervActives.includes(r.cle);
                  return (
                    <button
                      key={r.cle}
                      type="button"
                      disabled={enCours || !autoriseeBiendispo}
                      title={
                        autoriseeBiendispo
                          ? r.detail
                          : 'Rubrique coupée côté Biendispo (onglet LIVRET)'
                      }
                      onClick={() => basculerRubrique('interv', r.cle)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        !autoriseeBiendispo
                          ? 'cursor-not-allowed border-pierre-sombre bg-pierre text-graphite/50 line-through'
                          : actif
                            ? 'border-vert bg-vert text-white'
                            : 'border-pierre-sombre bg-white text-graphite'
                      }`}
                    >
                      {r.label} {actif ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : ouvert ? (
        <div className="mt-2">
          {changerEmail ? (
            <>
              <p className="text-xs leading-relaxed text-graphite">
                Email de votre compte Biendispo (par défaut le même que votre compte Joblive).
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  value={emailSaisi}
                  onChange={(e) => setEmailSaisi(e.target.value)}
                  placeholder="conciergerie@exemple.fr"
                  aria-label="Email du compte Biendispo"
                  className="min-w-0 flex-1 rounded-champ border border-pierre-sombre bg-white px-3 py-2 text-sm outline-none focus:border-vert"
                />
                <button
                  type="button"
                  onClick={poserEmail}
                  disabled={enCours || !emailSaisi.trim()}
                  className="shrink-0 rounded-full bg-vert px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Chercher
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-xs text-graphite">
                  Compte Biendispo : <span className="font-semibold">{emailInitial ?? '—'}</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setChangerEmail(true);
                    setEmailSaisi(emailInitial ?? '');
                  }}
                  className="shrink-0 text-xs font-bold text-vert"
                >
                  changer
                </button>
              </div>
              {enCours && <p className="mt-2 text-xs text-graphite">Chargement…</p>}
              {biensCache && biensCache.length > 8 && (
                <input
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un hébergement Biendispo…"
                  className="mt-2 w-full rounded-champ border border-pierre-sombre bg-white px-3 py-2 text-sm outline-none focus:border-vert"
                />
              )}
              {biensCache &&
                filtrerBiens(biensCache, recherche)
                  .slice(0, 8)
                  .map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => lierBien({ id: b.id, titre: b.titre, ville: b.ville })}
                      className="mt-2 block w-full rounded-champ border border-pierre-sombre bg-white px-3 py-2.5 text-left transition hover:bg-vert-voile"
                    >
                      <p className="truncate text-sm font-semibold text-vert">
                        {b.titre}
                        {b.ville ? ` · ${b.ville}` : ''}
                      </p>
                      <p className="text-[11px] text-graphite">
                        {b.partage_actif
                          ? b.livret_rempli
                            ? `Livret prêt · ${b.rubriques_autorisees.length} rubrique(s) partagée(s)`
                            : 'Partage actif · livret à compléter'
                          : 'Partage Joblive non encore activé dans Biendispo'}
                      </p>
                    </button>
                  ))}
            </>
          )}
          <button
            type="button"
            onClick={() => setOuvert(false)}
            className="mt-2 w-full py-1 text-xs font-bold text-graphite"
          >
            annuler
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={ouvrirSelecteur}
          className="mt-2 w-full rounded-full border border-vert py-2 text-xs font-bold text-vert transition hover:bg-vert-voile"
        >
          + Lier un bien Biendispo (livret d&apos;accueil)
        </button>
      )}
    </div>
  );
}
