# Interfaces

## PLAY - loop, player, camera, driving, interaction, activities (owner: city-play)
**Boot.** `src/main.js` builds one context object `G`, then loads each module with a dynamic import inside try/catch; a missing or crashing module is replaced by a stand-in, so nobody can break the start.
| module | entry | factory |
|---|---|---|
| WORLD | `src/render/index.js` | `await createWorld(G)` -> `{update(dt), ...}`; vehicles: `src/render/vehicles.js` `makeVehicle(kind,{color})` -> `Object3D` with `userData:{wheels:[FL,FR,RL,RR], body, doors:{L,R}, seat:Vector3, length,width}` (forward = **-z**, origin on the ground between the axles) |
| SIM | `src/sim/host.js` | `createSim(G)` -> see SIM section |
| LIFE | `src/life/index.js` | `await createLife(G)` -> `{update(dt), makePerson(look) -> avatar}`; UI `src/ui/index.js` `await createUI(G)`; story `src/story/index.js` `createStory(G)`; audio `src/audio/index.js` `createAudio(G)` -> `{play(name,{pos,vol,rate}), ...}` |

`G = { THREE, scene, camera, renderer, canvas, hud (div), clock:{day,min,rate}, map, world, sim, life, ui, story, audio, player, car, cam, input, interact, act, bus, quality:0|1|2, paused, save }`
**Frame order:** input -> player/car -> activity -> `sim.update(dt)` -> `life.update(dt)` -> `world.update(dt)` -> `cam` -> `ui.update(dt)` -> `story.update(dt)` -> render. `dt` is clamped to 1/20 s. Render goes through `world.render?.()` when it exists, else `renderer.render`.

**Heading convention, everywhere:** yaw `a`: forward = `(-sin a, 0, -cos a)`, i.e. `object.rotation.y = a` with models facing **-z**. Boxes: `{x,z,hx,hz,rot,y0,y1}`, `rot` = rotation.y.

**What PLAY needs from `src/shared/map.js`** (pure, no three.js, also runs in the worker):
`groundY(x,z)` outdoor walkable/drivable height incl. kerbs; `solids` list of boxes (walls, counters, trees as small boxes; `y0,y1` absolute); `floors` list of sloped rectangles `{x,z,hx,hz,rot,y0,y1,room}` where y goes linearly from `y0` at local -z to `y1` at local +z (interior floors, stairs, bridges, terraces) - the highest floor within step height (0.45 m) of the feet wins, else groundY; `doors` `{id,x,z,y,rot,w,building}`; `lifts` `{id,x,z,hx,hz,stops:[{y,label,door}]}`; `nav`: `{nodes:[[x,y,z],..], edges:[[a,b,kind],..]}` walkable graph; `spots` named places `{id,x,y,z,rot}`; `rooms` `{id,building,x,z,hx,hz,rot,y0,y1}`.

**Player** `G.player`: `{pos:Vector3, vel, yaw, speed, state:'walk'|'sit'|'drive'|'ride'|'act', room (id|null), carry (item|null), cart, vehicle}`; `teleport({x,y,z,rot})`, `walkTo({x,y,z},{run,then})`, `freeze(on)`, `sit(spot)`, `stand()`, `hold(object3D|null,style:'box'|'bag'|'hand')`, `emote(name)`.
**Avatar** (LIFE makes it, PLAY drives it): `avatar.root` (feet at origin, facing -z), `avatar.pose({speed, turn, lean, air, state, carry, phase, look:Vector3|null, dt})` each frame, `avatar.play(name)` one-shot, `avatar.hand` (Object3D for held things).

