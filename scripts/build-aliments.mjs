// Fabrique public/aliments.json depuis la table Ciqual 2025 de l'Anses (fichier .xlsx officiel).
// Usage : node scripts/build-aliments.mjs telechargements/ciqual/Table_Ciqual_2025_FR_2025_11_03.xlsx
// Un .xlsx est un zip : on le lit avec zlib, sans dépendance.
import fs from 'node:fs';
import zlib from 'node:zlib';

const source = process.argv[2];
if (!source) throw new Error('Chemin du fichier Ciqual manquant.');
const zip = fs.readFileSync(source);

function entree(nom) {
  let fin = zip.length - 22;
  while (fin >= 0 && zip.readUInt32LE(fin) !== 0x06054b50) fin--;
  let p = zip.readUInt32LE(fin + 16);
  for (let i = 0, n = zip.readUInt16LE(fin + 10); i < n; i++) {
    const methode = zip.readUInt16LE(p + 10), taille = zip.readUInt32LE(p + 20);
    const lNom = zip.readUInt16LE(p + 28), lExtra = zip.readUInt16LE(p + 30), lCom = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    if (zip.toString('utf8', p + 46, p + 46 + lNom) === nom) {
      const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const brut = zip.subarray(debut, debut + taille);
      return (methode === 8 ? zlib.inflateRawSync(brut) : brut).toString('utf8');
    }
    p += 46 + lNom + lExtra + lCom;
  }
  throw new Error('Entrée absente : ' + nom);
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const textes = [...entree('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
  .map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
const lignes = [...entree('xl/worksheets/sheet1.xml').matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map((r) =>
  Object.fromEntries([...r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((m) => {
    const v = (m[3] || '').match(/<v>([\s\S]*?)<\/v>/);
    return [m[1], v ? (/t="s"/.test(m[2]) ? textes[+v[1]] : v[1]) : ''];
  })));

// Garde-fou : si l'Anses déplace une colonne, on s'arrête au lieu de mélanger les nutriments.
const entete = Object.fromEntries(Object.entries(lignes[0]).map(([k, v]) => [k, v.replace(/\s+/g, ' ')]));
const attendu = { G: /alim_code/, H: /alim_nom_fr/, K: /1169 2011 \(kcal/, M: /fibres \(kcal/, P: /Protéines, N x 6\.25/, Q: /^Glucides/, R: /^Lipides/, AA: /^Fibres/ };
for (const [col, motif] of Object.entries(attendu)) if (!motif.test(entete[col] || '')) throw new Error(`Colonne ${col} inattendue : ${entete[col]}`);

// « traces » vaut 0 ; « < 0,5 » vaut la moitié du seuil ; « - » reste inconnu (null), jamais zéro.
function nombre(t) {
  const s = String(t ?? '').trim().replace(',', '.');
  if (s === '' || s === '-') return null;
  if (/trace/i.test(s)) return 0;
  const n = s.startsWith('<') ? Number(s.slice(1)) / 2 : Number(s);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

const aliments = [];
let sansEnergie = 0;
for (const l of lignes.slice(1)) {
  const kcal = nombre(l.K) ?? nombre(l.M);
  if (kcal === null) { sansEnergie++; continue; }
  aliments.push([Number(l.G), l.H.trim(), Math.round(kcal), nombre(l.P) ?? nombre(l.O), nombre(l.Q), nombre(l.R), nombre(l.AA)]);
}
aliments.sort((a, b) => a[1].localeCompare(b[1], 'fr'));
fs.writeFileSync('public/aliments.json', JSON.stringify({
  source: 'Anses. 2025. Table de composition nutritionnelle des aliments Ciqual', licence: 'Licence Ouverte', version: '2025-11-03',
  colonnes: ['code', 'nom', 'kcal', 'proteines', 'glucides', 'lipides', 'fibres'], aliments,
}));
console.log(`${aliments.length} aliments écrits, ${sansEnergie} écartés faute d'énergie, ${Math.round(fs.statSync('public/aliments.json').size / 1024)} Ko`);
