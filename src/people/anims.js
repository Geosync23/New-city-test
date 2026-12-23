// Animation, prop and role ids. Pure constants: safe to import from the simulation worker.
export const ANIM_NAMES = ['idle','walk','jog','carryIdle','carryWalk','push','stack','scan','sit','sitEat','cook','sleep','talk','talk2','wave','dance','ballet',
  'treadmill','lift','sew','sweep','drive','applaud','queue','phone','type','hammer','rope','sitTalk','listen','lean','pick','cheer','stairs','umbrella','polish','bow','play','conduct','spot','read','wash','sitWatch','stretch','wipe','drink',
  'bike','bench','punch','yoga','coat','sort','sign','knock','tryOn','trapdoor','saw','surprise','laugh','run','fall','tap','clapDance','clockwork','kneel'];
export const ANIM = Object.freeze(Object.fromEntries(ANIM_NAMES.map((n, i) => [n, i])));
// Held props, drawn by the character itself so they move with the hands.
export const PROP_NAMES = ['none','box','bigbox','bag','basket','broom','phone','cup','tray','umbrella','hammer','loaf','book','cloth','pan','dumbbell','flowers','coat','violin','baton','cat','sign'];
export const PROP = Object.freeze(Object.fromEntries(PROP_NAMES.map((n, i) => [n, i])));
// Roles that have their own clothes. makeLook(seed, { role }) dresses them.
export const ROLES = ['resident','concierge','grocer','loader','courier','clerk','barista','cook','trainer','gymgoer','dancer','stagehand','carpenter','sewer','usher','musician','conductor','cleaner','actor','driver','gardener','office','audience','child'];
