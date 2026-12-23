import { Loop } from './loop.js';
const loop = new Loop((m, tr) => self.postMessage(m, tr || [])); self.onmessage = e => loop.msg(e.data); self.postMessage({ t: 'hello' }); setInterval(() => loop.tick(), 25);
