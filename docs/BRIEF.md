# New City - vertical slice brief

A small, deep, beautiful open world for the browser (phone first, desktop too): a bustling hillside city you can walk, drive and live in for three guided days.
Small area, miles deep. **If it exists in the game, it is simulated, and you can see it happen.** Not a crime game, no weapons, no destructibility.

## Pillars
1. **Production value.** The look of the Dead Load diorama (reference code: /home/user/demolition/src/render, screenshots in /home/user/demolition/shots): warm light, brick and stone facades, awnings, autumn trees, rooftop water tanks, tilt-shift charm, bold clean UI. Copy and adapt freely, never import from there. Nothing flat, grey or placeholder.
2. **Kinetic.** Everything moves in a fun way: squash, lean, overshoot, springy cameras, doors, trolleys, coats. Moving the character and the car must feel great within ten seconds.
3. **Truly simulated.** Every person has a home, a job or purpose, a schedule, needs, a wallet and a place they physically are. Goods are physical: a loaf goes truck -> loading bay -> stockroom -> shelf -> basket -> till -> kitchen. No teleporting stock, no fake crowds, no numbers that move without someone moving them.
4. **Clear.** The player always knows the next thing to do (one objective, one marker, one sentence) and why. Never "walk there, press button": every task is a small hands-on game.
5. **Coherent.** One art direction, one interaction language, one tone: warm, witty, a little cosy.

## The place
About 5 x 5 compact blocks (roughly 420 x 420 m) on REAL topography: a hill with terraces and stairs, a ridge park with a lookout, a valley with a canal or stream and bridges, sloped streets with cable-car charm, retaining walls, height differences of 25 m or more. Streets, pavements, buildings and vehicles follow the terrain properly. Landmarks visible from everywhere. City continues as scenery beyond the edge.
- Parks and interesting spots worth wandering to.
- Elevated railway with 2 stations, real trains on a timetable, passengers boarding and alighting; buses on a loop with stops; cabs hailed by phone. All rideable by the player and used by residents.
- Player's apartment: tower with full lobby, concierge, mailboxes, working lift (cab, doors, floors passing) and a fully modelled flat with a view over the town.
- Enterable and working: grocery store (loading bay, stockroom, shelves, tills, staff), parcel company depot (sorting hall with belts, chutes, loaders, vans), clothing store, furniture store, gym, cafe/diner, plus a few small houses or neighbours' homes. High-rises are full of residents who come and go, but flats and offices other than the player's are not enterable.
- **One grand interior (surprise, keep it out of public summaries):** a grand THEATRE. Foyer with staircase and chandelier, box office, cloakroom, auditorium with balconies, orchestra pit, stage with real fly lines and trapdoors, scene dock, wardrobe, dressing rooms, rooftop. By day carpenters build sets, dancers rehearse, wardrobe sews, cleaners polish; towards evening the audience really travels across town, queues, checks coats, finds seats; the show plays with lighting, scenery changes and applause; then everyone goes home. The player can help backstage (fly lines and follow-spot mini-game), and can attend.

## The player
- Two camera modes, switchable any time: **isometric** (tap ground to walk there, or press-drag to steer) and **third person** (a joystick appears wherever a thumb lands on the left, drag elsewhere to look, tap to walk there). Desktop: WASD + mouse.
- Driving: camera behind the car, easy, drifty, weighty, forgiving; one-thumb playable on a phone. Own car, plus the job's van.
- Interiors: roof and near walls cut away or camera adapts; seamless entering, no loading screens.
- Needs (food, energy, hygiene, fun, social, fitness or similar), money, inventory, clothes that show on the character, furniture that can be bought, delivered and placed simply (full decorating later).
- Phone: maps, cab, orders, messages, bank, tasks, train and bus times, music.
- Job: courier at the parcel company. A real job-simulator: sort and load the van sensibly (weight, order, fragile), plan the route, drive, find the door, hand over to the real person who ordered it, deal with small situations, tips and rating. The depot runs with or without the player.
- Other activities as real mini-games: gym, cooking, grocery run, theatre, and two or three delightful surprises of the team's choice.

## Three days (story + tutorial)
Day 1 move in: meet the concierge and neighbours, the flat, first groceries, cook a meal. Day 2 first shift as a courier, city opens up, evening with someone you met. Day 3 day off: clothes, furniture, fun, friends come over or join at the theatre, finale at the lookout or on the roof. Around 45-90 minutes, playable start to finish without getting stuck, saved automatically, free roam after.

## Technical rules
- Plain ES modules, three.js (vendored, copy from /home/user/demolition/vendor), no build step except optional worker bundling. Must also run in a sandboxed iframe with opaque origin and strict CSP: only own files, no external requests, storage access wrapped in try/catch, worker with a blob fallback (see demolition/src/sim/host.js). At most 230 served files in total, under 40 MB.
- Phone GPU: 60 fps target on a high-end Android, 30 minimum; instancing, merging, LOD, baked AO, a handful of draw calls per system, shadows around the camera only. Simulation of ~300-400 individually simulated residents must cost under 4 ms per tick; detail far from the camera may be coarser but stays consistent (nobody vanishes or is invented).
- Deterministic data and one source of truth: `src/sim` decides, others show. All art and audio procedural.
- Fixed units: metres, seconds, y up, city centred at 0,0. Game day about 24 real minutes, adjustable, sleep skips.

## Working together
- Shared tree: /home/user/new-city-test. Each role owns its folders; change someone else's file only for a small fix, and tell them (SendMessage by agent name).
- Interfaces live in `docs/INTERFACES.md`; the owner of a module writes its section FIRST (within the first minutes), others code against it with stubs. Keep it short and correct.
- Never leave a shared file broken. The game must start and be playable at every commit.
- Commit small and often, only your own paths: `flock /tmp/newcity-git.lock sh -c 'git add <paths> && git commit -m "..." -- <paths> && git pull --rebase --autostash -q; git push -q -u origin main'`. Repository is PUBLIC: no personal data, no references to people or chat, no secrets.
- Only 4 CPU cores shared by several people: every browser or long test runs under `flock /tmp/newcity-browser.lock timeout 100 ...`, software GL is slow, keep checks short, stop only processes you started.
- Verify by looking at real screenshots at phone size (412x915, 915x412) and being critical; test game logic headless in node.
- Leave tests in `test/`, screenshots in ignored `shots/`.
