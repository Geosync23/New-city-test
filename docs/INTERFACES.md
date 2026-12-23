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
