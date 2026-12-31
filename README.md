# Wizard's Keep

A fortress siege for iPhone and web. A wizard alone in his tower; his people gather what the enemy drops and build a fortress outward around him.

Play: https://benjaminsargent.github.io/wizards-keep/ (publish with `tools/publish.sh "what changed"`, which raises the version number and pushes `main`)

The map is rings of slots around the tower (`js/data.js`: `slot`, `cellAt`, `NEAR`), so walls curve and enemies path around them. Specials are in `WEAPONS`; they unlock through `MILESTONES`.

Press-and-hold details come from `js/info.js`; anything with a `data-info` attribute gets them.

Plain JavaScript on a canvas: no build step, no libraries.

    python3 -m http.server 8063      # then open http://localhost:8063

| File | What it does |
| --- | --- |
| `js/data.js` | Every tunable number: upgrades, buildings, enemies, waves, tiers, rewards, cards, spells |
| `js/sim.js` | The battle rules. No drawing, so it can be simulated |
| `js/meta.js` | What lasts between sieges |
| `js/render.js` | Drawing, camera, walls (drawn in code so they join up) |
| `js/main.js` | Screens, touch controls, saving, game loop |
| `js/looks.js` | The looks bought with gems, and how they are drawn |
| `js/starter.js` | The starter plan for a new player's first five sieges |
| `js/coach.js` | Hints for new players: what to point at, when, and when they are done |
| `tools/balance.mjs` | A bot that plays the game, for balance |

## The starter plan
`js/starter.js` holds what a new player is told to do in, and after, the first five sieges. `advice(run)` picks the next move between waves; the hints, the Siege page, the Keep and the recap all read it. Each of the five sieges tops the purse up so the upgrades it names can be bought. `node tools/starter.mjs [players] [care] [cast]` plays it: run it after any change to the first ten waves. Hints marked `keep` come back after "Got it", because the game stands still without them.

## Tier 1 is the tutorial
A new player starts with walls, Damage and Castle Health. `MILESTONES` hands out nearly one more thing per wave (`why` is the line that explains it), screens and extras open with `meta.past(wave)`, the first waves are softer (`soft`), and Tier 2 opens at wave 40 (`tierWave`). Saves from before 1.31 are marked `vet`: nothing is locked for them and hints are off (Settings turns them on).

## Versions
`VERSION` is what players see (1.31); `RELEASE` counts every update and is what cloud saves and file addresses use. `tools/publish.sh "message" major` goes to the next whole number.

## How it plays
- Between waves everything waits for the horn (or Auto). People collect drops, repair and build.
- Attacks come from the north, then east (wave 8), west (16) and south (26).
- Land (Utility) sets how far out you can build; the camera pulls back with it. Ranges do not grow with land.
- Walls: one wall with four stages (`WALLS`): logs, reinforced (wave 12), stone (32), runes (Tier 2, wave 10). Each piece is upgraded in place; auto-upgrade raises the weakest first.
- Spike pits have levels and evolve into Molten Pits (Tier 2, wave 45). They only hurt what stands on them: test with the `moat` layout and `LAND=2`.
- Every tier from 3 up opens with a headline (`HEAD` in `js/data.js`): an evolution (`EVOLVE`) or a new tower. A tower of `EVOLVE_LV` can evolve for supplies until the siege ends.
- Every tower is paired with a special (`with` in `BUILD`): it does a small version of it on its own, and joins in when the player casts it (`join` in `js/sim.js`). Obelisks relay and boost Stormcall (`chain`, `storm`). Runes spent on a special's Damage also strengthen its tower (`LINK`).
- The plan (`js/planner.js`) is edited from the Siege page and saved in `meta.d.plan`. A siege starts with a copy; with Auto-build on, villagers put it up in order as supplies allow. Changes during a siege never touch the saved plan; the recap and the editor can copy the last layout (`meta.d.last`) into it.

## Balance
Pacing: the first siege ends near wave 10, and Tier 2 opens around the sixth siege, a bit over an hour at ×1.

    node tools/balance.mjs 10 2 gap          # 10 hours, 2 players, layout gap|full|far|none
    ARENA=25 node tools/balance.mjs 1 16 full # same upgrades for each layout, 16 sieges
    TOWERS=frost,frost NOEVO=1 ARENA=25 node tools/balance.mjs 1 16 full  # chosen towers, never evolved

Things learned: keep walls worth building (compare with `none`), and make sure nothing can attack from beyond every defender's reach, or waves never end.

Art: PixelLab. Characters walk and attack from sheets in `assets/anim/`, packed by `tools/build_anims.py` (needs ffmpeg), which also writes `js/anims.js`.

## People

