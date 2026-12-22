// Permet aux tests de résoudre « @dessin-rgie/core » sans « npm install » (pas de lien de workspace).
import { register } from 'node:module';
register('./alias-resolveur.mjs', import.meta.url);
