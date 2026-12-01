'use client';

// LA NAV BASSE — un seul composant pour toutes les pages (les quatre
// copies duplicuées meurent ici). LE BADGE MISSIONS compte le travail
// indirect terminé que le pro n'a pas encore ouvert : le centre voit
// sans chercher (verdict direction du 20/11 — le client voyait, pas
// la conciergerie).
// (01/12) LA FAMILLE DÉCIDE DES PORTES : les prestataires voient
// « Ma vitrine » — c'est leur boutique ; les conciergeries gardent
// leurs quatre onglets (Mandats & codes, Catalogue).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { appeller } from '@/lib/appels';
import { Icône, P_JOURNAL, P_CLE, P_LIVRE, P_EQUIPE, P_OEIL_LIVE, P_LANCER } from '@/lib/icones';

export function NavPro() {
  const chemin = usePathname();
  const [àRegarder, setÀRegarder] = useState(0);
  const [famille, setFamille] = useState<'conciergerie' | 'prestataire'>('conciergerie');
  // (01/12) LE BADGE DU BASSIN — les demandes ouvertes de la zone du
  // prestataire : le poignet vibre quand le bassin reçoit.
  const [dansLeBassin, setDansLeBassin] = useState(0);

  useEffect(() => {
    appeller<{ pro: { famille: 'conciergerie' | 'prestataire' } }>('/api/moi', undefined, 'GET')
      .then((d) => setFamille(d.pro?.famille ?? 'conciergerie'))
      .catch(() => {});
  }, []);

  const chargerBassin = useCallback(() => {
    appeller<{ visage: string; bassin: unknown[] }>('/api/demandes', undefined, 'GET')
      .then((d) => { if (d.visage === 'prestataire') setDansLeBassin((d.bassin ?? []).length); })
      .catch(() => {});
  }, []);
  useEffect(() => { chargerBassin(); }, [chargerBassin, chemin]);

  const chargerBadge = useCallback(() => {
    appeller<{ missions: { statut: string; vue_le: string | null }[] }>('/api/missions', undefined, 'GET')
      .then((d) => setÀRegarder((d.missions ?? []).filter((m) => m.statut === 'faite' && !m.vue_le).length))
      .catch(() => {});
  }, []);

  useEffect(() => { chargerBadge(); }, [chargerBadge, chemin]);
  // la page missions crie « joblive:missions » après chaque geste :
  // le badge s'éteint sans attendre la navigation.
  useEffect(() => {
    window.addEventListener('joblive:missions', chargerBadge);
    return () => window.removeEventListener('joblive:missions', chargerBadge);
  }, [chargerBadge]);

  const onglet = (href: string) =>
    `flex flex-1 flex-col items-center gap-0.5 py-2.5 transition ${chemin === href ? 'text-vert' : 'text-graphite hover:text-vert'}`;

  return (
    <nav className="fixed inset-x-0 bottom-0 border-t border-pierre-sombre bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl">
        <Link href="/pro" className={onglet('/pro')}>
          <Icône d={P_JOURNAL} taille={20} />
          <span className="text-[10px] font-bold">Journal</span>
        </Link>
        {famille === 'prestataire' ? (
          <Link href="/pro/vitrine" className={onglet('/pro/vitrine')}>
            <Icône d={P_OEIL_LIVE} taille={20} />
            <span className="text-[10px] font-bold">Ma vitrine</span>
          </Link>
        ) : (
          <>
            <Link href="/pro/mandats" className={onglet('/pro/mandats')}>
              <Icône d={P_CLE} taille={20} />
              <span className="text-[10px] font-bold">Mandats &amp; codes</span>
            </Link>
            <Link href="/pro/catalogue" className={onglet('/pro/catalogue')}>
              <Icône d={P_LIVRE} taille={20} />
              <span className="text-[10px] font-bold">Catalogue</span>
            </Link>
          </>
        )}
        {/* (01/12) LES DEMANDES DE DEVIS — le bassin des deux côtés :
            la conciergerie pose et choisit, le prestataire répond. */}
        <Link href="/pro/demandes" className={onglet('/pro/demandes')}>
          <span className="relative">
            <Icône d={P_LANCER} taille={20} />
            {famille === 'prestataire' && dansLeBassin > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-vermillon px-1 text-[9px] font-bold text-white">
                {dansLeBassin}
              </span>
            )}
          </span>
          <span className="text-[10px] font-bold">Demandes</span>
        </Link>
        <Link href="/pro/missions" className={onglet('/pro/missions')}>
          <span className="relative">
            <Icône d={P_EQUIPE} taille={20} />
            {àRegarder > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-vermillon px-1 text-[9px] font-bold text-white">
                {àRegarder}
              </span>
            )}
          </span>
          <span className="text-[10px] font-bold">Missions</span>
        </Link>
      </div>
    </nav>
  );
}