Jobs live in `JOBS` in `js/data.js`: builders, archers, gatherers, guards, apprentices, healers and alchemists. Apprentices are stationed in magic towers (`CREW`: how much stronger the tower gets). Healers, alchemists, builders and guards have workplaces (`crew` in `BUILD`): Medic's Tent, Alchemist's Den, Mason's Yard, Barracks. Archer towers and bunkers are `kind: 'post'` buildings; `f.at` is the building someone is inside, `f.goal` the one they are heading to. People who live through enough waves of a siege rise through `RANKS`. The `mage` sheet is the wizard on the tower; `KEEPS[].mage` is where he stands.

## Saving

Progress is kept in the browser's `localStorage`: every few seconds during a siege (mid-battle too, `Run.battle()`), after every tap, and when the game is hidden or closed. Only the copy opened last may write. `tools/stamp.py` puts the version on the script and style addresses.

Cloud saves (`js/cloud.js`) are optional and use a private code. `tools/supabase_saves.sql` sets up the table and is run once by hand in Supabase. Each upload names the revision it builds on, so a device can never silently replace progress it has not seen; when two devices both have new progress the player picks one.

A device can hold two games: the main one and a second one for playing from the start again (Settings, Playing). `wizards-keep-slot` says which is open, and the second is saved under `wizards-keep-save2-second`. It never uses the cloud or the play stats.

Everything that can be unlocked is shown from the start, grayed out with what opens it: `lockText` (full) and `lockShort` (tiles) in `js/data.js`, `later()` and `gate()` in `js/main.js`. Specials join the battle bar only once unlocked.

## Home-screen icon

iOS fixes an icon's settings when it is added. Icons open `?app=2`, which tells the game that iOS starts it below the clock (`fit()` in `js/main.js`). Do not bring back `black-translucent`: WebKit bugs 301994 and 313800.

## Building art
Every building shares the keep's look: dark slate-blue stone, black outline, curved claws, one glowing colour per special (PixelLab, with `keep.png` as the style image). Pictures are cropped to the drawing; `BIG` in `js/render.js` sets how large each is drawn, at about the keep's pixel size, so nothing looks bigger than the tower. `watch.png` and `turret.png` keep their full 48×60 frame, because the archers' platform is measured from it.

## Offline
`sw.js` keeps a whole copy of the game on the device and serves it from there. `tools/stamp.py` lists every file in it with a fingerprint; a new release is stored only when all files match, then the page moves to it (at once if nobody has touched the screen, otherwise by a button on the Siege page). `js/offline.js` registers it, but not on localhost unless the address has `?offline`.

## Goals, newcomers and big moments
- **Enemies by tier**: `ENEMIES` in `js/data.js`. `t`/`w` say when a newcomer first appears and `share` how common it is; `bossOf(tier)` picks the boss. Their tricks (healing, digging, summoning, fire) are in `tricks()` in `js/sim.js`.
- **Achievements** are `DEEDS` (steps, payouts in `DEED_PAY`), counted from lifetime totals in `Meta.count()`. **The daily siege** is `TWISTS`, `DAILY` and `twistOf(day)`; its save sits in `meta.d.day.snap`, apart from the normal siege.
- **Tower fall, wave flourish**: `collapse()` and `cheer()` in `js/render.js`. Card flip: `.reveal` in `style.css`.
- **Upgrade pictures**: `STAT_IMG`. **Worn walls**: `wornArt()`; a wall only gets a health bar below 35%, or when selected.
- `tools/balance.mjs` takes `FROM` (tier), `SHOP`, `SECS` and `TWIST`.
- **Gifts** (`CHEST`, `VISITS` in `js/data.js`; `visit()`/`openGift()` in `js/meta.js`): a chest every 4 hours, and rewards for days played in a week (from Monday) and a month. Login days alone are not progress to the cloud save (`mark()` in `js/cloud.js`).

## Its own game

The menus were redesigned in 1.42 to 1.45 so the game stands apart from other tower defense games before an App Store release. Code ids kept their old names, so saves still work.

| In the game | In the code |
|---|---|
| The Keep and its rooms | page `shop`, `ROOMS`; a room's upgrades are the `STATS` with its key as their `tab` |
| Ages (one valley, later in time) | `tier`, names, years and cutscene lines in `LANDS`; the cutscene is `js/passage.js` |
| What makes each age different | `RULES` (one per age), `TRAITS` and `KINDS` in `js/data.js`; `takes`, `kill` and `raise` in `js/sim.js`. Only some enemies carry a trait, and only in their own age (the Last Age mixes them) |
| What enemies wear in each age | `LOOKS` in `js/data.js`: four armour sets drawn with PixelLab (`AGES` in `tools/build_anims.py`), and colour changes the game makes itself (`dress` in `js/render.js`) |
| Relics, places by the crystal | `CARDS`, `cardSlots`, page `cards` |
| Stormcall, Hungry Rift, Harvest Moon | specials `chain`, `vortex`, `golden` |

## Splash, credits, stats and events

