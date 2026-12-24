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
Ids and args: `cook{dish?,items?,at}` `load{parcels:[{id,size,weight,fragile,stop}]}` `sort{n}` `route{stops,from}` `hand{pos,name,parcel}` `grab{shelf,item,need}` `till{at,b}` `gym{kind:'run'|'lift',at}` `fly{at,cues}` `spot{at,time}` `piano{at}` `kite{at,time}` `stones{at,water,width}` `place{item?}`. `ctx` also has `after(sec,fn)` (game time), `loop(name)`, `burst(x,y,text,tone)`, `head(title,sub)`, `buzz(ms)`. `G.autoplay=true` lets every game play itself (tests).
**Who does what in PLAY:** `src/play/places.js` all interaction points, talking (`G.talk(id|key)`), lifts, rides (`G.ride`), shops; `courier.js` the shift; `bridge.js` sim rows -> renderer; `furnish.js` own furniture; `space.js/nav.js/body.js/carbody.js` pure movement logic (tests: `node test/walk.mjs`, `node test/drive.mjs`); `games/*` mini-games on `games/kit.js`. Browser check: `node test/play.mjs "<query>" out.png [w h] < script.js`, `node test/sandbox.mjs`.
**More bus events:** `sit{id} view{id} shower mail wardrobe basket{item,n} ride{kind} rideEnd kite stones piano knock cart collect waypointReached jobGoal`.
**Input layers** `G.input.push({down(p),move(p),up(p),tap(p),wheel(d),key(code,down)})` returns a pop function; topmost first, return `true` to consume. `p={id,x,y,dx,dy,t,sx,sy}` in CSS px. DOM elements with `data-ui` (or inside one) never reach the game.
**Camera** `G.cam.mode` `'iso'|'third'`, `G.cam.setMode(m)`, `G.cam.shot({pos,look,fov,ease,hold})` returns release(), `G.cam.talk(a,b)`, `G.cam.shake(amount)`, `G.cam.focus` (Vector3 the view is about - centre shadows/LOD here), `G.cam.inside` (room id or null: hide roof/near walls of it).
**Events** `G.bus.on(name,fn)` / `emit(name,data)`: `room {id,from}`, `mode`, `enterCar`, `leaveCar`, `horn`, `bump`, `interact {id}`, `activity:start|end {id,result}`, `money {delta,why}`, `minute {day,min}`.
**Goal marker** story sets `G.goal = {text, at:{x,y,z}|null}`; PLAY draws path hint, UI the sentence.
**Save** `G.save.get(key,default)`, `G.save.set(key,json)`, `flush()`, `clear()`; `src/play/store.js` picks the home once at start: app bridge `window.NewCityNative {storeGet,storeSet,storeDel}`, localStorage, the private database of a hosted page (`window.claude.use('db')` + `use('user')`, so the published page must declare `db` and `user`), else memory. `G.save.kind` 'app'|'local'|'page'|'visit'; with 'visit' the player is told once. Test: `node test/store.mjs`.
**Picture budget** `src/play/perf.js`: `G.perf` probes the device (start level), changes pixels (`G.perf.res`) and level (`G.setQuality`) in both directions and remembers what was too much; `G.perf.pause(s)` before something heavy; long press on the clock (or `?perf`, Shift+P) shows the numbers. New shader programs belong into `prewarm()`. Tests: `node test/perf.mjs`, `node test/camera.mjs`, `node test/chase.mjs`; errands with real touches: `node test/errands.mjs shift|resume|walkshop|drive|furnish|shops|bus|fly`.
**Before every commit to main:** `npm run minute` (= `node test/minute.mjs`, title to the end of the first conversation by taps only, at 2 pictures per second and at full speed; `late` = nobody taps "Get off"). It must say `ok` twice. `npm run minute:all` adds hesitant players (5 to 90 s), a double tapper, a reload, a busy processor and one picture every 1.5 s. Whoever the goal names waits: `cmd('await',{key,to,come})`, `node test/sim/await.test.mjs`.
**Slow devices:** the loop plays long frames in several steps, so the town keeps real time at any picture rate. `G.wait(s)` also ends by the wall clock. `G.cam.setView(fn, glide, {max, alive})`: give every scripted view an end (`max` seconds, `alive()` false = over). A label is judged by what the finger saw when it came down (`G.interact.hit/go`), points whose meaning changes give `mark()`.
**City view** (title -> "City view"): `src/play/observe.js`, `G.observe.open(back)` / `.close()`; isometric start, free pan, turn, tilt and zoom, no game. It runs while the title still counts as open, so the player stays frozen. `G.cam.free` = distance to the ground (0 = off): WORLD, LIFE and audio then draw and listen from above. The town lives on, but `sim.quiet` mutes its events and `sim.restore(save)` puts it back on leaving. Test: `node test/observe.mjs 412x915` and `800x540`.
**Camera and walls:** `G.cam.through` = 1 while the third-person camera glides past a wall or door frame; WORLD opens the view cone for that moment.

