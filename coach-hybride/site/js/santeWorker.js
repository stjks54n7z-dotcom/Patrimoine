// Lit le fichier Apple Santé hors de l'écran principal, par morceaux de 4 Mo.
import { LecteurSante } from './sante.js';
const MORCEAU = 4 * 1024 * 1024;
self.onmessage = async ({ data: fichier }) => {
  try {
    const courses = [], lecteur = new LecteurSante(c => courses.push(c)), texte = new TextDecoder();
    for (let i = 0; i < fichier.size; i += MORCEAU) {
      const octets = await fichier.slice(i, i + MORCEAU).arrayBuffer();
      const t = texte.decode(octets, { stream: true });
      if (i === 0) {
        if (t.startsWith('PK')) throw new Error("C'est le fichier zip. Ouvre-le d'abord dans Fichiers, puis choisis export.xml.");
        if (!t.includes('<HealthData')) throw new Error("Ce fichier n'est pas l'export d'Apple Santé. Choisis export.xml.");
      }
      lecteur.pousser(t);
      self.postMessage({ genre: 'avance', part: Math.min(1, (i + MORCEAU) / fichier.size), trouvees: courses.length });
    }
    self.postMessage({ genre: 'fini', courses, ignorees: lecteur.ignorees });
  } catch (e) { self.postMessage({ genre: 'erreur', texte: e?.message ?? String(e) }); }
};