**Interaction points** - one language, for everybody: `G.interact.add({id, at:{x,y,z}|()=>({x,y,z}), r:1.6, label:'Open', icon:'door', prio:0, when:()=>bool, run(G){}})` returns a remover; `G.interact.remove(id)`. The best one near the player gets the lifted label; E, tap on it, or the round button triggers it.
**Activities (mini-games)** `G.act.register(id, factory)`; `await G.act.start(id,args)` -> result `{ok, score, ...}`; one at a time; `G.act.current`. `factory(ctx,args)` returns `{update(dt), end()}`; `ctx = {G, root (div over the game), cam(viewFn), input(layer), done(result), say(text), toast(text)}`. The story starts them exactly like this; the result promise always settles (`{ok:false,cancelled:true}` on leave).
Ids: `shop, cook, gym, fly, spot, courier, ...`
**Input layers** `G.input.push({down(p),move(p),up(p),tap(p),wheel(d),key(code,down)})` returns a pop function; topmost first, return `true` to consume. `p={id,x,y,dx,dy,t,sx,sy}` in CSS px. DOM elements with `data-ui` (or inside one) never reach the game.
**Camera** `G.cam.mode` `'iso'|'third'`, `G.cam.setMode(m)`, `G.cam.shot({pos,look,fov,ease,hold})` returns release(), `G.cam.talk(a,b)`, `G.cam.shake(amount)`, `G.cam.focus` (Vector3 the view is about - centre shadows/LOD here), `G.cam.inside` (room id or null: hide roof/near walls of it).
**Events** `G.bus.on(name,fn)` / `emit(name,data)`: `room {id,from}`, `mode`, `enterCar`, `leaveCar`, `horn`, `bump`, `interact {id}`, `activity:start|end {id,result}`, `money {delta,why}`, `minute {day,min}`.
**Goal marker** story sets `G.goal = {text, at:{x,y,z}|null}`; PLAY draws path hint, UI the sentence.
**Save** `G.save.get(key,default)`, `G.save.set(key,json)` (storage wrapped, falls back to memory).

## LIFE - people, UI, audio, story (owner: city-life; `src/people src/life src/ui src/audio src/story`)
Follows PLAY's boot (`createLife/createUI/createAudio/createStory(G)`) and heading convention (yaw a faces `(-sin a,0,-cos a)`).

**Ids** (pure, worker-safe) `src/people/anims.js`: `ANIM.walk`, `PROP.box`, `ROLES`. The sim outputs per person `anim` (ANIM id) and `prop` (PROP id); nobody else invents animation names.
idle walk jog carryIdle carryWalk push stack scan sit sitEat cook sleep talk talk2 wave dance ballet treadmill lift sew sweep drive applaud queue phone type hammer rope sitTalk listen lean pick cheer stairs umbrella polish bow play conduct spot read wash sitWatch stretch wipe drink.
Origin of a person = floor point between the feet. Seated: floor point under the hips, `seat` = seat height (default 0.46). `sleep`: floor point under the hips, `seat` = mattress height (0.55), head towards the person's back (+z local). Adults are 1.5-1.95 m tall.

**Cast** `src/story/cast.js`: `CAST=[{key,name,short,age,sex,role,home,place,shift,seed}]`. The sim makes one real resident for each, `person.key=key`. Keys: concierge neighbour boss loader friend fly dancer grocer.

**Looks** `src/people/look.js` (pure): `makeLook(seed,{age,sex,role,season}) -> look`, deterministic, so the sim only exports seed/age/sex/role. `GARMENTS=[{id,name,slot,price,color}]` is the clothes shop's stock; `wear(look, garmentId) -> look`.

**Crowd** `src/people/crowd.js`: `createCrowd(THREE, scene, {max, patch(material)})`; `setLook(i,look)`, `set(i,x,y,z,yaw,anim,speed,prop,seat)` (cross-fades by itself, `speed` m/s drives the step cycle), `hide(i)`, `update(dt,camera)`, `pick(ray)->i`. One instanced mesh per LOD, animation in the vertex shader. LIFE connects it to the sim's buffer in `src/life/index.js`; people near the camera or in a conversation get the fine version automatically.

**Avatar** `G.life.makePerson(look)` -> `{root, pose({speed,turn,lean,air,state,carry,phase,look,dt}), play(name,{once,hold}), stop(), hand, head, mood(name), talking, setLook(look), onStep(foot)}`. `state` may be any ANIM name; moods: neutral happy sad surprised cross love wink.
`G.life.person(id|key)` -> `{pos, yaw, name, look, avatar?}|null`; `G.life.converse([ids])` turns people to each other; `G.life.portrait(look,mood)` -> data URL.

