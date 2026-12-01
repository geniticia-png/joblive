import { NextResponse } from 'next/server';
import { proDeLaRequête } from '@/lib/auth';
import { getSupabaseService } from '@/lib/supabase';
import { CATÉGORIES, labelCatégorie } from '@/lib/format';
import {
  lettreDemandeDansLaZone,
  lettreDevisReçu,
  lettreDevisChoisi,
} from '@/lib/courriel';

// ═══════════════════════════════════════════════════════════════════
// LES DEMANDES DE DEVIS (01/12 soir, étape ② du bassin) — la
// conversation d'avant la mission. DEUX VISAGES par famille :
//   · la CONCIERGERIE pose des demandes, reçoit des devis, CHOISIT ;
//   · le PRESTATAIRE voit le bassin de sa zone (villes × métiers de
//     sa vitrine publiée) et RÉPOND (message + montant + délai).
// LE GESTE `choisir` FAIT NAÎTRE : le devis accepté (les autres
// écartés), le TIERS relié au compte prestataire (le lien « pioché
// dans l'annuaire »), et la MISSION PORTEUSE DU DEVIS (prix =
// montant, conditions = message, jeton /m) — le pipeline existant
// fait le reste. Le paiement reste entre eux : montant est un texte
// libre, la maison ne chiffre pas.
// ═══════════════════════════════════════════════════════════════════

const CONSONNES = 'BCDFGHJKLMNPQRTVWXYZ';
const CHIFFRES = '2346789';
function jetonNu(): string {
  let j = '';
  for (let i = 0; i < 8; i++) {
    j += i % 2 === 0 ? CONSONNES[Math.floor(Math.random() * CONSONNES.length)] : CHIFFRES[Math.floor(Math.random() * CHIFFRES.length)];
  }
  return j;
}

const clésValides = CATÉGORIES.map((c) => c.cle as string);
const URL_MAISON = () => process.env.NEXT_PUBLIC_URL_MAISON ?? 'https://joblive.app';

export async function GET(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const sb = getSupabaseService();

  // ── LE VISAGE CONCIERGERIE : ses demandes + les devis reçus ──────
  if (pro.famille !== 'prestataire') {
    const { data: demandes } = await sb.from('demandes')
      .select(`id, metier, ville, titre, description, prevue_le, statut, fermee_le, vue_le, cree_le, mandats(client_nom, lieu),
               devis(id, prestataire_id, message, montant, delai, statut, choisi_le, cree_le, pros!devis_prestataire_id_fkey(enseigne, nom, slug, telephone))`)
      .eq('pro_id', pro.id)
      .order('cree_le', { ascending: false })
      .limit(100);
    return NextResponse.json({ visage: 'conciergerie', demandes: demandes ?? [] });
  }

  // ── LE VISAGE PRESTATAIRE : le bassin de sa zone + ses devis ─────
  const { data: moi } = await sb.from('pros')
    .select('villes, metiers, vitrine_publique').eq('id', pro.id).maybeSingle();
  const villes = (moi?.villes as string[] | null) ?? [];
  const metiers = (moi?.metiers as string[] | null) ?? [];
  const { data: bassin } = await sb.from('demandes')
    .select(`id, metier, ville, titre, description, prevue_le, statut, cree_le, mandats(client_nom, lieu),
             devis(id, prestataire_id, message, montant, delai, statut, choisi_le, cree_le)`)
    .eq('statut', 'ouverte')
    .order('cree_le', { ascending: false })
    .limit(100);
  // LA GARDE DU BASSIN : la demande vit dans MA zone (ville) et MON
  // métier — filtrée en mémoire, la base ne connaît que l'ouverte.
  const lesMiennes = (bassin ?? []).filter((d: any) =>
    villes.includes(d.ville) && metiers.includes(d.metier));
  // Mes devis sur les demandes choisies aussi (voir l'acceptation).
  const { data: mesDevis } = await sb.from('devis')
    .select(`id, demande_id, message, montant, delai, statut, choisi_le, cree_le, demandes(id, titre, ville, statut)`)
    .eq('prestataire_id', pro.id)
    .order('cree_le', { ascending: false })
    .limit(100);
  return NextResponse.json({
    visage: 'prestataire',
    bassin: lesMiennes,
    mesDevis: mesDevis ?? [],
    vitrinePubliée: Boolean(moi?.vitrine_publique),
  });
}

