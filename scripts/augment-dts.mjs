// Adds `import './augment'` to dist/index.d.ts, so the npm types declare `editor.Co2`.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/index.d.ts', import.meta.url);
const src = readFileSync(file, 'utf8');
const line = "import './augment';\n";
if (!src.startsWith(line)) writeFileSync(file, line + src);
