import { NextResponse } from 'next/server';
import { proDeLaRequête } from '@/lib/auth';

// MOI — le pro tel que la nav le lit : sa famille décide des portes
// (« Ma vitrine » pour les prestataires). Lecture pure.
export async function GET(req: Request) {
  const pro = await proDeLaRequête(req);
  if (!pro) return NextResponse.json({ erreur: 'session' }, { status: 401 });
  return NextResponse.json({ pro: { nom: pro.nom, enseigne: pro.enseigne, famille: pro.famille } });
}
