'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { appeller } from '@/lib/appels';
import { CATÉGORIES, labelCatégorie, dateLongue } from '@/lib/format';
import { Icône, P_MENAGE, P_JARDIN, P_PISCINE, P_COURSES, P_ACCUEIL, P_LINGE, P_ANIMAUX, P_AUTRE } from '@/lib/icones';

// ═══════════════════════════════════════════════════════════════════
// LES DEMANDES DE DEVIS (01/12 soir) — UNE PAGE, DEUX VISAGES :
// la conciergerie pose des demandes, compare les devis, CHOISIT (et
// la mission naît toute seule) ; le prestataire voit le bassin de sa
// zone et RÉPOND. Le paiement reste entre eux — la maison présente,
// ne chiffre pas.
// ═══════════════════════════════════════════════════════════════════

const ICÔNES: Record<string, string> = {
  animaux: P_ANIMAUX, menage: P_MENAGE, jardin: P_JARDIN,
  piscine: P_PISCINE, courses: P_COURSES, accueil: P_ACCUEIL, linge: P_LINGE,
};
const CLÉS = CATÉGORIES.filter((c) => !['mission', 'incident', 'autre'].includes(c.cle));

type Devis = {
  id: string; demande_id: string; prestataire_id: string; message: string | null; montant: string | null;
  delai: string | null; statut: string; choisi_le: string | null; cree_le: string;
  pros?: { enseigne: string | null; nom: string; slug: string | null } | null;
};
type Demande = {
  id: string; metier: string; ville: string; titre: string; description: string | null;
  prevue_le: string | null; statut: string; vue_le: string | null; cree_le: string;
  mandats?: { client_nom: string; lieu: string } | null;
  devis?: Devis[];
};
type MandatLéger = { id: string; client_nom: string; lieu: string; statut: string };