- **Pocket Change Games splash** (inline in `index.html`): the shared studio animation (`assets/brand/splash_sheet.png`) with this game's wizard and goblin around it. It doubles as the loading screen until `js/main.js` sends `keep-ready`. `assets/brand/logo.png` is its last frame, for Credits and `privacy.html`.
- **Play stats** (`js/stats.js`): anonymous, off switch in Settings, only sent from the live site. `tools/supabase_stats.sql` sets up the table once; `node tools/report.mjs` prints the totals (needs the private report key in `~/.wizards-keep-report-key`). Until the script is run, events wait on the device.
- **Loft bonus in building details** (`build`, `loftRaises` in `js/info.js`): the facts are worked out with and without the Loft level, and the difference is shown. A new stat needs nothing extra.
- **Recent sieges** (`record`, `details` and `sieges` in `js/main.js`): the last 15 sieges are kept in `d.log`, newest first. The end screen and the list draw the same tables from one entry.
- **Relic rarity** (`rar` in `CARDS`, `RELIC` for second effects): each rarity should beat the one below it. In bot sieges a level 7 relic worn alone adds about 2 to 5 waves if Common, 6 to 9 if Rare and 8 to 20 if Epic; Coin Sack is Rare for its gold. Compare over several shop levels, because sieges pile up at boss waves.
- **Builds** (`BUILDS` in `js/data.js`, `useBuild`, `refund` in `js/meta.js`): three presets of gold upgrades, rune upgrades, relics, plan and jobs, open from the Withered Age. The build in use lives in the save itself; the others wait in `d.builds`. A switch refunds everything at today's prices and buys the other build again. A siege under way keeps the build it began with (`snap.build`).
- **Relic sets** (`SETS` in `js/data.js`, `Run.set(id)`): three relics worn together wake a bonus as strong as the weakest of them. No relic is in two sets, and the Epics are in none. Two sets awake at once add `UNION` on top, so six places can hold a mixed build. `castleHit(tier)` softens blows to the castle from the second age on, so that Castle Health and the Bulwark matter.
- **Help with the Age of War** (`bossEase` in `js/data.js`, `shut()` in `js/sim.js`, `basics()` in `js/main.js`): its wave 20 boss has 60% of the usual health and damage. After a fall in the second or third age, the end screen says if the wall was open or, in the second, if nothing could break shields.
- **Ages that demand a build** (`ward`, `best` in `RULES`; `SIDES`, `wardOf`, `WARD` in `js/data.js`): damage comes from four sources (wizard, walls, magic, people), one per relic set. From the Withered Age on, each age lets only a share of some sources through, setting in over waves 4 to 20. Crystal enemies (`TRAITS.crystal`) harden against a source once it has dealt half their health, so the last two ages want two sets. `advice()` in `js/main.js` names the answer after a defeat. To check: time each age from the same start with the right build and a wrong one.
- **Relic mastery** (`MASTERY` in `js/data.js`): once a relic is full, gems raise it a tenth of a level at a time, at 100 gems plus 25 for each step before it. `meta.relicPower(id)` is the level a siege uses. Measure it with `MASTER=20 T=3 ARENA=40 FOLK=6 SECS=50 node tools/balance.mjs 1 400 full`.
- **Tower looks** (`WARDROBE` in `js/data.js`, drawn by `js/looks.js`): colors, robes, company and weather bought with gems on the Relics page, open from wave 20 of the first age. Pictures only, never the battle. `d.looks.own` is what was bought, `d.looks.on` what is worn from each shelf. A new robe color is one line in `DYES`.
- **Lantern Festival** (`FEST` in `js/data.js`, `fest`/`addFlames`/`light` in `js/meta.js`): two weeks on, two weeks off, from 2026-12-26. A wave beaten is 1 flame, a lamp thief (every fifth wave) 5, at most 120 a day; 1,000 flames light all 14 lanterns, so about 9 days of play finish it.

## Who does the damage

The wizard is meant to be the star. In a well-upgraded siege his bolts and specials do 55-65% of the damage, towers and people most of the rest, and Briar Walls and pits under a quarter: they buy time. `S.aim` (Far Sight) and overcharge strengthen the specials he casts (`S.spell`); Stormcall scales from Bolt Power alone, because it rides on every bolt. Save version 7 removed Moneylender and folded Soul Siphon into Mending Stone, with refunds (`tidyUpgrades` in `js/meta.js`).

## Computer screens and feedback

At 960x540 and up, wider than tall, `layout()` in `js/main.js` puts the `pc` class on the page: specials and the horn on the left, the map in the middle, building and upgrades on the right. All of its styles start with `.pc` at the end of `style.css`. `say()` turns "tap" into "click" there. Keys press the buttons on screen (`KEYS`), and pointing at anything with `data-info` shows its details.

Players send notes with `js/notes.js`; run `tools/supabase_notes.sql` once in Supabase to receive them, and `node tools/report.mjs` to read them. Written notes earn gems (`NOTE_PAY`), the same for praise and complaints.