export async function POST(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  const sb = getSupabaseService();
  const corps = await req.json().catch(() => ({}));

  // ── CRÉER (la conciergerie pose une demande) ─────────────────────
  if (corps.action === 'creer') {
    if (pro.famille === 'prestataire') {
      return NextResponse.json({ erreur: 'Ce sont les conciergeries qui demandent, les prestataires répondent.' }, { status: 403 });
    }
    const metier = clésValides.includes(corps.metier) ? corps.metier : '';
    const ville = String(corps.ville ?? '').trim().slice(0, 120);
    const titre = String(corps.titre ?? '').trim().slice(0, 200);
    if (!metier || !ville || !titre) {
      return NextResponse.json({ erreur: 'le métier, la ville et le titre sont requis' }, { status: 400 });
    }
    const mandatId = typeof corps.mandat_id === 'string' && corps.mandat_id ? corps.mandat_id : null;
    if (mandatId) {
      const { data: mandat } = await sb.from('mandats').select('id').eq('id', mandatId).eq('pro_id', pro.id).maybeSingle();
      if (!mandat) return NextResponse.json({ erreur: 'mandat inconnu' }, { status: 404 });
    }
    const { data: demande, error } = await sb.from('demandes').insert({
      pro_id: pro.id, mandat_id: mandatId, metier, ville, titre,
      description: String(corps.description ?? '').trim().slice(0, 2000) || null,
      prevue_le: typeof corps.prevue_le === 'string' && corps.prevue_le ? corps.prevue_le : null,
    }).select('id, metier, ville, titre').single();
    if (error || !demande) return NextResponse.json({ erreur: 'base' }, { status: 500 });

    // LA LETTRE AUX PRESTATAIRES DE LA ZONE — vitrine publiée, la
    // ville et le métier chez eux. Silence si personne (l'annuaire
    // se sèmera) ; jamais bloquant.
    const { data: zone } = await sb.from('pros')
      .select('email, enseigne, nom')
      .eq('famille', 'prestataire').eq('vitrine_publique', true)
      .contains('villes', [ville]).contains('metiers', [metier])
      .limit(50);
    for (const p of (zone ?? []) as any[]) {
      lettreDemandeDansLaZone({
        vers: p.email, enseigne: p.enseigne ?? p.nom ?? '',
        metier: labelCatégorie(metier), ville, titre: demande.titre,
        url: `${URL_MAISON()}/pro/demandes`,
      });
    }
    return NextResponse.json({ ok: true, demande, prévenus: (zone ?? []).length });
  }

  // ── RÉPONDRE (le prestataire pose ou amende SON devis) ───────────
  if (corps.action === 'repondre') {
    if (pro.famille !== 'prestataire') {
      return NextResponse.json({ erreur: 'Ce sont les prestataires qui répondent.' }, { status: 403 });
    }
    const { data: moi } = await sb.from('pros')
      .select('vitrine_publique, villes, metiers, enseigne, nom').eq('id', pro.id).maybeSingle();
    if (!moi?.vitrine_publique) {
      return NextResponse.json({ erreur: 'Publiez d\'abord votre vitrine — c\'est elle qui vous rend visible du bassin.' }, { status: 403 });
    }
    const demandeId = String(corps.demande_id ?? '');
    const { data: demande } = await sb.from('demandes')
      .select('id, statut, ville, metier, titre, pro_id, pros(email, enseigne, nom)')
      .eq('id', demandeId).maybeSingle() as any;
    if (!demande || demande.statut !== 'ouverte') {
      return NextResponse.json({ erreur: 'Cette demande n\'est plus ouverte.' }, { status: 404 });
    }
    if (!((moi.villes as string[]).includes(demande.ville)) || !((moi.metiers as string[]).includes(demande.metier))) {
      return NextResponse.json({ erreur: 'Cette demande vit hors de votre zone.' }, { status: 403 });
    }
    const montant = String(corps.montant ?? '').trim().slice(0, 60) || null;
    const delai = String(corps.delai ?? '').trim().slice(0, 120) || null;
    const message = String(corps.message ?? '').trim().slice(0, 2000) || null;
    // Un devis par demande — l'amende, jamais le double.
    const { data: existant } = await sb.from('devis')
      .select('id').eq('demande_id', demandeId).eq('prestataire_id', pro.id).maybeSingle();
    if (existant) {
      const { error } = await sb.from('devis')
        .update({ montant, delai, message }).eq('id', existant.id);
      if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    } else {
      const { error } = await sb.from('devis')
        .insert({ demande_id: demandeId, prestataire_id: pro.id, montant, delai, message });
      if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
      // La lettre à la conciergerie (première réponse seulement).
      lettreDevisReçu({
        vers: demande.pros?.email ?? '',
        enseigne: (moi.enseigne as string) ?? moi.nom ?? 'Un prestataire',
        montant, titre: demande.titre, url: `${URL_MAISON()}/pro/demandes`,
      });
    }
    return NextResponse.json({ ok: true, amendé: Boolean(existant) });
  }

  // ── CHOISIR (le geste qui fait naître la mission) ────────────────
  if (corps.action === 'choisir') {
    if (pro.famille === 'prestataire') {
      return NextResponse.json({ erreur: 'Le choix appartient à la conciergerie.' }, { status: 403 });
    }
    const devisId = String(corps.devis_id ?? '');
    const { data: devis } = await sb.from('devis')
      .select('id, demande_id, prestataire_id, message, montant, delai, statut, demandes(id, pro_id, mandat_id, metier, ville, titre, description, prevue_le, statut), pros(enseigne, nom, telephone, email)')
      .eq('id', devisId).maybeSingle() as any;
    if (!devis || devis.statut !== 'propose') {
      return NextResponse.json({ erreur: 'Ce devis ne se choisit plus.' }, { status: 404 });
    }
    const demande = devis.demandes;
    if (!demande || demande.pro_id !== pro.id || demande.statut !== 'ouverte') {
      return NextResponse.json({ erreur: 'Cette demande n\'est plus ouverte.' }, { status: 403 });
    }
    const prestataire = devis.pros;

    // ① LE TIERS NAÎT DE L'ANNUAIRE — relié au compte (le lien gravé).
    const nomTiers = (prestataire?.enseigne as string) || prestataire?.nom || 'Prestataire';
    const { data: tier, error: errTier } = await sb.from('tiers')
      .insert({ pro_id: pro.id, nom: nomTiers, role: 'prestataire', telephone: prestataire?.telephone ?? null, compte_pro_id: devis.prestataire_id })
      .select('id').single();
    if (errTier || !tier) return NextResponse.json({ erreur: 'base (tiers)' }, { status: 500 });

    // ② LA MISSION NAÎT PORTEUSE DU DEVIS — prix = montant,
    //    conditions = message + délai, jeton /m vivant.
    const jeton = jetonNu();
    const conditions = [
      devis.message,
      devis.delai ? `Délai : ${devis.delai}` : null,
    ].filter(Boolean).join('\n\n') || null;
    const { data: mission, error: errMission } = await sb.from('missions')
      .insert({
        pro_id: pro.id, tiers_id: tier.id, mandat_id: demande.mandat_id ?? null,
        titre: demande.titre, prevue_le: demande.prevue_le ?? null,
        prix: devis.montant ?? null, conditions, jeton,
      }).select('id, jeton').single();
    if (errMission || !mission) return NextResponse.json({ erreur: 'base (mission)' }, { status: 500 });

    // ③ LES STATUTS — le devis accepté, les cousins écartés, la
    //    demande fermée.
    await sb.from('devis').update({ statut: 'accepte', choisi_le: new Date().toISOString() }).eq('id', devisId);
    await sb.from('devis').update({ statut: 'ecarte' }).eq('demande_id', demande.id).neq('id', devisId);
    await sb.from('demandes').update({ statut: 'choisie', fermee_le: new Date().toISOString() }).eq('id', demande.id);

    // ④ LA LETTRE AU PRESTATAIRE — sa mission attend son acceptation.
    lettreDevisChoisi({
      vers: prestataire?.email ?? '',
      enseigne: nomTiers, titre: demande.titre, montant: devis.montant ?? null,
      jeton, url: URL_MAISON(),
    });
    return NextResponse.json({ ok: true, mission_id: mission.id, jeton });
  }

  if (corps.action === 'annuler') {
    const demandeId = String(corps.demande_id ?? '');
    const { error } = await sb.from('demandes')
      .update({ statut: 'annulee', fermee_le: new Date().toISOString() })
      .eq('id', demandeId).eq('pro_id', pro.id).eq('statut', 'ouverte');
    if (error) return NextResponse.json({ erreur: 'base' }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (corps.action === 'voir') {
    const demandeId = String(corps.demande_id ?? '');
    await sb.from('demandes').update({ vue_le: new Date().toISOString() })
      .eq('id', demandeId).eq('pro_id', pro.id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ erreur: 'action inconnue' }, { status: 400 });
}
