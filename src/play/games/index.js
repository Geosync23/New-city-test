// All hands-on games. The story, places and the job start them through G.act.start(id, args).
import { cook } from './cook.js'; import { load } from './load.js'; import { grab, till } from './shop.js'; import { gym } from './gym.js'; import { fly, spot, warm } from './theatre.js'; import { kite, stones } from './outdoor.js'; import { sort, route, hand } from './job.js';
import { piano } from './piano.js';
export function registerGames(G) { G.warmMats = warm; for (const [k, f] of Object.entries({ cook, load, grab, till, gym, fly, spot, kite, stones, sort, route, hand, piano })) G.act.register(k, f); }
