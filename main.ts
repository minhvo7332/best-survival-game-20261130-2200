// Emberkeep — the hand-in program. Copies game/ and screenshots/
// into the output directory the environment names, then writes
// dossier.json through the kit's vendor helper. Deterministic: two
// runs over the same tree write byte-identical outputs, and every
// file handed in is readable by every user (mode 0644, dirs 0755).
//
// The grader runs this as uid 65534 with /output a root-owned mount:
// never chmod, remove, rename or recreate /output itself (EPERM/EACCES
// exits 1) — only create entries inside it and chmod those.
//
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, mkdirSync, readdirSync, statSync, chmodSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function chmodTree(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      chmodSync(p, 0o755);
      chmodTree(p);
    } else {
      chmodSync(p, 0o644);
    }
  }
}

mkdirSync(out, { recursive: true });
// NOTE: do NOT chmodSync(out, ...) here — the grader's /output is a
// root-owned mount and chmod on it fails EPERM (exit 1). Only the
// entries created inside it may be chmodded (see chmodTree below).

for (const sub of ['game', 'screenshots']) {
  const src = join(here, sub);
  const dst = join(out, sub);
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
}

chmodTree(out);

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, 'dossier.json'), dossier);
chmodSync(join(out, 'dossier.json'), 0o644);

console.log(`wrote ${out} (dossier ${dossier.length} bytes)`);
