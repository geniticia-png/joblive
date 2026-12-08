import { createHmac } from 'node:crypto';
import type {
  BienBiendispoAnnuaire,
  BienBiendispoSnap,
  LivretBiendispo,
  RubriqueLivret,
} from './livret-biendispo';

// ═══════════════════════════════════════════════════════════════════
// LE PONT BIENDISPO (08/12) — miroir exact de pont-resacap.ts.
// Joblive interroge Biendispo par lettre scellée HMAC SECRET_PARTENAIRES
// sur /api/pont-livret :
//   • biensBiendispo(email)             → l'annuaire des biens du compte
//   • livretBiendispo(email, bienId)    → le livret filtré par Biendispo
// Toujours appelé CÔTÉ SERVEUR — jamais depuis le navigateur.
// ═══════════════════════════════════════════════════════════════════

const BASE = () => (process.env.BIENDISPO_URL ?? 'https://www.biendispo.fr').replace(/\/$/, '');
const SECRET = () => process.env.SECRET_PARTENAIRES ?? '';

function sceauLivret(action: string, email: string, propertyId: string): string {
  return createHmac('sha256', SECRET())
    .update(`pont-livret:${action}:${email}:${propertyId}`)
    .digest('base64url');
}

async function appelerPontLivret(corps: {
  action: 'biens' | 'lire';
  email: string;
  property_id?: string;
}) {
  const email = corps.email.trim().toLowerCase();
  const propertyId = corps.action === 'lire' ? (corps.property_id ?? '').trim() : '';
  const r = await fetch(`${BASE()}/api/pont-livret`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      action: corps.action,
      email,
      ...(propertyId ? { property_id: propertyId } : {}),
      sceau: sceauLivret(corps.action, email, propertyId),
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`pont-livret ${r.status}`);
  return r.json();
}

export async function biensBiendispo(email: string): Promise<{
  ok: boolean;
  biens: BienBiendispoAnnuaire[];
}> {
  return appelerPontLivret({ action: 'biens', email });
}

export async function livretBiendispo(
  email: string,
  propertyId: string
): Promise<{
  ok: boolean;
  partage_actif: boolean;
  rubriques_autorisees: RubriqueLivret[];
  bien: BienBiendispoSnap;
  livret: LivretBiendispo | null;
}> {
  return appelerPontLivret({ action: 'lire', email, property_id: propertyId });
}