## LIFE - people, UI, audio, story (owner: city-life; `src/people src/life src/ui src/audio src/story`)
Follows PLAY's boot (`createLife/createUI/createAudio/createStory(G)`) and heading convention (yaw a faces `(-sin a,0,-cos a)`).

**Ids** (pure, worker-safe) `src/people/anims.js`: `ANIM.walk`, `PROP.box`, `ROLES`. The sim outputs per person `anim` (ANIM id) and `prop` (PROP id); nobody else invents animation names.
idle walk jog carryIdle carryWalk push stack scan sit sitEat cook sleep talk talk2 wave dance ballet treadmill lift sew sweep drive applaud queue phone type hammer rope sitTalk listen lean pick cheer stairs umbrella polish bow play conduct spot read wash sitWatch stretch wipe drink.
Origin of a person = floor point between the feet. Seated: floor point under the hips, `seat` = seat height (default 0.46). `sleep`: floor point under the hips, `seat` = mattress height (0.55), head towards the person's back (+z local). Adults are 1.5-1.95 m tall.

**Cast** `src/story/cast.js`: `CAST=[{key,name,short,age,sex,role,home,place,shift,seed}]`. The sim makes one real resident for each, `person.key=key`. Keys: concierge neighbour boss loader friend fly dancer grocer.

**Looks** `src/people/look.js` (pure): `makeLook(seed,{age,sex,role,season}) -> look`, deterministic, so the sim only exports seed/age/sex/role. `GARMENTS=[{id,name,slot,price,color}]` is the clothes shop's stock; `wear(look, garmentId) -> look`.

**Crowd** `src/people/crowd.js`: `createCrowd(THREE, scene, {max, patch(material)})`; `setLook(i,look)`, `set(i,x,y,z,yaw,anim,speed,prop,seat)` (cross-fades by itself, `speed` m/s drives the step cycle), `hide(i)`, `update(dt,camera)`, `pick(ray)->i`. One instanced mesh per LOD, skinned from one bone texture (poses computed on the CPU with IK, about 0.7 ms for 260 visible people). LIFE connects it to the sim's buffer in `src/life/index.js`; people near the camera or in a conversation get the fine version automatically.

**Avatar** `G.life.makePerson(look)` -> `{root, pose({speed,turn,lean,air,state,carry,phase,look,dt}), play(name,{once,hold}), stop(), hand, head, mood(name), talking, setLook(look), onStep(foot)}`. `state` may be any ANIM name; moods: neutral happy sad surprised cross love wink.
`G.life.person(id|key)` -> `{pos, yaw, name, look, avatar?}|null`; `G.life.converse([ids])` turns people to each other; `G.life.portrait(look,mood)` -> data URL.

