// Tidewind Rescue — main.ts (the entrypoint)
// Hands the game in: copies game/ and screenshots/ from this repository
// into the output directory and writes dossier.json with buildDossier from
// the kit's vendor/makefun-game.ts, exactly as the competition requires.
// Runs on plain Node 22, standard library only, no network, deterministic.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, "game"), join(outDir, "game"), { recursive: true });
cpSync(join(repoRoot, "screenshots"), join(outDir, "screenshots"), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log(`Tidewind Rescue dossier written: ${dossier.length} bytes -> ${join(outDir, "dossier.json")}`);
