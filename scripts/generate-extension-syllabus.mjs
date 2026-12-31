import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MATERIAS_PADRAO } from '../src/data.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const syllabus = (MATERIAS_PADRAO || []).map(mat => ({
  id: mat.id,
  sigla: mat.sigla,
  nome: mat.nome,
  cor: mat.cor,
  aulas: (mat.aulas || []).map(aula => ({
    id: aula.id,
    numero: aula.numero,
    titulo: aula.titulo,
    tags: Array.isArray(aula.tags) ? aula.tags : [],
    topicos: Array.isArray(aula.topicos)
      ? aula.topicos.map(t => ({
          id: t.id,
          titulo: t.titulo,
          tags: Array.isArray(t.tags) ? t.tags : []
        }))
      : []
  }))
}));

const jsonPath = path.join(rootDir, 'extension-qconcursos-tcu', 'utils', 'syllabus-data.json');
const jsPath = path.join(rootDir, 'extension-qconcursos-tcu', 'utils', 'syllabus-data.js');

fs.writeFileSync(jsonPath, JSON.stringify(syllabus, null, 2) + '\n', 'utf8');
const jsContent =
  `// Gerado automaticamente a partir de src/data.ts (MATERIAS_PADRAO)\n` +
  `const TCU_SYLLABUS = ${JSON.stringify(syllabus, null, 2)};\n` +
  `if (typeof globalThis !== 'undefined') { globalThis.TCU_SYLLABUS = TCU_SYLLABUS; }\n` +
  `if (typeof module !== 'undefined' && module.exports) { module.exports = TCU_SYLLABUS; }\n`;
fs.writeFileSync(jsPath, jsContent, 'utf8');

const totalAulas = syllabus.reduce((acc, m) => acc + m.aulas.length, 0);
const totalTopicos = syllabus.reduce((acc, m) => acc + m.aulas.reduce((a2, au) => a2 + au.topicos.length, 0), 0);
console.log(`✅ Syllabus da extensão gerado: ${syllabus.length} matérias, ${totalAulas} aulas, ${totalTopicos} tópicos.`);