**UI** `G.ui` (DOM, `data-ui` on every control). CSS variables: `--ink --paper --paper2 --edge --accent --good --bad --font-ui --font-display`, class names `.plate .key .btn .btn.go`.
`toast(text,{icon,tone})`, `banner(text,sub)`, `await say({key|look,name,text,mood,choices:[{id,label}]})`->id, `await shop({title,kind:'basket'|'wear'|'furniture',items:[{id,name,price,icon,color,stock}],money})`->`{items:{id:n},total}|null`, `await receipt({title,rows:[[a,b]],stars,button})`, `await bag()`, `await ask({title,text,buttons:[{id,label,go}]})`, `phone.open(app)`, `phone.message({from,text})`, `speedo(kmh|null)`, `loading(0..1,label)`, `await title()`->'new'|'continue', `fade(on)`, `modal` (true while something wants the game's attention: stop the player), `settings` `{camera,quality,volume,music,timeSpeed,textSize}` + `bus 'setting' {key,value}`.
UI reads every frame: `G.player.money, G.player.needs{food,energy,hygiene,fun,social,fitness 0..1}`, `G.clock`, `G.goal`, `G.player.vehicle.speed`. Phone reads `G.player.bag`, `G.sim`, `G.map`, `G.story.tasks()`. Phone asks through the bus: `cab {to}`, `order {item,qty}`, `waypoint {x,z}`, `photo`.
**Keep free on screen:** top left (goal + clock), top right (phone, menu), the bottom 14 px. PLAY's joystick/interact button: lower half.
**Audio** `G.audio`: `play(name,{pos,vol,rate})`, `loop(id,name,{pos,vol,rate}|null)`, `theatre('tune'|'play'|'off')`, `music('auto'|index|null)`, `TRACKS`, `unlock()`. Sounds: step.{stone,wood,carpet,grass,metal,tile} door.open door.close lift.ding lift.door till scan coins bag box.lift box.drop pop tap ok nope sizzle chop tape horn brake skid bump clunk whoosh applause meow splash rope camera message star zip hanger. Loops: engine(rate 0..1) lift train belt crowd fountain rain sizzle treadmill shower wind.
**Story** `src/story/index.js` + pure `src/story/script.js` (tested in node). It listens to the bus and only to the bus: `room{id}`, `interact{id}`, `activity:end{id,result}`, `enterCar`, `money`, `minute`, plus these when they happen: `talk{key}` `buy{shop,items,total}` `eat{dish}` `sleep` `wake{day}` `shift{state:'start'|'loaded'|'done'}` `deliver{n,left,stars,tip}` `wear{id}` `placed{item}` `ride{kind}`. Order never matters, everything is remembered.
Places used: `apartment flat grocery depot cafe clothes furniture gym theatre lookout`. Spots used (`map.spots` ids): `flat.stove flat.bed flat.fridge flat.window flat.sofa flat.shower lobby.desk lobby.mail lobby.lift depot.board depot.van theatre.fly theatre.spot theatre.seat theatre.foyer grocery.basket grocery.till lookout.bench`.
Story hooks: `G.story.talk(key,info)` (truthy = handled), `G.story.jobGoal({text,at}|null)`, `G.story.shopList()`, `G.story.tasks()`, `G.story.state`. Steps and all text live in `src/story/script.js`: `{id,day,text,sub,target(x),done(x),skip?,from?,until?,lead?,start?,arrive?,mid?,end?,talk?:{key(x)}}`; the runner is `src/story/engine.js` (no DOM). The story moves people with sim `direct`/`release`, gives things with `give`, `earn`, `collect`. Phone orders emit `ordered`.
Also: `ui.hint(text|null)`, `ui.person(id)` card, `ui.setHud(bool)`, `life.glow` (warm fill light on people), `life.speak(id,mood,on)`; tapping a far person shows a name tag that walks along.
Newer: `life.act(id,anim,prop)` stages one person for a scene; `life.gowns()` evening clothes for ticket holders (from `ask('show').who`); `src/people/pets.js` draws `sim.pets` instanced, with lead; `ui.sign(name,sub)` enamel place sign, `ui.strip(list,name)` tick-off strip (flat tour, morning routine), `ui.bubble(personId,text,secs)` a line floating over somebody. `src/people/cat.js` is no longer used.
**After the story** `src/story/days.js`: `EVENTS=[{id,who,slot:'day'|'eve'|'home',hour,place,text,sub,msg(x),yes,no,scene(x)|task}]`, pure logic; two or three offers a day by message with an answer, at most one plan at a time. `sim:invite` evenings and lost cats use the same goal line. `src/story/body.js`: what low needs feel like (never fails you), morning routine.
**Honest playthrough** `node test/honest.mjs <new|_step> <until> [secs] [speed]`: touches the real page only with fingers and reads state only to decide; every step is saved to `shots/saves/`, `node test/honest-table.mjs` prints the table. `node test/opening.mjs [WxH]` shoots the first 20 seconds.
Tests: `node test/story.mjs` (24 ways through the story, fake town), `node test/playthrough.mjs [until] [seconds] [from]` (real game and sim, robot player), `node test/ui.mjs WxH "query" prefix name "js" ...` (screenshots); viewers: `src/people/dev/index.html?v=roles|anims|face|wear|crowd`, `src/ui/dev/goods.html`, `src/audio/dev.html`.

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
`lift{id,floor}` - `fly{line,to}` `spot{x,z}` helping backstage, event `cueScore` - `collect{}` picks up your parcels at the concierge (`sim.player.waiting` = how many, `waitingIds`) - `give{item,n}` story presents, also `item:'ticket'` - `pay{amount,why}` / `earn{amount,why}` - `direct{id|key,to:spotId|{x,y,z,place},min,doing,why}` borrows somebody for the story, even from work.
`arrive{who,spot,dist}` (start of a new game only) -> `{ok,veh,secs,id}`: you sit in a train rolling into the station, `who` waves on the platform; the train keeps its doors open until you `exitVeh` (max 60 s).
**Weather, pets, things that happen** (all real: they change what people do)
- `sim.weather` `{kind:'clear'|'fair'|'cloud'|'drizzle'|'rain'|'wind'|'fog', rain,cloud,wind,fog,wet 0..1, forecast:'dry'|'rain'|'wind'|'fog', next:[min,kind]|null}`. Day 1 misty then clear, day 2 rain 12:30-15:00, day 3 windy morning and golden evening, later by chance. People carry `PROP.umbrella` by themselves, run, or wait under awnings.
- `sim.pets[]` `{id,kind:'dog'|'cat',name,look,x,y,z,yaw,speed,act:'walk'|'sit'|'sniff'|'home',visible}`: dogs follow their owner on a walk and come along to the door; interpolated like people.
- `sim.lost` `{name,pet,ownerName,owner,seen:[{by,where,ago}],carried:null|personId|-1}|null`: a cat has got out. `catch{}` next to it (slowly), `bring{}` at the owner's door -> `{tip,line}`. Others look for it as well, and may be quicker. `sim.player.cat` = name while you hold it.
- `errand{on:true}` after event `urgent{id,until}` (gold braid for the theatre, 15:30-19:10, needs no shift; then `pick{id}` at the depot, `deliver{}` at any theatre door or to its staff). `sim.player.errand` describes the offer.
- Labels: `parcel.smudged` = the address may be wrong. `knock` there, then `deliver` answers `{ok:false,wrong:true,why,address,building,door}` and the list shows the right address (`corrected`). `knock` may return `dog:'Olga'`: that dog is at the door.
- `horn{x,z,yaw}`, `fuse{}` at spot `theatre.lodge0` during a power cut (`sim.theatre.power` 0).
- Events: `weather{kind,was} lost{name,owner} found{name,by} crowd{id,n,x,y,z} urgent{id,until} power{on,by,secs} setPiece{show,piece,name} premiere{id,title,about} lorry{b,name}`.
- **Shows** (`src/sim/shows.js`, pure data): `sim.theatre` also has `show` (id), `title,about,music{key,tempo,mood},step:'ballet'|'tap'|'clockwork',form,pieces[6]` (what hangs on fly line 0..5), `power`, `gold` (new braid on the costumes), `next{show,title,pieces,done 0..6,part 0..1,costumes 0..24}`: what the carpenters have finished for the next show, which opens about every third day from day 4 on.
**Doors that open.** `shift` lets the recipients know, `expect{id}` (call it for the next two stops) sends them home or tells the neighbour. `knock{b}` -> `{ok,id,name,at}` plus one of: `neighbour`, `street` (somebody of the house was just coming along; `neighbour` false = it is theirs: "oh, that's mine"), `shop:'name'` (the shop next door takes it in), `desk` (concierge), `across` (from the house over the road), `friend` (has promised to wait there), `child` (a child opens and shouts; a parent follows), `dog`. They need up to 30 s to reach the door. `{ok:false,leave:true}` is the exception: about one door in thirty.

**People remember you.** `ask('person',{id}).you` = `{times,last,facts:[{kind,day,detail,times,line}],heard:[{kind,day,detail,from,name,line}]}`; `line` is ready to say. Kinds: `met chat shop ride cab cafe show stage parcel neighbour wrong gift evening stoodup bump braid fuse cat`. Good stories are passed on when people chat, visit or come home (three mouths at most). `line` of the person card and of `talk` already uses the strongest one once a day.
- `name{name}` tells the town what you are called; greetings use it.
- Event `hello{id,name,line,kind,mood:'happy'|'cross',bus}`: somebody who knows you looks up and waves (at most every 11 s, each person every 4 min). `bus:true` = a driver who has carried you, 15 m, also while you drive: wave and a short honk. Show `line` as a bubble.
- Event `bumped{id,name}`: your car touched somebody. `buy` at the cafe -> `{total,by,id,free,line}`; `free` = on the house, for friends and for regulars of three days, one espresso a day.
- Event `invite{id,name,place,where,min,text}` (from day 4, afternoon, from people who like you) -> `accept{yes}` within 90 minutes -> be there: event `evening{id,name}`; if you do not come they remember that too. `sim.invite` (in the player view) holds the open one.

**Saves** are packed column by column (`src/sim/pack.js`): about 250 KB of text, 60 KB zipped. Old saves still load.

`shift{on:true,n=8}` (first round of the story: 5) always has n parcels between 7:00 and 17:00 (day 1 at seven sometimes fewer); van 3 is yours alone. On a finished list it pays you and starts a new round (`before` = the closing result). At 21:00 Dot closes an open shift herself: events `message` and `shiftClosed{wage,left}`, a colleague fetches the van. `expect{id}` before each stop makes somebody of the household wait at home (about 3 of 4).
**Loading a save:** you are on foot with empty hands. `sim.info.resume` `{x,y,z}|null` is where to put the player if the save was taken in a vehicle (platform, or beside the car). A parcel in the arms is back in the van, a basket back in the shop, a called cab is dismissed. A shift goes on: `shift{on:true}` answers `{resumed:true,van,parcels}`.
Market stalls, ice cream cart, newsstand: `ask('vendor',{x,z})` -> `{id,name,wares:[{item,name,price,n}]}`, then `buy{item,n}`; traders are there 8:30-17:00. More events: `arrived{id,key}` guest has reached the place, `premiere{title}`, `day{day}`. `sim.theatre.title` is tonight's piece. Tests: `node test/sim/days.test.mjs 3`, `node test/sim/player.test.mjs`. **Bundled worker:** sandboxed pages run `vendor/sim-worker.js`, a copy of everything in `src/sim`, `src/shared`, `src/people`, `src/story` that the sim imports. A commit hook rebuilds it from exactly what you commit and adds it to your commit, so you need not do anything; the commit is refused with a `BUNDLE:` message if the sim no longer builds (usually a new file that was not added). In a new clone switch it on once: `node tools/bundle.mjs --install`. By hand: `npm run worker`; check: `node test/sim/bundle.test.mjs`. For screenshots `?test&simmin=1183` starts the town at that minute.

**Bus events** (`G.bus`, all prefixed `sim:`): `wake cabHere parcelReady parcelDelivered orderShipped knock message{from,text} hello{id} honk trainArrive trainLeave busArrive showStart cue applause showEnd shopOpen shopClose needLow paid cueScore news{text}`

## WORLD - map (`src/shared/map.js`, `src/shared/map/*`, owner: world)
`import { MAP, floorAt, collide, findPath, ... } from '../shared/map.js'`. Pure data + geometry, node/worker/page, ~0.5 s to load. Test: `node test/world/map.test.mjs`.
**Conventions:** metres, y up, +x east, +z south; yaw `a` faces `(-sin a, -cos a)` (`rot` = same value). Everything in WORLD coordinates; houses only turned by 90 degrees. Ids are stable.

**Queries** (all also methods of `MAP`)
- `groundAt(x,z)` (= `groundY`, `MAP.height`) outdoor height incl. kerbs; stairs are ramps. `surfaceAt(x,z)` -> road pave cross grass path stairs court yard water floor
- `floorAt(x,y,z)` -> `{y,b,room}` best floor for feet at height y (interiors, platforms, stairs, outdoors; step height 0.5). Use it for everybody's feet.
- `collide(x,y,z,r,doorsOpen?)` -> `{x,z,hit}`; `collideCar(x,z,yaw,halfLen,halfWid)` -> `{x,z,nx,nz,hit}`; `solidsNear(x,z)`
- `findPath(a,b)` a/b = node index, spot id or `{x,y,z}` -> `[{x,y,z,node,kind,door?,lift?,from?,to?}]` (kind = how you get to this point: pave cross path stairs bridge door inside lift). `findNodes(a,b,block?)` -> plain node indices (fast, ~0.4 ms across town). `nearestNode(x,y,z)`
- `nearestLane(x,z,yaw?)` -> `{lane,s,dist}`, `roadPath(laneA,sA,laneB,sB)` -> lane ids incl. junction connectors, `lanePoint(laneId,s)` -> `{x,y,z,yaw,pitch}`, `LANE(id)`
- `B(id)`, `SPOT(id)` (spots and sights), `spotsOf(buildingId,kind?)`, `buildingAt(x,z)`, `roomAt(x,y,z)`, `roomById(id)`

**Data**
- `nav {nodes:[[x,y,z]], edges:[[a,b,kind,ref]], place:[0|1+buildingIndex], start,to,edgeOf,cost}` one connected graph outdoors+indoors (CSR adjacency). `ref`: door index (door), lift index (lift), junction id (cross)
- `junctions[] {id,x,y,z,lights}`; `streets[] {id,name,a,b,axis,kind:road|serpentine|steps|bridge,len}`; `roads {nodes,edges:[{id,a,b,width,pts,bridge}]}`; `lanes[] {id:'<street>+|-',from,to,street,pts,cum,len,next,conn,turn,junction}`. Lane 1.75 m right of the centre, road 11 m, pavement 3.5 m. Lanes end 9.6 m before the junction centre, zebra lies at 6-9 m.
- `parking[] {id,x,y,z,yaw,lane,s,node,kind:'kerb'|'home'}` (one `home` = player's car by the tower); `bus {stops:[{id,name,lane,s,x,y,z,yaw,node,spots,bus:{x,y,z,yaw}}], loop:[lane ids]}`
- `rail {y,z,tracks:[{id:'n'|'s',z,dir}],x0,x1,cars,carLen,stations:[{id,x,platforms:[{id,track,y,spots:[ids]}]}]}` trains run along x
- `buildings[] {id,index,name,kind,x,z,x0,z0,x1,z1,y,w,d,rot,floors,floorH,h,flats,jobs,doors:[{id,x,y,z,yaw,kind,node}],enter,address,shopName}`. kinds: tower flats rowhouse office warehouse shop house landmark station theatre grocery depot clothes furniture gym cafe
- `rooms[] {id,b,name,place,x0,z0,x1,z1,y0,y1}`: main rooms have the place id: `apartment` (lobby) `apartment.landing` `flat` `flat.bedroom` `flat.bath` `flat.balcony` `roof` `grocery` `grocery.stock` `depot` `depot.office` `depot.break` `clothes` `clothes.fitting` `furniture` `gym` `cafe` `cafe.kitchen` `home1..3` `theatre` (foyer) `theatre.hall .stage .box .cloak .bar .dock .studio .under .back .dress1 .dress2 .green .wardrobe .stairs .roof`; use `room.place` to tell where you are
- `doors[] {id,b,room,kind:swing|double|slide|roller|lift,x,y,z,yaw,w,h}`; `lifts[] {id,x,z,hx,hz,yaw,stops:[{floor,y,label,door,spot}]}`; `floors[]`, `solids[] {x,z,hx,hz,rot,y0,y1}`, `items[]` furniture
- `spots[] {id,kind,b,room,x,y,z,yaw,node,seat?,bed?,...}`; `seat` = seat/mattress height; kinds as SIM asked: grocery `pallet stock shelf till tillq basket office dockin deli`, depot `unload belt(pts) sort chute vanbay load rack pallet counter customer break board scan locker dock_in`, clothes/furniture `rack display fitting till tillq stock`, gym `treadmill bike bench weights bag mat reception shower`, cafe `counter order collect machine kitchen seat wash`, theatre `ticket ticketq cloak cloakq coats foyer bar barq usher seat(row,col,level) wing stage fly trap pit(inst) conductor dock_scene workbench sew dressing spotlight rehearse pianist green lodge clean roof`, tower `concierge mailbox lobbyseat lift`, homes `<id>.bed .sofa .stove .table .shower`, stations `platform(track) gate`
- `shelves[] {id,b,room,item,cat,cap,x,y,z,yaw,spot,side,van?}` physical stock containers; cats: goods names in the shop, `back`, `pallet`, `chute`, `oversize`, `coat`, `clothes`, furniture kinds
- `bays[] {id,b,x,z,yaw,door,spot}` where a truck/van stands: `grocery.bay` `depot.truck` `depot.van0..5` `theatre.bay`
- `sights[] {id,kind,x,y,z,yaw,node}` bench lookout fountain busker listen picnic chess swing stall stallkeeper terrace fishing ducks garden yoga ... ; `poi[]`, `parks[]`, `trees[]`, `props[]`, `paths[]`

- `courts[] {id,name,kind:chess|washing|garden|workshop|children,x,y,z,alley}` yards behind houses, reached through a passage; their sights carry `court` and sometimes `say` (activity text)
- **Growing without breaking saves** (`src/shared/map/registry.js`): `MAP.version`, `MAP.order()` -> names behind every index list, `MAP.remap(oldNames, newNames)` -> new index per old index or -1, `MAP.districts` (old town, planned harbour with gate, bounds, rail stop). New things go to the end of their list with the district prefix. Guard: `node test/world/registry.test.mjs`, publish with `--write`

## WORLD - renderer (`src/render/index.js`, owner: world)
`await createWorld(G)` -> `W` (= `G.world`). Reads `G.cam.focus`, `G.cam.inside`, `G.cam.mode`, `G.clock.min`, `G.quality`.
- `W.update(dt)`, `W.render()`, `W.patch(material)` (also export `patchMaterial`): call once per own material: fog, cutaway, night light
- `W.vehicles.set(id,{kind:'car|cab|van|truck|bus|tram',color,x,y,z,yaw,pitch,roll,steer,speed,brake,lights,ind,doors:{l,r,back,side}})`, `.remove(id)`; hero vehicle for the player: `makeVehicle(kind,{color})` in `src/render/vehicles.js` as PLAY describes
- `W.trains.set(id,{track,x,doors,side})` x = centre of the train; `W.doors.set(doorId,0..1)`; `W.lifts.set(liftId,y,doors)` y = cab floor
- `W.stock.set(shelfId, n)` n units shown of `cap`; `W.props.set(id,{kind,x,y,z,yaw,pitch,roll,scale,color})`, `.remove(id)`, `W.props.kinds`
- `W.stage` theatre: `.set({curtain,house,fly:[..6],trap:[a,b],lights:[{x,z,color,on,size}],scene,spots:[{x,z,on}]})` any subset
- `W.signals.set(junctionId, ns, ew)` traffic lights, 0 red 1 amber 2 green (runs by itself until set)
- Theatre: `fly:[6]` 1 = on stage (0 harbour, 1 town, 2 market, 3 storm night, 4 lanterns, 5 bridge); `wash:[r,g,b]` colours stage and sky cloth and moves beams by itself; `scene` harbour town market night gala empty; light positions `x -7..7`, `z 31..43` = metres right of the centre line and behind the facade (front of the stage = 30); `spots:[{x,z,on}]` with z < 0 are world coordinates. The hall darkens with `house`, the stage glows with the lights that are on.
- `W.sees(x,y,z,r,h)` true when a thing of radius r and height h can be on screen (view and houses considered): use it before drawing people or effects. `W.stats {calls,tris,once}` of the last picture (`once` = part of a shadow refresh, at most about 26k triangles per frame), `W.memory()`, `W.testHour` fixes the light for tests
- Budget: `node test/world/budget.mjs <0|1|2>` (whole game, 14 places; phone tier 350k triangles, 120 draws), pictures: `node test/world/tour.mjs name=x,z,yaw,hour`
- Traffic lights read `G.sim.lamps` by themselves; the belt runs while the hall works; the harbour gate opens for lorries by itself
- Weather: reads `G.sim.weather` (rain, wet, wind, cloud, fog 0..1) by itself, eased; `W.rain`, `W.weather` are what is shown; tests set `W.testWeather`
- Shows: the six fly lines carry the cloths of `G.sim.theatre.show` (`src/render/scenes.js`, stage.js for lamplighter)
- Memory: `node test/world/memory.mjs [q] [detail]` walks through every interior and reports JS heap and graphics memory (fails above 90 MB of buffers on tiers 0 and 1). Fixed geometry is packed (24 bytes a vertex); models that stand in several places go through `mega.place(builder, x, y, z, yaw, options)` built around their own origin and are stored once
- `node test/world/hitch.mjs [q]`: cost of every frame on two drives and a walk, fails above 1.35 x the half second around it
- `W.lit(buildingId, 0..1)` share of lit windows (default follows the hour)
- `W.pick(ray)` -> `{x,y,z}` floor/ground hit, respects the cutaway; `W.block(from,to)` -> fraction 0..1 free for the third-person camera