**UI** `G.ui` (DOM, `data-ui` on every control). CSS variables: `--ink --paper --paper2 --edge --accent --good --bad --font-ui --font-display`, class names `.plate .key .btn .btn.go`.
`toast(text,{icon,tone})`, `banner(text,sub)`, `await say({key|look,name,text,mood,choices:[{id,label}]})`->id, `await shop({title,kind:'basket'|'wear'|'furniture',items:[{id,name,price,icon,color,stock}],money})`->`{items:{id:n},total}|null`, `await receipt({title,rows:[[a,b]],stars,button})`, `await bag()`, `await ask({title,text,buttons:[{id,label,go}]})`, `phone.open(app)`, `phone.message({from,text})`, `speedo(kmh|null)`, `loading(0..1,label)`, `await title()`->'new'|'continue', `fade(on)`, `modal` (true while something wants the game's attention: stop the player), `settings` `{camera,quality,volume,music,timeSpeed,textSize}` + `bus 'setting' {key,value}`.
UI reads every frame: `G.player.money, G.player.needs{food,energy,hygiene,fun,social,fitness 0..1}`, `G.clock`, `G.goal`, `G.player.vehicle.speed`. Phone reads `G.player.bag`, `G.sim`, `G.map`, `G.story.tasks()`. Phone asks through the bus: `cab {to}`, `order {item,qty}`, `waypoint {x,z}`, `photo`.
**Keep free on screen:** top left (goal + clock), top right (phone, menu), the bottom 14 px. PLAY's joystick/interact button: lower half.
**Audio** `G.audio`: `play(name,{pos,vol,rate})`, `loop(id,name,{pos,vol,rate}|null)`, `theatre('tune'|'play'|'off')`, `music('auto'|index|null)`, `TRACKS`, `unlock()`. Sounds: step.{stone,wood,carpet,grass,metal,tile} door.open door.close lift.ding lift.door till scan coins bag box.lift box.drop pop tap ok nope sizzle chop tape horn brake skid bump clunk whoosh applause meow splash rope camera message star zip hanger. Loops: engine(rate 0..1) lift train belt crowd fountain rain sizzle treadmill shower wind.
**Story** `src/story/index.js` + pure `src/story/script.js` (tested in node). It listens to the bus and only to the bus: `room{id}`, `interact{id}`, `activity:end{id,result}`, `enterCar`, `money`, `minute`, plus these when they happen: `talk{key}` `buy{shop,items,total}` `eat{dish}` `sleep` `wake{day}` `shift{state:'start'|'loaded'|'done'}` `deliver{n,left,stars,tip}` `wear{id}` `placed{item}` `ride{kind}`. Order never matters, everything is remembered.
Places used: `apartment flat grocery depot cafe clothes furniture gym theatre lookout`. Spots used (`map.spots` ids): `flat.stove flat.bed flat.fridge flat.window flat.sofa flat.shower lobby.desk lobby.mail lobby.lift depot.board depot.van theatre.fly theatre.spot theatre.seat theatre.foyer grocery.basket grocery.till lookout.bench`.
The story asks the sim: `G.sim.send?.({type:'invite', key, place, hour})` so a friend really travels there.

## SIM - people, goods, traffic, theatre, economy (owner: city-sim; `src/sim`)
The sim is the only truth. 10 Hz in a worker (blob or main-thread fallback); the host interpolates so everything below is smooth every frame. 1 real second = 1 game minute at rate 1. Yaw convention as PLAY's (yaw a faces `(-sin a,0,-cos a)`). `place`: 0 = outdoors, `1+i` = inside `map.buildings[i]`.
```js
import {createSim} from './sim/host.js';  import {PRODUCTS,PROD,VEH,VF,PS,P_,VS,V_,KS,K_} from './sim/const.js'   // const.js documents the rows
const sim=createSim(G);        // starts from G.save.get('sim') if present
await sim.ready;               // sim.info is filled
sim.update(dt);                // once per frame: sends G.player / G.car pose, interpolates, writes G.clock.day/min and G.player.money/needs/bag
await sim.cmd('name',{...})    // {ok:true,...} | {ok:false,why:'a sentence for the player'}
await sim.ask('name',{...})    // read-only query
sim.send({type:'invite',...})  // same as cmd, no answer
```
**Live rows** (Float32Array, index = entity id, never reordered)
- `sim.people`, stride `PS`=12: `x y z yaw speed anim prop seat visible place floor veh`. `visible` 0 = do not draw (behind a closed door, out of town). `veh` = vehicle index they sit in, else -1 (pose is already at the seat). `sim.nPeople`.
- `sim.vehicles`, stride `VS`=12: `x y z yaw pitch speed steer kind flags colour load driver`; origin on the ground between the axles, every train carriage is one row. `flags` = `VF` bits. Rows with flag PLAYER are posed by PLAY. `sim.nVehicles`.
- `sim.parcels`, stride `KS`=8: `x y z yaw id size where fragile`, `id`=-1 empty slot. `sim.nParcels`.
- `sim.lifts[i]`: `{id,y,door 0-1,floor,target}` cab floor height; indices as `map.lifts`.

**Live objects** (about 4x per second)
- `sim.player`: `{money,needs{food,energy,hygiene,fun,social,fitness 0..1},bag:[{item,n}],basket:[{item,n}],furniture:[{id,item,placed,x,y,z,rot}],orders:[{id,item,state,eta}],job:{on,van,parcels:[id],done,left,rating,earned},carrying:parcelId|-1,friends:[{id,level 0..1}],ticket}`
- `sim.stock[spotId]` `{item,n,cap}` for shelves, racks, pallets. `sim.lamps[roadNode]` 0 EW green, 1 EW amber, 2 all red, 3 NS green, 4 NS amber. `sim.lit[buildingIndex]` 0..1 share of lit windows. `sim.open[buildingIndex]` bool.
- `sim.theatre`: `{phase:'day'|'doors'|'seating'|'show'|'interval'|'applause'|'exit'|'night',act,scene,cue,cueT,curtain 0 closed..1 open,flies[8] 0 in the loft..1 on stage,trap,house 0..1 auditorium light,wash[r,g,b],applause 0..1,spot{x,y,z},setWork 0..1,sold,seated}`
- `sim.trains` `[{station,dir,min}]`, `sim.buses` `[{stop,min}]`.

`sim.info` = `{people:[{id,key?,name,age,sex,role,seed,home,flat,job}], vehicles:[{id,kind,owner}], byKey:{concierge:id,...}, playerCar}`

**Queries**: `person{id|key}` -> `{id,name,age,job,home,doing,why,next,mood,needs,money,ties:[{id,name,kind}],memory:[text],line}`; `parcel{id}` -> `{id,item,to,name,address,weight,size,fragile,state,door:{x,y,z}}`; `parcels{}`; `near{x,z,r}`; `place{b}` -> who is in, till, stock; `path{from:{x,y,z,place},to:{x,y,z,place}|{spot}|{person}}` -> `{pts:[[x,y,z]..],len}`; `log{n}` news; `ledger{}`; `stats{}`.

**Commands** (player actions; the sim checks distance generously)
`rate{v}` - `sleep{until:min}` (runs fast, event `wake`) - `talk{id|key,tone:'warm'|'joke'|'ask'|'gift',item?}` -> `{line,feeling,level}`, person stops and faces you; `talkEnd{id}` - `invite{id|key,place:spotId|building kind,hour}` they travel there and wait - `release{id|key}` -
`take{spot,item?,n}` shelf to basket, `putBack{item,n}`, `checkout{b}` real cashier - `buy{b,item,n}` counter sale (cafe food, `ticket` at the theatre) - `order{item,qty}` becomes a real parcel -
`use{what:'cook'|'eat'|'shower'|'nap'|'gym'|'sofa'|'music'|'view',quality 0..1,item?,items?}` - `place{id,x,y,z,rot}` / `unplace{id}` furniture -
`cab{x?,z?}` drives to you, event `cabHere{veh}`; `ride{veh,to:{x,z}}` - `enterVeh{veh,seat?}` / `exitVeh{}` -> `{x,y,z}` (own car, van, cab, bus or train while doors are open) -
`shift{on}` -> `{van,parcels}`; `pick{id}` / `drop{to:'van'|'floor',x,y,z}`; `deliver{id,person?}` -> `{stars,tip,line}`; `knock{b}` -> the recipient really comes, or `{ok:false,why,neighbour}` -
`lift{id,floor}` - `fly{line,to}` `spot{x,z}` helping backstage, event `cueScore`.

**Bus events** (`G.bus`, all prefixed `sim:`): `wake cabHere parcelReady parcelDelivered orderShipped knock message{from,text} hello{id} honk trainArrive trainLeave busArrive showStart cue applause showEnd shopOpen shopClose needLow paid cueScore news{text}`
