#!/bin/bash
# test/games.sh id args-json [at] [seconds] : plays one mini-game automatically and photographs it
cd "$(dirname "$0")/.."; id=$1; args=${2:-"{\}"}; [ -z "$2" ] && args='{}'
flock /tmp/newcity-browser.lock timeout 100 node test/play.mjs "at=${3:-flat.stove}" shots/g_$id.png $W $H <<X
document.getElementById('veil')?.remove(); run(.3); G.autoplay=1; const A=$args; G.act.start('$id',A).then(r=>window.R=r); await runA(${5:-3}); await __shot('shots/g_${id}_1.png'); let i=0; for(;i<${4:-30}*2&&!window.R;i++){ await runA(.5); if(i==${6:-12}) await __shot('shots/g_${id}_2.png'); } return {t:i/2,R:window.R||'NOT DONE'}
X
