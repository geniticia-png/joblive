// Le slug maison : minuscules, sans accents, tirets (partagé par la
// naissance et la publication de la vitrine).
export function sluguifier(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
