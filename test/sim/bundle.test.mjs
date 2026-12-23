// The bundled worker (used in sandboxed frames) must be built from the current sources. Fix: npm run worker
import { spawnSync } from 'child_process'; process.exit(spawnSync('node', [new URL('../../tools/bundle.mjs', import.meta.url).pathname, '--check'], { stdio: 'inherit' }).status);
