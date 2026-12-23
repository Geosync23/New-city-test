// how long does the player wait for the lift, in ticks of 0.1 s?  node test/sim/lift.test.mjs
import { MAP } from '../../src/shared/map.js'; import { Sim } from '../../src/sim/sim.js'; let bad = 0;
for(const h of [440,470,1020,1140]){const s=new Sim(MAP,{seed:7}),S=s.S,P=S.player,L=S.lifts[0];s.warm(h);const l=MAP.spots.find(q=>q.id==='landing.lift'),l0=MAP.spots.find(q=>q.id==='lobby.lift');let tot=[];
const run=(from,to,fl)=>{P.x=from.x;P.y=from.y;P.z=from.z;s.player.cmd('lift',{id:L.id,floor:from===l?10:0});let a=0;while(!(Math.abs(L.y-from.y)<.1&&L.door>.7)&&a<3000){s.tick();a++}P.z=L.z;P.x=L.x;s.player.cmd('lift',{id:L.id,floor:fl});let b=0;while(!(Math.abs(L.y-to)<.1&&L.door>.7)&&b<3000){P.y=L.y;s.tick();b++}tot.push([a,b]);P.z=0;P.x=0;for(let i=0;i<150;i++)s.tick()};
for(let r=0;r<14;r++){run(l,L.stops[0],0);run(l0,46.27,10)}if(tot.some(t=>t[0]>300||t[1]>120))bad++;console.log(h,'call max',Math.max(...tot.map(t=>t[0])),'ride max',Math.max(...tot.map(t=>t[1])))}
console.log(bad ? 'FAIL' : 'all good'); process.exit(bad);
