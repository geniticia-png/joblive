'use client';

import { useState } from 'react';
import type { LivretBiendispo } from '@/lib/livret-biendispo';

// ═══════════════════════════════════════════════════════════════════
// LivretCarte — LA CARTE DU LIVRET D'ACCUEIL DANS JOBLIVE (08/12).
// Charte maison : vert forêt #123F3D · pierre #F4F5F3 · encre #191C1B.
// Affiche uniquement les rubriques reçues du serveur (déjà filtrées
// par Biendispo puis par la dose du mandat).
// ═══════════════════════════════════════════════════════════════════

export function LivretCarte({
  titre = "Livret d'accueil",
  sousTitre,
  bienTitre,
  livret,
  ouvertParDefaut = false,
  badge,
}: {
  titre?: string;
  sousTitre?: string;
  bienTitre?: string | null;
  livret: LivretBiendispo;
  ouvertParDefaut?: boolean;
  badge?: string;
}) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  const [copie, setCopie] = useState<string | null>(null);

  async function copier(cle: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopie(cle);
      setTimeout(() => setCopie((prev) => (prev === cle ? null : prev)), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  }

  return (
    <section className="carte-preuve mt-5 overflow-hidden">
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-pierre/60"
      >
        <div className="min-w-0">
          <p className="horodatage text-[10px] font-bold uppercase tracking-[0.18em] text-vert">
            {titre}
            {badge ? ` · ${badge}` : ''}
          </p>
          <p className="mt-0.5 truncate font-titre text-sm font-bold text-encre">
            {bienTitre || sousTitre || 'Informations pratiques du logement'}
          </p>
          {sousTitre && bienTitre && (
            <p className="mt-0.5 text-xs text-graphite">{sousTitre}</p>
          )}
        </div>
        <span className="shrink-0 rounded-full border border-pierre-sombre bg-pierre px-3 py-1 text-[11px] font-bold text-vert">
          {ouvert ? 'Refermer ▲' : 'Consulter ▼'}
        </span>
      </button>

      {ouvert && (
        <div className="space-y-4 border-t border-pierre-sombre px-4 py-4 text-sm">
          {/* Horaires & accueil */}
          {(livret.arrivee_heure || livret.depart_heure) && (
            <div className="grid grid-cols-2 gap-2">
              {livret.arrivee_heure && (
                <div className="rounded-champ bg-pierre px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-graphite">Arrivée</p>
                  <p className="mt-0.5 text-xs font-bold text-encre">{livret.arrivee_heure}</p>
                </div>
              )}
              {livret.depart_heure && (
                <div className="rounded-champ bg-pierre px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-graphite">Départ</p>
                  <p className="mt-0.5 text-xs font-bold text-encre">{livret.depart_heure}</p>
                </div>
              )}
            </div>
          )}

          {livret.accueil && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-vert">Bienvenue</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-encre">
                {livret.accueil}
              </p>
            </div>
          )}

          {/* Accès & clés */}
          {livret.acces && (
            <div className="rounded-champ bg-pierre p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-vert">Accès &amp; clés</p>
                <button
                  type="button"
                  onClick={() => copier('acces', livret.acces!)}
                  className="text-[11px] font-bold text-vert underline-offset-2 hover:underline"
                >
                  {copie === 'acces' ? 'Copié ✓' : 'Copier'}
                </button>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-encre">
                {livret.acces}
              </p>
            </div>
          )}

          {/* Wi-Fi */}
          {livret.wifi && (livret.wifi.reseau || livret.wifi.mdp || livret.wifi.notes) && (
            <div className="rounded-champ border border-vert/20 bg-vert-voile p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-vert">Wi-Fi</p>
              {livret.wifi.reseau && (
                <p className="mt-1 text-xs text-graphite">
                  Réseau : <span className="font-mono font-bold text-encre">{livret.wifi.reseau}</span>
                </p>
              )}
              {livret.wifi.mdp && (
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <p className="break-all text-xs text-graphite">
                    Mot de passe : <span className="font-mono font-bold text-encre">{livret.wifi.mdp}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => copier('wifi', livret.wifi!.mdp!)}
                    className="shrink-0 rounded-full bg-vert px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    {copie === 'wifi' ? 'Copié ✓' : 'Copier'}
                  </button>
                </div>
              )}
              {livret.wifi.notes && (
                <p className="mt-1 text-xs text-graphite">{livret.wifi.notes}</p>
              )}
            </div>
          )}

          {/* Appareils */}
          {livret.appareils && livret.appareils.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-vert">
                Appareils &amp; modes d&apos;emploi
              </p>
              <ul className="mt-1.5 space-y-2">
                {livret.appareils.map((a, i) => (
                  <li key={i} className="rounded-champ bg-pierre px-3 py-2">
                    <p className="text-xs font-bold text-encre">{a.nom}</p>
                    {a.note && (
                      <p className="mt-0.5 whitespace-pre-line text-xs text-graphite">{a.note}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Règles & départ */}
          {((livret.regles && livret.regles.length > 0) ||
            (livret.depart && livret.depart.length > 0)) && (
            <div className="space-y-2.5">
              {livret.regles && livret.regles.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-vert">
                    Règles du logement
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-encre">
                    {livret.regles.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              {livret.depart && livret.depart.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-vert">
                    Consignes de départ
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-encre">
                    {livret.depart.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Autour du logement */}
          {livret.quartier && livret.quartier.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-vert">
                Autour du logement
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {livret.quartier.map((q, i) => (
                  <li key={i} className="rounded-champ bg-pierre px-3 py-2">
                    <p className="text-xs font-bold text-encre">{q.nom}</p>
                    {q.note && <p className="mt-0.5 text-xs text-graphite">{q.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Contacts utiles */}
          {livret.contacts && livret.contacts.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-vert">
                Contacts utiles
              </p>
              <div className="mt-1.5 space-y-1.5">
                {livret.contacts.map((c, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-champ bg-pierre px-3 py-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-encre">{c.nom}</p>
                      {c.note && <p className="text-[11px] text-graphite">{c.note}</p>}
                    </div>
                    {c.tel && (
                      <a
                        href={`tel:${c.tel.replace(/[^+\d]/g, '')}`}
                        className="rounded-full bg-vert px-3 py-1 text-[11px] font-bold text-white"
                      >
                        {c.tel}
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