export default function PageDemandes() {
  const [famille, setFamille] = useState<'conciergerie' | 'prestataire'>('conciergerie');
  const [demandes, setDemandes] = useState<Demande[]>([]);
  const [bassin, setBassin] = useState<Demande[]>([]);
  const [mesDevis, setMesDevis] = useState<(Devis & { demandes: { titre: string; ville: string; statut: string } | null })[]>([]);
  const [vitrinePubliée, setVitrinePubliée] = useState(true);
  const [mandats, setMandats] = useState<MandatLéger[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [répondreÀ, setRépondreÀ] = useState<string | null>(null);
  const [naissance, setNaissance] = useState<{ titre: string; mission_id: string } | null>(null);

  // Le formulaire de demande
  const [metier, setMetier] = useState('');
  const [ville, setVille] = useState('');
  const [mandatId, setMandatId] = useState('');
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [prevue, setPrevue] = useState('');
  // Le formulaire de devis
  const [montant, setMontant] = useState('');
  const [delai, setDelai] = useState('');
  const [message, setMessage] = useState('');
  const [attente, setAttente] = useState(false);

  const charger = useCallback(async () => {
    try {
      const d = await appeller<any>('/api/demandes', undefined, 'GET');
      if (d.visage === 'prestataire') {
        setFamille('prestataire');
        setBassin(d.bassin ?? []);
        setMesDevis(d.mesDevis ?? []);
        setVitrinePubliée(Boolean(d.vitrinePubliée));
      } else {
        setFamille('conciergerie');
        setDemandes(d.demandes ?? []);
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'session');
    }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  // Les mandats actifs (pour lier la demande à un bien).
  useEffect(() => {
    appeller<{ mandats: MandatLéger[] }>('/api/pro/accueil', undefined, 'GET')
      .then((d) => setMandats((d.mandats ?? []).filter((m) => m.statut === 'actif')))
      .catch(() => {});
  }, []);

  const geste = async (corps: object, après?: () => void) => {
    setAttente(true); setErreur(null);
    try {
      await appeller('/api/demandes', corps);
      après?.();
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'échec');
    } finally { setAttente(false); }
  };

  // ══ LE VISAGE PRESTATAIRE : le bassin + ses devis ════════════════
  if (famille === 'prestataire') {
    const monDevis = (demandeId: string) => mesDevis.find((d) => d.demande_id === demandeId);
    return (
      <div className="mx-auto max-w-2xl pb-6">
        <h1 className="font-titre text-xl font-bold text-vert">Les demandes de ma zone</h1>
        <p className="mt-1 text-sm leading-relaxed text-graphite">
          Les conciergeries de vos villes cherchent vos métiers. Répondez avec votre devis —
          les premiers répondants sont souvent les choisis.
        </p>

        {!vitrinePubliée && (
          <div className="carte-preuve mt-4 p-5 text-center">
            <p className="text-sm leading-relaxed text-graphite">
              Publiez d&apos;abord votre vitrine — c&apos;est elle qui vous rend visible du bassin.
            </p>
            <Link href="/pro/vitrine" className="mt-3 inline-block rounded-full bg-vermillon px-5 py-2.5 font-titre text-sm font-semibold text-white">
              Publier ma vitrine
            </Link>
          </div>
        )}

        {bassin.length === 0 ? (
          <div className="carte-preuve mt-4 p-6 text-center">
            <p className="font-titre text-base font-bold text-vert">Le bassin attend</p>
            <p className="mt-1 text-sm leading-relaxed text-graphite">
              Aucune demande ouverte dans votre zone pour vos métiers — les premières
              conciergeries pilotes arrivent.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-3">
            {bassin.map((d) => {
              const mien = monDevis(d.id);
              return (
                <div key={d.id} className="carte-preuve p-5">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <b className="font-titre text-base text-vert">{d.titre}</b>
                    <span className="rounded-full bg-vert/10 px-2.5 py-0.5 text-[11px] font-semibold text-vert">{labelCatégorie(d.metier)}</span>
                    <span className="text-xs text-graphite">📍 {d.ville}</span>
                    {d.prevue_le && <span className="text-xs text-graphite">· {dateLongue(d.prevue_le)}</span>}
                  </div>
                  {d.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-graphite">{d.description}</p>}

                  {mien && (
                    <div className="mt-3 rounded-carte bg-pierre p-3">
                      <p className="horodatage text-[10px] tracking-widest text-vermillon">
                        {mien.statut === 'accepte' ? '✓ ACCEPTÉ' : mien.statut === 'ecarte' ? 'ÉCARTÉ' : '● PROPOSÉ'}
                        {mien.montant ? ` — ${mien.montant}` : ''}
                      </p>
                      {mien.statut === 'accepte' && (
                        <p className="mt-1 text-xs text-graphite">Votre mission est née — le lien /m vous attend dans votre boîte mail.</p>
                      )}
                    </div>
                  )}

                  {répondreÀ === d.id ? (
                    <div className="mt-3 grid gap-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input value={montant} onChange={(e) => setMontant(e.target.value)}
                          placeholder="Montant — ex. 45 €, 20 €/h"
                          className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
                        <input value={delai} onChange={(e) => setDelai(e.target.value)}
                          placeholder="Délai — ex. vendredi matin"
                          className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
                      </div>
                      <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3}
                        placeholder="Votre mot — ce que vous ferez, vos habitudes, vos références…"
                        className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
                      {erreur && <p className="text-sm text-vermillon">{erreur}</p>}
                      <div className="flex gap-2">
                        <button disabled={attente} onClick={() => geste(
                          { action: 'repondre', demande_id: d.id, montant, delai, message },
                          () => { setRépondreÀ(null); setMontant(''); setDelai(''); setMessage(''); },
                        )} className="rounded-full bg-vert px-5 py-2.5 font-titre text-sm font-semibold text-white shadow-carte disabled:opacity-50">
                          {mien ? 'Amender mon devis' : 'Envoyer mon devis'}
                        </button>
                        <button onClick={() => setRépondreÀ(null)}
                          className="rounded-full border-[1.5px] border-vert px-4 py-2.5 text-sm font-semibold text-vert">Annuler</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={() => { setRépondreÀ(d.id); if (mien) { setMontant(mien.montant ?? ''); setDelai(mien.delai ?? ''); setMessage(mien.message ?? ''); } }}
                      className="mt-3 rounded-full border-[1.5px] border-vert px-5 py-2.5 font-titre text-sm font-semibold text-vert transition hover:bg-vert/5">
                      {mien ? 'Amender mon devis' : 'Répondre avec un devis'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ══ LE VISAGE CONCIERGERIE : poser, comparer, choisir ═══════════
  return (
    <div className="mx-auto max-w-2xl pb-6">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="font-titre text-xl font-bold text-vert">Les demandes de devis</h1>
        <button onClick={() => setNouvelle((n) => !n)}
          className="rounded-full bg-vert px-4 py-2 font-titre text-sm font-semibold text-white shadow-carte">
          {nouvelle ? 'Fermer' : '+ Poser une demande'}
        </button>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-graphite">
        Décrivez le besoin — il tomne dans le bassin des prestataires de la zone. Comparez les
        devis, choisissez : <strong className="text-vert">la mission naît toute seule</strong>,
        porteuse du devis accepté.
      </p>

      {naissance && (
        <div className="carte-preuve mt-4 border-l-4 border-l-vermillon p-5">
          <p className="horodatage text-[10px] tracking-widest text-vermillon">MISSION NÉE</p>
          <p className="mt-1 text-sm text-graphite">
            « {naissance.titre} » vit maintenant dans vos missions — le prestataire a reçu son lien.
          </p>
          <Link href={`/pro/missions?m=${naissance.mission_id}`}
            className="mt-2 inline-block text-sm font-semibold text-vert underline underline-offset-2">
            → Voir la mission
          </Link>
        </div>
      )}

      {nouvelle && (
        <div className="carte-preuve mt-4 grid gap-3 p-5">
          <p className="text-sm font-bold text-vert">Quel métier ?</p>
          <div className="flex flex-wrap gap-1.5">
            {CLÉS.map((c) => (
              <button key={c.cle} type="button" onClick={() => setMetier(c.cle)}
                className={`flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${metier === c.cle ? 'bg-vert text-white' : 'border-[1.5px] border-vert/25 bg-white text-vert hover:border-vert'}`}>
                {ICÔNES[c.cle] && <Icône d={ICÔNES[c.cle]} taille={13} />}
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input value={ville} onChange={(e) => setVille(e.target.value)} placeholder="La ville — ex. Le Diamant"
              className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
            <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Le titre — ex. Ménage de sortie villa Oscar"
              className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
          </div>

          {!!mandats.length && (
            <div>
              <p className="text-sm font-bold text-vert">Pour quel bien ? <span className="font-normal text-graphite">(facultatif)</span></p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setMandatId('')}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${!mandatId ? 'bg-vert text-white' : 'border-[1.5px] border-vert/25 bg-white text-vert'}`}>
                  Sans bien précis
                </button>
                {mandats.map((m) => (
                  <button key={m.id} type="button" onClick={() => setMandatId(m.id)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${mandatId === m.id ? 'bg-vert text-white' : 'border-[1.5px] border-vert/25 bg-white text-vert'}`}>
                    {m.client_nom} · {m.lieu}
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3}
            placeholder="Le détail — surface, étage, ce qui est attendu, vos contraintes…"
            className="rounded-champ border border-pierre-sombre bg-white px-4 py-3 text-sm outline-none focus:border-vert" />
          <input type="date" value={prevue} onChange={(e) => setPrevue(e.target.value)}
            className="w-fit rounded-champ border border-pierre-sombre bg-white px-4 py-2.5 text-sm outline-none focus:border-vert" />

          {erreur && <p className="text-sm text-vermillon">{erreur}</p>}
          <div>
            <button disabled={attente || !metier || !ville.trim() || !titre.trim()}
              onClick={() => geste(
                { action: 'creer', metier, ville: ville.trim(), titre: titre.trim(), description, mandat_id: mandatId || null, prevue_le: prevue || null },
                () => { setNouvelle(false); setMetier(''); setVille(''); setTitre(''); setDescription(''); setPrevue(''); setMandatId(''); },
              )}
              className="rounded-full bg-vermillon px-5 py-3 font-titre text-sm font-semibold text-white shadow-carte disabled:opacity-50">
              {attente ? 'Envoi…' : 'Lancer la demande dans le bassin'}
            </button>
          </div>
        </div>
      )}

      {demandes.length === 0 ? (
        <div className="carte-preuve mt-4 p-6 text-center">
          <p className="font-titre text-base font-bold text-vert">Aucune demande encore</p>
          <p className="mt-1 text-sm text-graphite">Posez la première — le bassin des prestataires l&apos;attend.</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {demandes.map((d) => (
            <div key={d.id} className="carte-preuve p-5">
              <div className="flex flex-wrap items-baseline gap-2">
                <b className="font-titre text-base text-vert">{d.titre}</b>
                <span className="rounded-full bg-vert/10 px-2.5 py-0.5 text-[11px] font-semibold text-vert">{labelCatégorie(d.metier)}</span>
                <span className="text-xs text-graphite">📍 {d.ville}</span>
                {d.mandats && <span className="text-xs text-graphite">· {d.mandats.client_nom} — {d.mandats.lieu}</span>}
                <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[10px] font-bold ${d.statut === 'ouverte' ? 'bg-vermillon/10 text-vermillon' : 'bg-pierre-sombre text-graphite'}`}>
                  {d.statut === 'ouverte' ? '● OUVERTE' : d.statut === 'choisie' ? '✓ CHOISIE' : 'ANNULÉE'}
                </span>
              </div>
              {d.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-graphite">{d.description}</p>}

              {(d.devis ?? []).length > 0 && (
                <div className="mt-3 grid gap-2">
                  <p className="horodatage text-[10px] tracking-widest text-vermillon">LES DEVIS REÇUS</p>
                  {(d.devis ?? []).map((v) => (
                    <div key={v.id} className={`rounded-carte border p-3 ${v.statut === 'accepte' ? 'border-vert bg-vert/5' : v.statut === 'ecarte' ? 'border-pierre-sombre bg-pierre opacity-60' : 'border-pierre-sombre bg-white'}`}>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <b className="text-sm text-vert">{v.pros?.enseigne ?? v.pros?.nom ?? 'Prestataire'}</b>
                        {v.montant && <span className="font-titre text-base font-bold text-encre">{v.montant}</span>}
                        {v.delai && <span className="text-xs text-graphite">· {v.delai}</span>}
                        {v.pros?.slug && (
                          <a href={`/prestataire/${v.pros.slug}`} target="_blank" rel="noopener noreferrer"
                            className="text-xs font-semibold text-vert underline underline-offset-2">↗ la vitrine</a>
                        )}
                      </div>
                      {v.message && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-graphite">{v.message}</p>}
                      {d.statut === 'ouverte' && v.statut === 'propose' && (
                        <button disabled={attente}
                          onClick={() => appeller<{ mission_id: string }>('/api/demandes', { action: 'choisir', devis_id: v.id })
                            .then((r) => { setNaissance({ titre: d.titre, mission_id: r.mission_id }); return charger(); })
                            .catch((e) => setErreur(e instanceof Error ? e.message : 'échec'))}
                          className="mt-2 rounded-full bg-vermillon px-4 py-2 font-titre text-xs font-semibold text-white shadow-carte disabled:opacity-50">
                          Choisir ce devis — la mission naît
                        </button>
                      )}
                      {v.statut === 'accepte' && <p className="horodatage mt-1 text-[10px] tracking-widest text-vert">✓ CHOISI</p>}
                    </div>
                  ))}
                </div>
              )}

              {d.statut === 'ouverte' && (d.devis ?? []).length === 0 && (
                <p className="mt-2 text-xs text-graphite">En attente dans le bassin… les prestataires de la zone sont prévenus.</p>
              )}
              {d.statut === 'ouverte' && (
                <button disabled={attente} onClick={() => geste({ action: 'annuler', demande_id: d.id })}
                  className="mt-2 text-xs font-semibold text-graphite underline underline-offset-2">
                  Annuler la demande
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
