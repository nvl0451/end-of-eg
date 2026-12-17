# Elderglen v2 — Story Core V2: генератор уникальных детективных дел

**Статус:** проектный документ + рабочий прототип S0 (`examples/elderglen-v2/public/scene/story-core.js`, 10/10 тестов `tools/test-story.cjs`).
**Область:** сюжетное ядро детективной dark-fantasy-драмы для гибрида «LLM-разум + 60 fps тело + детерминированное ядро + Director» (`docs/AGENT_ARCHITECTURE_V2.md`).
**Вне области:** финальные тексты диалогов, конкретные промпты, реализация 3D-сцен (см. §3 и план S1), изменение чужих файлов (`engine/`, `agents/`, `server.js`, `docs/AGENT_ARCHITECTURE.md`).

---

## 1. Главный тезис

Уникальность истории не берётся из «более умной LLM». Она собирается из четырёх слоёв:

1. **Созвездие дела** — seed выбирает не только «убийца + жертва», а всю цепочку: мотив → метод → **источник средства** → **место убийства** → **частичного свидетеля с причиной молчать** → **1–2 скрытых слоя деревенских муток** (долг «Овна» и закладная Лорда, письма Леди, долг Игана, дорога Миры, обещание повстанцев, старый договор с лесом, змей под замком) → **подставу** (кого винят и какой уликой).
2. **Физическая деревня** — восемь пространств (таверна, площадь, конюшня, хижина снаружи/внутри, замок снаружи/внутри, лес) с **вратами доступа**: чары хижины, стража замка, ночной лес. Врата открываются по-разному в каждом seed (услуга, доверие, взятка, доклад капитану, приглашение Леди, маскировка, ночь, оберег).
3. **Старая магия как второй слой правды** — чары-замок, знаки (`omen`-улики, которые читает только Элира/дух), травы и зелья, договор с лесом, змей под замком. Магия меняет и способ убийства, и то, кто может найти след.
4. **Правила лжи и давления** — у каждого паспорт: `secret`, `alibi` (что говорит о ночи), `knows[]` (фрагменты правды, не всё), `tells` (как тело выдаёт), `breakingPoint` (какая улика/свидетель/страх/доверие ломает версию). Плюс показания (`testimony`: кто, что, при ком сказал), которые ядро фиксирует из перцептов тела.

Итог: сеттинг один (Элдерглен, «Золочёный овен», старые боги), а расследование каждый раз другое — другая география доступа, другие лжецы, другая цена правды, другой финал.

---

## 2. Что уже есть: инвентаризация

### 2.1. Ядро (V1-скелет, `examples/elderglen-v2/engine`, `agents`)

| Элемент | Где | Что даёт |
|---|---|---|
| `createSkeleton(seed)` | `engine/world.js:356` | `truth = {killer_id, motive, method, frame, mask}`; убийца — один из 5 не-Лордов; 9 улик (`c1–c3` definitive, `c4–c6` false, `c7–c9` side), раскладка `clueLayout(seed)` по 6 локациям (макс. 2/локацию); 6 ядровых + 2 экстра; часы `lord_patience/dawn/rumor_fire`; три цели игрока |
| `rules.js` | `engine/rules.js` | `discoverClueFor`, `updateProgress` (убийство раскрыто = ≥4 улик найдено **и** убийца мёртв/арестован/изгнан), `updateBeliefsForTurn` (увидел/потерял/ищет), `addAffect/addStrike/addCrime`, `advanceGoal/rewardGoal` (личные цели), `canNpcFindClue`, `addRumor` |
| `plans.js` | `engine/plans.js` | личные линии 10×10×10 на персонажа/архетип; `ADAPT_PLAN`, `SET_NPC_PLAN`; очки ставит только ядро |
| `commit.js` | `engine/commit.js` | 29 инструментов персонажа (`SEARCH`, `SAY`, `GIVE_CLUE`, `ACCUSE`, `CONFESS`, `REPORT`, `LIE`, `SHARE_RUMOR`, `STEAL`, `THREATEN`, …), `ACCUSE` арестует убийцу при ≥4 найденных уликах; `CONFESS` убийцы → `truthTold`; Director-инструменты (`ADVANCE_CLOCK`, `SET_PRESSURE`, `SET_ORDER`, `DISPATCH_PATROL`, `TRIGGER_EVENT`, `SPREAD_RUMOR`, `OPEN_SCENE`, …) |
| `turn.js` | `engine/turn.js` | ход: предброски → рутины/время суток → интент игрока → убеждения/погоня → параллельные Character Agents → коммит по приоритетам → Director → глава каждые 10 ходов / финал (макс. 50) |
| `agents/character.js` | | приватный observation + полная личная история; знает только своё; убийца знает правду о себе |
| `agents/director.js` | | глобальная правда + отчёт; 2–4 предложения нарратива + 0–2 команды; реплики NPC не пишет |
| `agents/ending.js` | | вердикт (`solved/unsolved/fallen/exiled/retaliated/slain/other`), судьбы, эпилог, сцена — из фактов ядра |

Чего в ядре **нет** (и что добавляет этот документ): источник средства, место убийства как объект, свидетель с точкой перелома, скрытые слои, «созвездие» как данные, врата доступа, физический паспорт улики, журнал показаний, магический слой.

### 2.2. Найденные локации (ассеты)

| Пространство | Статус | Где лежит |
|---|---|---|
| **Таверна, интерьер** `tavern_in` | **готово, v2, живой сим** (60 fps, 4 актёра, огонь, Lab) | `examples/elderglen-v2/public/scene/tavern.js` (966 строк) + `tavern-stage.js` + `living.js` + `cast.js` |
| **Площадь** `square` (предварительная; дублирует экстерьер таверны и конюшни) | **порт в v2 (S1)**: legacy-сцена с масштабируемой плотностью сплэтов (`opts.spacing`), 46k сплэтов, сборка ~2 с, 60 fps | `examples/elderglen-v2/public/scene/square.js` (порт `examples/elderglen/square.js`, `EGMakeSquare`, сцена `village_square`, 7 хотспотов: `goto_tavern`, `goto_stables`, `goto_herbalist`, `goto_castle`, `goto_forest`, `well`, `stalls`); превью `docs/previews/village-square.png`; референс `.claude/skills/ink-studio-pixel-3d/references/square.reference.js` |
| **Экстерьер замка** `castle_ext` | **порт в v2**: fp-виста `castle.js` + `keep-paint.js` (127 644 сплэта, сборка ~10.5–12.5 с, 60 fps; вход в `castle_in` через `enterSpace('castle_in')` / куэ `SPACE`) | `examples/elderglen-v2/public/scene/castle.js` + `keep-paint.js` (портировано из `end-of-eg-castle\examples\elderglen\`, ветка `feat/heartwood-v19`); `STAGE_LOCS.lord_castle = castle_ext` + `subs.castle_in` |
| **Экстерьер хижины** `hut_ext` | **порт в v2**: fp-виста `herbalist.js` + `hut-paint.js` (Heartwood v20; 102 391 сплэт, сборка ~5.2 с, 60 fps; сова на стойке, арка, отражение-скелет, светлячки; вход в `hut_in` через `enterSpace('hut_in')` / `SPACE`) | `examples/elderglen-v2/public/scene/herbalist.js` + `hut-paint.js` (портировано из `end-of-eg-castle\examples\elderglen\`, ветка `feat/heartwood-v19`); `STAGE_LOCS.herbalist_shack = hut_ext` + `subs.hut_in` |
| **Конюшня** `stables_in` | **прототип S1** (`spaces.js`: стойла, лошадь, ясли, сено, фонари; 68k сплэтов desktop / 29k phone, 60 fps) | `examples/elderglen-v2/public/scene/spaces.js` |
| **Хижина, интерьер** `hut_in` | **прототип S1** (`spaces.js`: очаг с котлом, полки со склянками, пучки трав, стол, свечи; 47k / 21k, 60 fps) | `spaces.js` |
| **Замок, интерьер** `castle_in` | **прототип S1** (`spaces.js`: колонны, помост и трон, знамёна, длинный стол со свечами, жаровни, люстра; 63k / 27k, 60 fps) | `spaces.js` |
| **Лес** `forest` | **прототип S1** (`spaces.js`: лунная тропа, сосны, Чёрный омут с бликами, рунный камень, светлячки; 85k / 38k, 60 fps) | `spaces.js` |

**S1 — location stage в `tavern-stage.js`:** реестр `STAGE_LOCS` (6 ядровых локаций → 8 пространств: у `herbalist_shack` и `lord_castle` по два — экстерьер `hut_ext`/`castle_ext` (primary) и интерьер `hut_in`/`castle_in` (`subs`)), ленивая загрузка сцен (`/scene/square.js`, `/scene/spaces.js`, `/scene/keep-paint.js`→`/scene/castle.js`, `/scene/hut-paint.js`→`/scene/herbalist.js`), кэш миров `spaceCache` по `spaceId`, `applyLocationWorld(loc, spaceId)`, `enterSpace(spaceId)` (и куэ `{type:'SPACE', space}`), `syncGame(view)` переключает мир по `view.player.location` (при новом визите/сессии `S.game.space = null` → экстерьер), камера из `world.cam`; fp-висты (`world.fpCam`) получают `fpCam(clamp(yaw), clamp(pitch))` в `computeRenderCam`, рендерятся на родной сетке 640×360 (`world.artWidth/artHeight`) с выходом на `pixelTarget()`, каст и хотспоты у экстерьеров пустые (`getHotspots=()=>[]`), у интерьеров — из `spaces.js`; `isTavernActive()` = активна любая показанная локация, таверна-сим и Lab остаются на `S.mainWorld`; `showLocation(loc, castIds, spaceId)`; API `locations()`, `space()`, `enterSpace()`. Игровые хотспоты-объекты (`getHotspots`) — из меты пространств.

Старые иконки-локации (256×256) для UI/карты: `examples/elderglen/assets/locations/*.png` (forest, herbalist_shack, lord_castle, stables, tavern, village_square). Каст: `LOOKS` в `cast.js` уже содержит все 24 образа (6 ядровых + 18 экстра), но в живом сим-касте сейчас только `mira, bram, igan, elyra`; `ink_cast.js` даёт mesh-актёров для `mira, bram`, остальные скульптятся сплэтами.

### 2.3. Прототип сюжетного ядра S0 (`public/scene/story-core.js`)

Чистый модуль (браузер `EGStoryCore` / Node `require`), без DOM и LLM:

- `skeletonDraw(seed)` — **совпадает с ядром**: те же потоки `rngFor(seed,'skeleton','world')` (убийца → подстава → жертва) и `clueLayout(seed)` (раскладка c1..c9). Seed 12345 → Мира / Брам / Вилла Эш, c1 таверна, c2 площадь, c3 конюшня, c4 хижина, c5 лес, c6 замок, c7 таверна, c8 площадь, c9 конюшня.
- `generateCase(seed)` → `CaseConstellation` (JSON ≤ ~25 КБ): truth, murder-место, source, witness(+witness2), frameSetup, layers, magic(+omenClue), 9 паспортов улик, cast-листы 6 ядра + 18 экстра, gates 8 пространств, часы, roster.
- `checkCase(cs)` — инварианты (валидность, достижимость улик, открываемость врат, согласованность ролей; ловит подмену).
- `varietyReport(cases)` — метрики разнообразия; `caseSummary(cs)` — читаемая сводка.

**Замер на 300 seed-ах** (`i*7919+13`, i=0..299): убийцы — все 5 (≈52–69 каждый); подставы — все 6 ядровых; 10 разных источников, 12 мест убийства, 17 свидетелей, 21 пара скрытых слоёв, 16 вариантов врат, **299 уникальных комбинаций из 300**, 189 уникальных «векторов правды» (убийца+подстава+источник+место); магия вкл/выкл ≈ 174/126; 0 провалов `checkCase`.

---

## 3. Восемь пространств и врата доступа

```text
                 [лес forest]───(ночью: духи/оберег)───[хижина hut_ext ⇄ hut_in (чары)]
                    │                                         │
              (ночью опасно)                                  │
                    │                                         │
 [площадь square: таверна-снаружи, конюшня, колодец, замковая дорога]──[замок castle_ext ⇄ castle_in (стража)]
                    │
             [таверна tavern_in]   [конюшня stables_in]
```

| Пространство | Ядровая локация | Доступ | Кто на вратах | Что внутри (места/зоны) |
|---|---|---|---|---|
| `tavern_in` | `tavern` | открыт (старт) | — | стойка/погреб (`bar_back_*`), очаг, кладовая, столы; каст: Мира, Брам (+ Иган, Элира в живом симе) |
| `square` | `village_square` | открыт | — | колодец, рынок, переулок; хотспоты-переходы в таверну, конюшню, к хижине, замку, лесу |
| `stables_in` | `stables` | открыт (Иган пускает) | Иган | стойла, сеновал, двор |
| `hut_ext` | `herbalist_shack` | открыт (сад, порог) | Элира (говорит через дверь) | сад, кривая дверь, берег/озеро (Heartwood) |
| `hut_in` | `herbalist_shack` | **закрыт: чары** | Элира | очаг, сушильные полки |
| `castle_ext` | `lord_castle` | открыт (стоять у ворот, говорить со стражей) | `guard_viper` | ворота, двор, стена с змеем |
| `castle_in` | `lord_castle` | **закрыт: стража** | `guard_cobra` | большой зал, солярий Леди, старая лестница |
| `forest` | `forest` | днём открыт; **ночью закрыт: духи** | — / духи | тропа, поляна, берег Чёрного омута |

**Методы открытия (генерятся на seed, `buildGates`):**

| Врата | Всегда | Вариант seed-а |
|---|---|---|
| `hut_in` (чары) | `offering` — вернуть рябиновый оберег / принести ночной цветок (`forest_herb`, NPC `elyra`); `invite` — доверие Элиры ≥ 0.35; `stealth` — hard Stealth (провал будит чары на всю площадь) | `night` — после заката чары слабеют (≈60%); `token` — показать рябиновую ветку (≈50%) |
| `castle_in` (стража) | `report` — привести капитану виновного/реальную зацепку (`guard_cobra`, favor `report`); `lady_invite` — Леди приглашает за стоящую сплетню/письма (доверие ≥ 0.3); `service` — поклясться Лорду в услуге | ровно одно из двух: `summons` (Лорд зовёт, когда имя имеет вес ≥ 0.45) **или** `disguise` (плащ шпиона/табард стражи: предмет `spy_cloak` + standard Stealth) |
| `forest` ночью | `daylight` (утро/полдень/закат); `elyra_token` (доверие Элиры ≥ 0.25) | `forest_bond` — только если активен слой `old_pact` |

**Отказ врат** — не «нельзя», а событие: реплика-отказ (`refuse`), перцепт свидетелям, рост слухов/подозрения; при `stealth`-провале — тревога. В live-сим-сцене врата реализуются как физический барьер + НПС на пороге, который говорит через `say` (Элира за дверью, стражник у ворот), а не как системное сообщение.

---

## 4. Созвездие дела (`CaseConstellation`)

```jsonc
{
  "v": 1, "seed": 12345,
  "truth": { "killer": "mira", "killerName": "Mira", "frame": "bram", "frameName": "Bram",
             "victim": { "alias": "Willa Ash", "occupation": "village scribe", "visible_cause": "…", "hidden_detail": "…", "found_at": "village_square" },
             "method": { "kind": "poison", "label": "A bottle of the Gilded Ram's best, spiked with nightshade." },
             "motive": "The dead was going to take her out of Elderglen." },
  "murder": { "site": "hut_kitchen", "placeLabel": "the herbalist's hearth", "space": "hut_in", "location": "herbalist_shack", "zone": "hearth", "time": "night" },
  "source": { "id": "elyra_garden", "label": "a phial of the herbalist's tincture", "holder": "elyra", "place": "hut_garden", "item": "it_herbs",
              "what": "some of her deadliest stock was taken from the garden", "fragment": "…", "detail": "…" },
  "witness": { "who": "elyra", "name": "Elyra", "saw": "a figure hurry from the herbalist's hearth towards the square, and the night-birds went silent",
               "silent": "distrust", "whySilent": "she will not help a stranger hunt her neighbours for free",
               "breaksBy": { "kind": "favor", "npc": "elyra", "value": "return_charm" } },
  "witness2": { "who": "spy_red", "heardOnly": true, "saw": "…", "breaksBy": { "kind": "payment", "item": "coin", "value": 5 } },
  "frameSetup": { "frame": "bram", "clueId": "c4", "planted": "A tavern chit for three ales, unpaid…", "rumor": "the killer whispers that Bram had cause" },
  "layers": [ { "id": "igan_debt", "title": "Igan's ledger and the stable debt", "owners": ["igan"], "pressure": "rumor_fire", "magic": false },
              { "id": "rebel_pledge", "title": "The rebels' pledge to the village", "owners": ["rebel_boss","bram","local_heckler"], "pressure": "rumor_fire", "magic": false } ],
  "magic": { "active": false, "flavor": "herb", "omenClueId": null, "omenPlace": null },
  "clues": [ /* 9 паспортов, см. §5 */ ], "omenClue": null,
  "cast": { /* 6 ядровых листов, §6 */ }, "extras": { /* 18 архетипов */ },
  "gates": { /* §3 */ }, "roster": { "core": ["lord_harmon","lady_harmon","elyra","igan","bram","mira"], "extras": ["guard_adder","spy_red"] },
  "clocks": { "lord_patience": {"value":0,"max":8}, "dawn": {"value":0,"max":10}, "rumor_fire": {"value":0,"max":5} }
}
```

**Потоки RNG:** `rngFor(seed,'skeleton','world')` — убийца, подстава, жертва (как в ядре); `clueLayout(seed)` — локации улик (как в ядре); `rngFor(seed,'story','constellation')` — источник, место, слои, магия, свидетель, подставная улика, тексты; `rngFor(seed,'story','gates')` — варианты врат. Всё воспроизводимо: одинаковый seed → байт-в-байт одинаковый кейс.

**Таблицы созвездия (в `story-core.js`):**

| Таблица | Содержимое | Кол-во |
|---|---|---|
| `METHOD_KIND` | lord blade; lady/elyra/mira poison; igan blunt; bram fall | 4 вида (лорд-убийца ядром запрещён → живых 3) |
| `SOURCES[kind]` | кто держит средство, что у него пропало, где след, текст улики c2 | 16 (по 4 на вид) |
| `SITE_POOL[kind]` | места убийства под метод (таверна/замок/хижина/лес/площадь/конюшня) | 22 места (`PLACES`) |
| `WITNESS_ROLES` × `LOCATION_WITNESSES` | 19 ролей свидетелей: что видел, почему молчит (`shame/protection/fear/profit/loyalty/distrust/power/pride/other`), чем ломается (`trust/evidence/favor/threat/payment/lore`) | 19 ролей |
| `LAYERS` | 7 скрытых слоёв: `ledger_debt`, `ladys_letters`, `igan_debt`, `miras_road`, `rebel_pledge`, `old_pact`, `serpents_wake` (редкий) | 7, выбирается 1–2 |
| `FRAME_LEAD` | подставная улика c4 под каждую возможную подставу (все 6 ядровых) | 6 |
| `KILLER_TRACE` | след убийцы c1 (его мир/ремесло/ткань) | 6 |
| `GENERIC_FALSE` / `TOWN_HOOKS` | ложные следы c5/c6 и побочные зацепки c7–c9, если слой дал меньше 3 крючков | 4+3 |

---

## 5. Паспорт улики (`CluePassport`)

```jsonc
{
  "id": "c2", "category": "weapon", "definitive": true, "omen": false,
  "location": "village_square", "space": "square", "place": "square_well", "placeLabel": "the village well",
  "text": { "fragment": "A wine bottle wiped but not clean; the dregs smell bitter as almonds and nightshade.",
            "detail": "A bottle from the Gilded Ram's cellar behind the bar. …" },
  "implicates": ["mira"], "sourceOf": "ram_cellar", "sourceHolder": "bram", "site": null, "layerHook": null, "contradicts": [],
  "state": "intact",                  // intact | found | shared | destroyed | forged | planted
  "knownBy": [],                      // кто знает (игрок и NPC)
  "discovery": ["search", "sight"],   // search (бросок), sight (лежит на виду), track, omen, testimony
  "physical": { "burnable": true, "stealable": true, "plantable": true, "concealed": true },
  "requires": null                    // для omen: { "lore": true, "actor": "elyra" }
}
```

Правила:
- **c1–c3** (definitive) всегда `implicates: [killer]`; **c4** — подставная улика `implicates: [frame]`; **c5–c6** — общие ложные следы; **c7–c9** — крючки скрытых слоёв (`layerHook`), текст зависит от выпавших слоёв; **o1** (`omen`, только при активной магии) — `requires: {lore:true, actor:'elyra'}`.
- Раскладка по локациям — ядровая (`clueLayout`); место внутри локации — из `PLACES` (для замка/хижины: definitive → интерьер, false/side → экстерьер). Для таверны у мест есть якоря (`bar_back_3`, `hearth_1`, `bar_back_4`, `tableA_side`) — маркеры улик ставятся в живую сцену.
- **Живой цикл улики** в V2: лежит в точке/у персонажа → `SEARCH`/`sight`/`omen` находит (ядро: бросок + запись `knownBy`) → `GIVE_CLUE`/`say` передаёт знание → её можно **поднять, подбросить, украсть, сжечь** (`burnable` + реальный огонь в таверне/хижине) → `state: destroyed` (ядро фиксирует; расследование уходит на другие каналы: показания, c1/c2/c3, признание). `forged` — подделка (кража бланка/письма + `LIE`).
- **Никаких тупиков:** каждый definitive-кейс имеет ≥4 независимых путей к правде (3 definitive-улики + свидетель + источник/признание), проверяется `checkCase`.

---

## 6. Паспорт персонажа v2

```jsonc
"mira": {
  "id": "mira", "name": "Mira", "station": "Barmaid, Bram's daughter", "home": "tavern", "homePlace": "tavern_cellar",
  "publicFace": "A quick, tired barmaid who hears everything and forgets nothing.",
  "goal": "Buy my freedom from Elderglen and build a life of my own.",
  "tells": ["a serving rag wrung too hard", "a smile that arrives a breath late"],
  "layers": ["miras_road"],
  "secret": "I killed Willa Ash: The dead was going to take her out of Elderglen. A bottle of the Gilded Ram's best, spiked with nightshade.",
  "alibi": { "claim": "Cleaning up the taproom and counting the day's secrets. — and I saw Bram near the square that night.",
             "truthful": false, "hole": "the phial of the herbalist's tincture trail and the herbalist's hearth prints",
             "breaksBy": ["c1","c2","c3","elyra"], "scapegoat": "bram" },
  "knows": ["layer:miras_road", "killer:truth", "site:hut_kitchen", "source:elyra_garden", "frameSetup:bram"],
  "breakingPoint": { "evidence": ["c1","c2","c3"], "witness": "elyra", "trust": null,
                     "note": "confronted with the traces and the witness, the lie collapses (CONFESS → truthTold)" },
  "isKiller": true, "isFrame": false
}
```

Роли листа:
- **Убийца:** секрет = правда; алиби ложное, сваливает на `frame`; знает `killer:truth`, место, источник, подставу; ломается при предъявлении улик + свидетеля (или когда страх/ярость перевесят — через `affect`).
- **Подстава (`frame`):** алиби правдивое, но с дырой; знает `framed` (кто-то подкладывает след); очищается, когда ставят под сомнение `c4` и сопоставляют с c1–c3.
- **Держатель источника (`source.holder`, не убийца):** знает `source:<id>:<что пропало>`; говорит после предъявления `c2` или при доверии ≥ 0.4.
- **Свидетель:** знает `witness:<что видел>`; молчит по своей причине; ломается своим способом (`trust`, `evidence:<clue>`, `favor:<что сделать>`, `threat`, `payment:coin`, `lore:omen`).
- **Владельцы слоёв:** знают `layer:<id>` (свой грех); остальные — только слухи.
- **Духи** (`spirit_*`) дают показания только при активной магии (иначе не выбираются свидетелями).

Экстра-каст: 18 архетипов (`EXTRA_PROFILES`) — стража (adder/viper/cobra/mamba) с ролями врат, шпионы (red/black/ghost), руки Игана, завсегдатаи, повстанцы, духи; у каждого `want`, `secret`, `home`, `knows`.

---

## 7. Старая магия

| Уровень | Механика | Влияние на дело |
|---|---|---|
| **Чары хижины** (всегда) | врата `hut_in`, `lock:'ward'` | «зайти трудно»: Элира говорит через дверь (`knock`), внутрь — по приглашению/услуге/ночью/ветке/скрытности |
| **Знак (`omen`-улика o1)** | `requires:{lore:true, actor:'elyra'}`, `discovery:['omen']`; лежит у места убийства | второй канал правды: кто-то «читает» место; духи-свидетели ломаются через `lore:omen` |
| **Травы и зелья** | источники `elyra_garden`, `forest_patch`, `castle_stillroom`; предметы `it_herbs`, `it_draught`, `it_wine` (10 типизированных применений) | яд/противоядие/приворот как инструменты убийцы и следователя; улика c2 ведёт к травнику |
| **Старый договор (`old_pact`)** | слой; открывает `forest_bond` — ночной проход через лес; духи-свидетели | ночной лес перестаёт быть закрытым для «связанного»; часть правды — в знаках, не в словах |
| **Змей под замком (`serpents_wake`, редко)** | слой + поздняя эпик-арка (заготовка `engine/epics.js`); `magicActive` | масштабирует финал: суд над убийцей может стать прологом к пробуждению змея |

Магия не отменяет ядро: она добавляет **каналы улик и условий доступа**, всё считается детерминированно (`omen`, `requires`, `gate.methods`).

---

## 8. Показания, ложь, давление

- **`testimony` (новое, ядро):** `{id, t, turn, speaker, text, volume, target, heardBy:[actorIds], place, space, beatId}`. Заполняется из `perceiveSpeech` тела (кто реально слышал: шёпот — цель, публичная речь ≤ 4.8 м, крик ≤ 9.5 м) и Live Commit `SAY`. Свидетельство можно предъявить: `ACCUSE(evidence:[clueIds], testimony:[ids])`, `REPORT(info)`, `GIVE_CLUE`.
- **Ложь:** `SAY` (устно), `LIE`/`SHARE_RUMOR` (слух), ложное алиби из листа. Опровержение — сопоставление показаний (двое слышали разное / один путается в датах), улика (`c1–c3`, `o1`), свидетель.
- **Давление:** `trust` (уговорить), `favor` (услуга), `threat` (запугать — `THREATEN`, `strikes`), `payment` (монета), `evidence` (предъявить улику), `lore` (прочесть знак), публичная сцена (`OPEN_SCENE`), присутствие стражи, огонь/паника.
- **Точка перелома** у каждого своя (`breaksBy`, `breakingPoint`); после неё версия меняется: признание (`CONFESS` → `truthTold`), имя убийцы, место, «он/она заставил(а)».
- **Деревенское давление:** часы `lord_patience` (Лорд теряет терпение → патрули, ордер, закладная), `dawn` (время суток → рутины, ночные врата), `rumor_fire` (слухи → закрываются двери, растёт подозрение к чужаку); тред `murder`.
- **Анти-сходимость:** LLM-промпт персонажа прямо инструктируется: «ты не обязан помогать чужаку; у тебя свой секрет и свой интерес; врёшь, если прижали; говоришь правду только по своей причине или под давлением; не выкладывай всё сразу». Без этого LLM-деревня «добреет» и уникальность падает.

---

## 9. Ходы ↔ сцены ↔ реальное время; Director v2

- **Ход игрока** = крупный шаг: смена сцены/локации, время суток, проверки, Turn Mind-вызовы, коммит. Между ходами в активном пространстве работает **60 fps живая симуляция** (M0: тело + восприятие + рефлексы; M1+: планировщик и Live Mind).
- **Пространство = сцена:** диорама активной локации; NPC, чья `location` совпадает, физически присутствуют в ней (`SIM_IDS` + расширение каста), остальные — «в деревне» (offscreen) и приходят через `NPC_ARRIVE`/`enter` (дверь, ворота, тропа).
- **Врата** проверяются ядром при `MOVE`/`enter` (по `gate.methods` и текущим флагам/отношениям/предметам/времени); отказ → `refuse` + перцепт + слух.
- **Director v2** (см. `docs/AGENT_ARCHITECTURE_V2.md` §7) получает `SceneDigest` + `state.case`-сводку (без утечки игроку) и играет давлениями:
  - катализаторы: `bell_tolls`, `messenger_arrives`, `debt_collector`, `patrol_arrives`, `crowd_gathers`, `rumor_wave`, `fire_starts` (реальный огонь), `blackout`, `chandelier_falls`;
  - сцены: `OPEN_SCENE(trial|feast|duel|interrogation)` → якоря/роли/камера в активном пространстве, участники получают перцепты и роли;
  - приказы/патрули/расписания/погода/свет/дым — как в V1;
  - **не может:** писать реплики NPC, выдавать улики/признания, «решать» дело, телепортировать игрока.
- **Ритм:** акт I — таверна/площадь (цены, слухи, первые следы); акт II — врата (хижина/конюшня/лес/замок), давление растёт; акт III — суд/обвинение/пожар/финал. Часы и `dawn` сами подталкивают к смене акта.

---

## 10. Финал

- **Условия (ядро, детерминированно):** `murderSolved` (≥4 улик найдено **и** убийца мёртв/арестован/изгнан), `tavernStep ≥ 2`, `villageStep ≥ 2` (открывается после двух первых), `pendingEnding` (10 страйков → insta-kill), `turn ≥ 50`.
- **Вердикты:** `solved / unsolved / fallen / exiled / retaliated / slain / other`; судьбы персонажей и эпилог — Endings Agent из фактов ядра + **финального tableau** тела (кто где стоит, что сгорело, кто в цепях, кто ушёл в лес) + `testimony`-след (кто свидетельствовал против кого).
- **Эпилог помнит путь:** какие врата и как открывались, какие улики сгорели/подброшены, кто предал, кто спас. Один seed — разные финалы при разной игре.

---

## 11. Уникальность: формула и примеры

`Уникальность ≈ (5 убийц × 6 подстав × 3–4 метода × 4 источника × 5 мест × 6–19 свидетелей × 21 пара слоёв × 2 состояния магии × варианты врат) × решения LLM × тактика игрока × сохранённые последствия`.

Ни один элемент не «косметический»: убийца меняет `c1`, метод — `c2` и источники, место — `c3`/o1, подстава — `c4`, слои — `c7–c9` и давления, свидетель — канал правды, врата — маршрут.

**Реальные примеры из `generateCase`:**

- **seed 12345** — *Мира* (белладонна в вине «Овна»), подстава — *Брам* (таверновый чек), жертва — писарь Вилла Эш. Место убийства — очаг в хижине (`hut_kitchen`, `hut_in`), источник — фиал Элиры (пропали травы из сада), свидетель — Элира (видела фигуру, молчит из недоверия, ломается через услугу), второй — шпион в красном (продаётся за монету). Слои: долг Игана + обещание повстанцев. Врата: хижина — `offering/invite/stealth/token`, замок — `report/lady_invite/service/summons`. Улики: c1 в кладовой таверны, c2 у колодца на площади, c3 в стойлах, c4 (подброшенный чек на Брама) — у двери хижины, c5 в лесу, c6 на лестнице замка, c7/c8 — крючки слоёв. Игроку мало «найти 3 улики»: чтобы осмотреть место преступления, нужны врата хижины; чтобы разговорить Элиру — вернуть оберег; а подброшенный чек указывает на Брама, пока не сопоставлен с фиалом.
- **seed 5** — *Леди Хармон* (настойка наперстянки), подстава — *Брам*, жертва — сборщик Корвин Эш; место — очаг хижины, источник — ночной отвар у леса (держит Элира), свидетель — пьяный Иган (стыдно, что был там; ломается доверием). Слои: долг Игана + обещание повстанцев. Совсем другая игра: чтобы добраться до правды, надо открыть замок (приглашение Леди или доклад капитану) и разговорить Игана.
- **seed 3** — *Иган* (удар гирей), подстава — *Лорд Хармон* (копия указа), жертва — Корвин Эш; место — кладовая таверны, источник — камень с колодца (держит горлопан), свидетель — Мира (молчит от страха, ломается доверием). Слои: письма Леди + долг «Овна». Подстава против Лорда играет на руку самому Лорду: суд может стать инструментом захвата таверны.
- **seed 6** — *Брам* (падение в погреб, подстроенное под случайность), подстава — *Леди Хармон* (духи-письмо), жертва — повитуха сестра Мод; место — рыночные прилавки, источник — старая лестница замка, свидетель — Элира (услуга). Слои: долг «Овна» + долг Игана; магия активна (`omen` на прилавках). 
- **seed 1** — *Элира* (настойка, останавливающая сердце), подстава — *Иган* (стишок), место — очаг хижины, источник — её же фиал, свидетель — шпион в красном (монета), слои: повстанцы + долг «Овна».

---

## 12. Плейтест-протокол

**Цели:** (1) проверить, что симуляция выдаёт *разные* расследования, а не одну пьесу; (2) что деревня сопротивляется чужаку; (3) что каждое дело проходимо ≥2 путями; (4) 60 fps/быстрая загрузка/без ошибок консоли.

**Матрица прогонов:**
- 10 seed-ов × «любопытный чужак» (обойти таверну/площадь, спросить всех, искать улики, ломиться в хижину/замок);
- 3 seed-а (например 1, 5, 12345) × 3 тактики: «законник» (доклад капитану, суд), «шептун» (слухи, шантаж, шпионы), «мародёр» (кражи, поджог, побег);
- 1 seed × повтор с той же тактикой (проверка: тот же убийца, но другие реплики/союзы/финал).

**Что фиксировать (по `state` + `story-core`):** убийца/подстава/источник/место/свидетель/слои/магия; какие врата открыты и каким методом; какие улики найдены/уничтожены/подброшены; кто соврал и был ли пойман; кто арестован/погиб/ушёл; вердикт и судьбы; время/стоимость LLM; fps; ошибки консоли.

**Метрики уникальности:** доля уникальных комбинаций (seed-уровень, ожидаемо ≈1), число разных финалов, среднее число «сработавших» скрытых слоёв, число путей к правде на прогон, доля прогонов без признания (unsolved), «аудит сходимости»: повторяющиеся фразы/один и тот же маршрут решения. Провал плейтеста: >50% прогонов решаются одним и тем же способом, или деревня раскрывает всё при первом вопросе.

---

## 13. Технические контракты (что добавить в ядро и мост)

**`WorldState` (обратно совместимо):**
```jsonc
"case": { /* CaseConstellation (v1) — кладётся при старте из story-core; можно хранить компактно: truth/murder/source/witness/layers/magic/clues[].place/implicates/contradicts/cast[].alibi/knows */ },
"clues": [ { "...V1-поля...", "physical": { "space":"tavern_in", "place":"tavern_cellar", "anchor":"bar_back_3", "carrier":"place|holder|object", "burnable":true, "stealable":true, "plantable":true, "concealed":true }, "state":"intact|found|shared|destroyed|forged|planted", "requires": null } ],
"gates": { "hut_in": { "open": false, "openBy": null, "tries": 2 }, "castle_in": { "open": false, "openBy": null }, "forest": { "night": true } },
"testimony": [ { "id":"t_12", "turn":7, "t":42.3, "beatId":"beat_000131", "speaker":"mira", "text":"…", "volume":"whisper", "target":"bram", "heardBy":["bram"], "place":"tavern_cellar", "space":"tavern_in" } ],
"characters.<id>": { "alibi": { "claim":"…", "truthful":false, "hole":"…", "breaksBy":["c1","c2"], "broken":false }, "knows": ["killer:truth","site:hut_kitchen"], "breakingPoint": { … }, "tells": [ … ] }
```

**API ядра (M3–M5, изменения `engine/*` — зона владельца этих файлов):**
- `POST /api/start` — `story-core.generateCase(seed)` кладётся в `state.case`; `applyStartCommands`/Start Agent получают `case` как контекст (тексты улик/секреты уже согласованы).
- `executeTool`: `MOVE`/`enter` проверяет `gates` (открытие по методам: доверие/услуга/предмет/время/проверка/слой); `SEARCH` учитывает `clue.physical.place` (обыск в зоне/месте, `anchor` для тела); `GIVE_CLUE`/`ACCUSE` принимают `testimony`; `CONFESS` помечает `alibi.broken`.
- `commit.js` (fire/props): горение объекта-носителя улики (в таверне — `withTag`-объекты; в других пространствах — маркеры) → `clue.state='destroyed'`, событие `CLUE_DESTROYED` в EventLog/digest.
- `updateBeliefsForTurn`/`observeForMind` — перцепты тела конвертируются в `testimony` (кто слышал) и в «улику на виду» (`sight`).
- Director tools: `SET_GATE` (открыть/закрыть врата по основанию), `OPEN_SCENE` v2 (якоря/роли в активном пространстве), `TRIGGER_EVENT` с реальными последствиями (`fire_starts` → огонь в теле), `SPREAD_RUMOR`/`LIE` → слухи в `beliefs.rumorsHeard`.
- `publicView`: `case` не отдаётся; отдаются `clues` (найденные), `gates` (что известно игроку), `testimony` (слышанное игроком), `progress`.

**Мост к телу (`public/scene/*`):**
- реестр пространств (`story-core.SPACES`) → `Stage.setLocation(spaceId)`: загрузка нужной диорамы, камера, якоря/коллайдеры, ambient/свет; `player` спавнится у входа (дверь таверны, ворота замка, тропа).
- улики-маркеры в таверне: `place` → `anchor` (`tavern_cellar: bar_back_3`, `tavern_hearth: hearth_1`, `tavern_backroom: bar_back_4`, `tavern_tables: tableA_side`); нахождение — `perform go_to anchor` + `act idle_look` + Live Commit `SEARCH` → бросок ядра.
- врата в живом мире: Элира за дверью (`hut_door`), стражник у ворот (`castle_gate`), ночной лес (перцепт-предупреждение, «тропа путается»); попытка пройти без права → `perform` отклонён, `refuse`-реплика через `SAY`.
- каст: расширить `SIM_IDS`/`BUILD_ACTORS` (Лорд, Леди, стража, шпионы — образы в `LOOKS` уже есть), сцены-прототипы для `stables_in`, `hut_in`, `castle_in`, `forest`; `square`, `castle_ext`, `hut_ext` — из найденных ассетов (см. §2.2).

### 13.1. Патч-гайд: перенос семантики `story-runtime.js` в ядро (`engine/*`, `agents/*`, `server.js` — зона владельца ядра)

Референс-реализация — `public/scene/story-runtime.js` (чистые функции `(run, …) => result`, покрыты `test-play`/`playtest-story`). Рекомендуемый порядок переноса:

| `story-runtime.js` | Куда в ядре | Что перенести |
|---|---|---|
| `createRun` / `SC.generateCase(seed)` | `agents/start.js` + `server.js /api/start` | `state.case = generateCase(seed)`; `state.run` = поля `cluesFound/omenFound/gatesOpen/trust/favor/paid/threat/presented/broken/cleared/witnessBroken/heat/confession/truthTold/accusations/verdict/reason/rules`; `maxTurns=50`, `time='night'`, `coins=6`, `turn` — общий счётчик ядра. |
| `isAccessible`, `gateMethodAvailable`, `tryGate` | `engine/rules.js` (чистые проверки) + `engine/commit.js` (MOVE/ENTER и метод врат как действие хода) | Открытые пространства: tavern_in/square/stables_in/hut_ext/castle_ext; hut_in/castle_in — только `gatesOpen[space]`; forest — день или `gatesOpen.forest`. Методы из `case.gates[space].methods` (requires: trust/standing/favor/item/check/layer/timeOfDay). Провал check: `heat+1`, `d100>round(chance*100)`; `heat>=6 → unsolved:exposed`; успех/провал тратят 1 ход. |
| `searchLocation(run, loc, {space})` | `engine/commit.js` SEARCH | Кандидаты: `clues` с `location===loc`, `space===текущее`, `isAccessible`, не найдены; бросок `d100<=65` по `rngFor(seed,'run',turn,'search',loc)`; успех — до 2 улик слева; всегда 1 ход. Улика получает `state='found'`, `sight`/шум для перцептов соседей. |
| `readOmen(run, {loc, space})` | `engine/commit.js` (действие READ_OMEN) | Нужна `magic.active` + `omenClue`, нахождение в `omenClue.location/space`, accessibility; `lore` = trust Элиры ≥0.25 ИЛИ `gatesOpen.forest==='forest_bond'` (старый пакт; можно добавить `omenReader`); 1 ход; `omenFound=true`, `checkBreaking(...,'omen')`. |
| `socialize`, `doFavor`, `pay`, `threaten`, `acquire`, `reportToCaptain`, `setTime` | `engine/turn.js` (интенты) / `rules.js` | trust +0.15 (1 ход); favor[npc:what] (1 ход); pay — монеты из `coins`, без хода; threat +0.4, trust −0.2, heat +0.5 (1 ход); acquire forest_herb/rowan_twig (1 ход, при ночи переводит время в день), spy_cloak (6 монет или кража d100<=50, провал heat+1), coin (+4 монеты за 2 хода); reportToCaptain (нужна ≥1 базовая улика, 1 ход, favor guard_cobra:report + standing+2); setTime (1 ход). |
| `checkBreaking(run, who, trigger)` | `rules.js` + вызов после каждого изменяющего trust/favor/paid/threat/улики события | Рамка снимается при `c4` + любой из c1/c2/c3; свидетель ломается по `breaksBy` (trust/evidence/favor/threat/payment/lore); держатель источника — при c2 или trust ≥0.4; убийца — при всех c1+c2+c3 (найдены или предъявлены ≥3) + сломанный свидетель + все три предъявлены → `confession=true, truthTold=true`. |
| `ask(run, npc, topic)` | `agents/character.js` / промпт-контекст | Тексты-шаблоны тем + факты `knows`; в ядре их можно отдать LLM-персонажу как «что он знает / чего не скажет без давления», а `askTopic` использовать как детерминированный фолбэк без LLM. |
| `present(run, npc, evidence)` | `engine/commit.js` PRESENT/GIVE_CLUE | Валидны только найденные улики / `omen` (если прочитан) / `testimony` (если есть сломанный свидетель); добавляет в `presented[npc]`, вызывает `checkBreaking(run, npc)`; без хода. |
| `accuse(run, target)` | `engine/commit.js` ACCUSE | Порог: 4 базовые улики (c1..c9), или 2 при `truthTold`; верный — `solved:evidence` (или `confession_and_evidence`); неверный — `falseAccusations+1`, `heat+1`, trust −0.3, при 2 ложных → `unsolved:false_accusations`; 1 ход. |
| `spend/finish` | `engine/turn.js` | Каждое действие стоит ходы по таблице `TIME_COST`; `turn > maxTurns → unsolved:time`; финал пишет `ending`-``EventLog`` и `publicView.ending` (вердикт/причина/разбор). |
| `buildEnding` (`story-play.js`) | `agents/ending.js` / `publicView` | Поля финального разбора: killer/frame/victim/motive/method/site/source/layers/witness/omen/stats — можно отдавать в `view.ending`. |
| UI `story-play.js` | мост | `EGStoryPlay` заменить на адаптер к `/api/start|turn`; `story-ui.js` оставить как фронт (те же `snapshot()`-поля). `story-runtime.js` удалить после равнозначности тестов `test-play`/`playtest-story`. |

Проверка переноса: прогнать `playtest-story.cjs` (40 seed × 3 стиля: 120 solved) и `test-play.cjs` на ядре; расхождение — повод не принимать патч.

---

## 14. Этапы

| Этап | Содержание | Критерий приёмки | Статус |
|---|---|---|---|
| **S0. Сюжетное ядро (прототип)** | `story-core.js` (созвездие, улики-паспорта, каст-листы, врата, магия, `checkCase`, `varietyReport`) + `test-story.cjs` + этот документ | 10/10 тестов; 300 seed → 0 ошибок, ≥280 уникальных комбинаций | **сделано** |
| **S1. Локации-прототипы** | реестр пространств и `setLocation` в stage; площадь из legacy `square.js`; минимальные splat-сцены `stables_in`, `forest`, `hut_in`, `castle_in`; интеграция найденных `castle_ext`/`hut_ext` после их мержа в `main` | 8 пространств открываются, переключение <100 мс, 60 fps на desktop/phone, 0 ошибок консоли | **сделано (S1)**: все 6 ядровых локаций открываются в v2 (`tavern_in`, `square`, `stables_in`, `forest`, `hut_in`, `castle_in`, а также fp-экстерьеры `hut_ext`/`castle_ext` из веток `feat/heartwood-v19` — порт `herbalist.js`+`hut-paint.js` и `castle.js`+`keep-paint.js`, переключение экстерьер↔интерьер через `enterSpace`/`SPACE`); сборка 0.2–2.5 с (fp-висты 5.2–12.5 с из-за объёма геометрии), 12k–145k сплэтов desktop / 21k–38k phone, 60 fps, 0 ошибок. **Гочи fp-вист:** рендерить на 640×360 с outputWidth/Height; НЕ стабить featureless splat-шейдер в `trimInkStudioShaders` — его используют castle.js/herbalist.js (иначе пропадают стены замка, арка/стойка совы); 2D-оверлей таверны (`renderFxOverlay`: очаг/люстра/лампы/погода/виньетка/фильтр) рисовать только при `S.world === S.mainWorld` — на экстерьерах он давал огромное оранжевое пятно слева (проекция очага таверны) и мыл хижину; legacy-опции рендера без `semanticMipmaps:false` совместимы |
| **S2. Каст деревни** | Лорд, Леди, стража (adder/viper/cobra/mamba), шпионы — в живом симе по `location`; приход/уход через двери/ворота; простые idle-планы | в таверне/площади/замке одновременно ≥6 персонажей, 60 fps, терминал/диалог с ними в live-режиме | **сделано (S2)**: `spaces.js` и `square.js` скульптят свой каст (Mira/Bram — ink-меши, остальные — сплэт-куклы) через `attachCast`; `STAGE_LOCS[loc].cast` — кто может появляться в пространстве; `refreshSpaceActors(loc)` в stage выводит на сцену тех, кто по `view.characters` реально в этой локации; хотспоты-персонажи работают для пузырей; 57k–92k сплэтов desktop / 35k–40k phone, 60 fps, 0 ошибок |
| **S3. Ядро: врата, улики-объекты, показания** | `state.case/gates/testimony`, `clue.physical/state`, проверка врат в `MOVE`, `testimony` из `perceiveSpeech`, уничтожение улик огнём, `Screen`-связка с `story-core` | seed 12345 проходится ≥2 путями; сожжённая улика уводит на показания; 46/46 + новые тесты | **референс-семантика готова (S3/S4)**: `public/scene/story-runtime.js` — детерминированный рефери дела (врата/требования, поиск улик по локациям и пространствам, обыск за вратами, улика-знак `omen`, допрос/предъявление улик, точки перелома, признание, порог обвинения 4 улики / 2+признание, ложные обвинения, heat, финалы). В `engine/*` не перенесено — чужие файлы; контракт для владельца ядра в §13 |
| **S4. Магия** | `omen`-улика в `SEARCH` (Элира/дух), `old_pact` → `forest_bond`, духи-свидетели, змей-эпик | магические кейсы имеют отдельный канал правды | **семантика в story-runtime**: `omen` находится только при активной магии и «знании» (доверие Элиры ≥ 0.25 / `forest_bond`), дух-свидетель ломается через `omen`, `forest_bond` открывает ночной лес | запланировано |
| **S5. Director v2 и сцены** | `OPEN_SCENE` v2 в пространствах, `SET_GATE`, катализаторы с реальными последствиями, `SceneDigest` в контексте | сцена-суд/пир/дуэль в таверне; Director не пишет реплик | **сделано (S5)**: `SET_VENUE`/`SET_GATE`/`OPEN_SCENE` v2 (роли, positions, rules, roleHints, durationTurns)/`DIRECT_BEAT`/`CLOSE_SCENE`, катализаторы `fire_starts` (уничтожает горючие улики → `CLUE_DESTROYED`, огонь в теле), `blackout`, `chandelier_falls`, `brawl_starts`, `music_starts`, `roof_collapse`; `SceneDigest` (ядро+тело) идёт в DirectorContext и TurnReport; `test/director.test.js` 9 тестов, весь набор 68/68 |
| **S6. Плейтесты** | матрица §12, отчёт по метрикам, правка промптов/каталога | 10 seed × тактики, отчёт с метриками уникальности и fps | **headless-плейтесты сделаны**: `tools/playtest-story.cjs` — 40 seed × 3 стиля игрока (законник / шептун / мародёр) = 120 прогонов: решаемость 40/40 seed, 120/120 solved, 50 различных маршрутов, использованы 9 методов врат (`report`, `lady_invite`, `summons`/`disguise`, `offering`, `invite`, `night`, `token`, `stealth`), у 40/40 seed маршруты врат различаются между стилями, у 39/40 — наборы найденных улик, у 7 — финал (признание+улики vs улики); 8/8 тестов. Живые LLM-плейтесты — после S3/S5 |

### 14.1. Играбельный Story Mode в клиенте (S3/S4-геймплей на референс-рефери, S5-заготовка)

Пока семантика S3/S4 не перенесена в чужое ядро (`engine/*`, `agents/*`, `server.js`), весь сюжетный цикл играется в v2-клиенте поверх `EGStoryRuntime` — во всех реальных сценах Ink-диорамы (таверна, площадь, конюшня, лес, экстерьер/интерьер хижины, экстерьер/интерьер замка), без LLM и без серверных сессий.

- **`public/scene/story-play.js`** (`EGStoryPlay`, браузер + Node) — чистый детерминированный контроллер партии: `start(seed, opts)` → сессия с действиями `travel/enterInterior/leaveInterior/tryGate/search/readOmen/talk/present/socialize/doFavor/pay/threaten/accuse/errand` и `snapshot()` для UI. Внутри — только `EGStoryCore` + `EGStoryRuntime`. Модель мира: 6 локаций → 8 пространств; у хижины и замка внешнее пространство (primary) и внутреннее (закрыто вратами); жители стоят по своим домам (в замке: лорд, стража ворот, капитан и шпион — у ворот `castle_ext`, леди и палач — в зале `castle_in`; Элира — у двери `hut_ext`). Поиск и омен привязаны к текущему пространству (`searchLocation(run, loc, {space})`, `readOmen(run, {loc, space})`): снаружи нельзя найти интерьерные улики. `aftermath()` превращает переходы состояния (свидетель заговорил, источник раскрыт, рамка снята, признание, омен, финал) в записи хроники. `buildEnding()` собирает финальный разбор дела (убийца, мотив, способ, жертва, место, подставная улика, свидетели, омен, скрытые слои, статистика). Все эранды UI достижимы действиями: травы/рябина/плащ/смена/доклад капитану/ожидание рассвета-заката; доверие — «провести время»,favours — по роли жителя (Элира `return_charm`, лорд `service`, страж ворот `report`, мятежник `pledge`).
- **`public/scene/story-ui.js` + `story-mode.css`** (`EGStoryUI`) — интерфейс: верхняя панель (seed/ход/монеты/жар/время), локационный баннер, «Хроника» (лента событий), нижний лоток (перемещение, действия: поиск/омен/вход-выход/ожидание/эранды; панель врат с методами и подсказками требований; люди), карточка жителя (портрет, доверие, угроза, оплата, показанные улики, реплика, беседа, допрос/время/одолжение/оплата 4-5-8/угроза/обвинение, предъявление улик), Casebook (дело, эранды, 9 улик-паспортов с деталями найденных, показания/омен, локации), финальный экран с разбором и кнопками «следующее дело / повторить / в меню». На телефоне — компактная шапка, лента-оверлей, горизонтальные ряды кнопок. Переходы по локациям синхронизируют сцену через `EGTavernStage.showLocation(loc, castIds, space)`; на экране загрузки — «Unfolding …».
- **`public/app.js`** — кнопка «STORY MODE · GENERATED CASE» на стартовом экране (ленивая загрузка `story-core → story-runtime → story-play → story-ui`), автозапуск `/?story=1` или `/?story=<seed>` (seed из поля формы). Обычный режим с ядром/LLM не изменён.
- **`story-runtime.js`** — добавления без изменения прежней семантики: экспорт `gateMethodAvailable/finish/baseFound`, опциональный фильтр `opts.space` в `searchLocation` и `opts.loc/space` в `readOmen`, исправлен баг `acquire('forest_herb'|'rowan_twig')` (проверка `isAccessible(run,'forest',run.time)` вместо константы `'day'` — сбор трав ночью теперь действительно переводит время в день).
- **Темы допроса (глубина диалога)**: `ask(run, npc, topic)` — 6 тем: `night` (алиби, дефолт — прежний ответ), `victim` (мнение о жертве; держатель источника проговаривается о средстве, владелец слоя — о скрытой нити), `village` (убийца шепчет про подставного; владелец слоя выдаёт слух слоя), `means` (о источнике/средстве), `witness` (свидетель до поломки отрицает, после — цитирует увиденное), `self` (публичное лицо/цель/хочет). В NPC-карточке — кнопки тем, в хронике и беседе реплики помечаются темой.
- **Сохранение/продолжение**: после каждого действия партия (весь `G`: run + feed + talks + локация/пространство) пишется в `localStorage` (`eg2_story_save_v1`, `EGStoryPlay.serialize/restore`); на стартовом экране появляется «CONTINUE STORY · #seed · turn N», продолжающий ровно с того же места (включая сцену и камеру).
- **`tools/test-play.cjs`** (13/13): детерминизм, расселение и видимость, пространственно-ограниченный поиск, все методы врат (offering/report/service/summons/disguise), люди и давление, ломаемость всех 6 типов свидетелей (trust/evidence/favor/threat/payment/lore), омен, финалы (порог/2 ложных обвинения/время/exposed), 20 seed автопрохождением только через публичные действия UI (20/20 solved, среднее 31.9 хода, максимум 39 из 50), полнота snapshot, 6 тем допроса, save/restore (идентичное продолжение), пресеты сложности и биты давления.
- **Проверка в браузере** (`story_probe.mjs`, headless Chrome `--mute-audio`): desktop 1280×800 — полный проход seed 12345 кликами по DOM (поиск, NPC-карточка, допрос, casebook, переходы таверна→конюшня→замок (`castle_ext`, 127 644 сплэта)→хижина (`hut_ext`)→лес (ночью закрыт, тост; ожидание рассвета → `forest`), врата `hut_in:offering`, `castle_in:service`, свидетельница Элира сломана, обвинение → `solved:evidence`, экран финала «Justice in Elderglen», 16 ходов, 9 улик, 60 fps, 0 ошибок); кнопка «Next case» запускает seed 12346. Phone 390×844 DPR3 — `scrollW=390`, шапка 68 px, лоток 172 px, лента-оверлей, 60 fps, 0 ошибок, без горизонтального скролла.
- **Сложность и давление**: выбор сложности на стартовом экране (`#f-diff`) подключён к Story Mode: `forgiving` — поиск d100≤80, врата ×1.15, 60 ходов, 8 монет; `standard` — 65 / ×1.0 / 50 / 6 (базовые числа не изменились); `hardboiled` — 50 / ×0.8 / 40 / 5. Сложность хранится в партии/сохранении и наследуется новыми делами. Director-lite «биты давления» (только текст, правила не меняет): на 10/20/30/40-м ходу — вехи рассвета/слухов, при жаре ≥4 — предупреждение стражи.
- **Диалоговое окно (ВН-стиль)**: новые реплики жителей (сломанный свидетель, признание, реплики при обыске/омене) всплывают карточкой с портретом, именем, меткой темы/«Witness speaks»/«Confession» и кнопкой Continue (клик/Enter/пробел/Esc); реплики NPC, чья карточка уже открыта, идут прямо в неё, не перекрываясь окном. `seq`-счётчик в ленте (`G.feedSeq`) отделяет свежие реплики.
- **Проверка диалогов** (`story_dialog_probe.mjs`): seed 104 — обыск конюшни находит c1+c7, свидетель Брэм ломается по улике во время поиска → карточка «Bram · Witness speaks — Fine. I saw a shadow slip out of the cellar hatch…», Continue закрывает, 0 ошибок.
- **Проверка resume** (`story_resume_probe.mjs`): ?story=777 → конюшня, поиск, 2 темы допроса Игана → reload → кнопка «CONTINUE STORY · #777 · turn 1» → восстановлены seed/локация/пространство/ход/лента/беседа/темы, сцена `stables_in`, 60 fps, 0 ошибок.
- **Регрессии**: `test-story` 10/10, `test-play` 12/12, `playtest-story` 8/8, `test-mind` 17/17, `test-living` 8/8, `mobile_interact` 23/23, `living_ui` / `living_mobile` / `probe_deskperf` — 0 ошибок, 60 fps.
- **S3/S4 в ядре (сделано)**: `engine/story.js` + правки `world.js/commit.js/registry.js/turn.js/agents/{character,intent,start}.js` — `createSkeleton` строит дело из `story-core`, `state.case/state.story` синхронизируются с ядром, добавлены типизированные инструменты `GATE`, `STORY_ERRAND`, `STORY_SOCIAL`, `READ_OMEN`; `SEARCH` ограничен пространством, `GIVE_CLUE` = предъявление улики, `ACCUSE` — пороги/ложные обвинения/жар/финал, `CONFESS`/свидетели/раскрытие источника/омены дают события (`GATE_OPEN`, `WITNESS_SPEAKS`, `CONFESSION`, `OMEN_READ`, `STORY_VERDICT`), `publicView.story` отдаёт публичное состояние, `afterTurn` ставит `pendingEnding` (solved/false_accusations/time). `test/story.test.js` 8 тестов, весь набор ядра — 59/59. Windows-прокси для реальных LLM-вызовов: авто-перезапуск сервера с `NODE_USE_ENV_PROXY` + прокси из реестра (`autoProxyBoot`).
- **M1 (сделано)**: `public/scene/mind.js` + `mind.css` + `agents/mind.js` + `POST /api/mind` — внешний контур «разума»: `mockDecide` (детерминированный планировщик), `sanitizeProgram`, браузерный цикл `EGMind` (mock/LLM, пропуск актёров с активным планом, память, инспектор-консоль в Lab), серверный агент DeepSeek (`deepseek-v4.1-flash`). `test/mind.test.js` 5 тестов. Реальные LLM-проверки: `tools/llm-smoke.cjs` (`/api/mind` 200 за ~2.6 с; `/api/start` с Start Agent; два `/api/turn` с 6 персонажами и Director — во 2-м ходе игрок собирает траву и открывает врата хижины, LLM-Элира реагирует на открытие врат) и `m1_probe.mjs` в Chrome (2 реальных вызова DeepSeek из Lab, 0 ошибок, 60 fps).

### 14.2. S5 / Director V2, M2–M5 и плей-тесты (закрытие программирования)

- **Director V2 (M5/S5)**: в `engine/` — `SET_VENUE` (tavern | fight_club; fight_club требует владения таверной), `SET_GATE` (hut_in/castle_in/forest, open/close + method/reason), `OPEN_SCENE` v2 (`params`: positions/rules/roleHints/venue/durationTurns; роли участникам; `state.scene.activeScene`; cue `SCENE_FRAME` с ролями), `DIRECT_BEAT` (акценты сцены без кукловодства), `CLOSE_SCENE`; `TRIGGER_EVENT` расширен (`blackout`, `chandelier_falls`, `brawl_starts`, `music_starts`, `roof_collapse`); `fire_starts` реально уничтожает горючие ненайденные улики в локации (`clue.state='destroyed'`, событие `CLUE_DESTROYED`) и помечает `state.scene.fire`. `engine/digest.js` собирает `SceneDigest` из ядра + тела (`actors` с zone/body/intent/fear, `fire`, `activeScene`, `liveBeats`, `liveEvents`, `notable`, `story`), ≤ ~2 КБ; `agents/director.js` получает `sceneDigest`, `liveEvents`, `availableSceneTools`, `story` (дело, врата, улики, свидетели, слои, вердикт), `scene`; `SYSTEM_DIRECTOR` описывает новые инструменты. `test/director.test.js` — 9 тестов.
- **M3/M4 Live Mind + Live Commit**: `POST /api/mind/think` (LiveObservationPacket → LiveTurn/motorPlan, `requestSeq`-кэш, транскрипт в `state.mindState`, `meta.model/latencyMs`, ошибки `{code,message}`), `POST /api/live/commit` (белый список инструментов, мьютекс хода/`409 live_paused`, идемпотентность `beatId`, события помечаются `live:true`, `state.live.liveLog`), `POST /api/live/checkpoint` (+ в `/api/resume`), `GET /api/mind/state` (venue/scene/digest/mind/live/budgets). Live-события между ходами попадают в следующий `TurnReport` (`liveEvents`, `events`, `report.events`) и в контекст Director; затем помечаются `consumedByTurn`. `/api/turn` принимает `digest` из тела.
- **M2 Living Adapter**: `public/scene/living-adapter.js` — `syncView(view)` (присутствие актёров/страх в теле), `applyCue(cue)` (FIRE → реальный огонь тела, BLACKOUT/CHANDELIER_FALL/BRAWL/MUSIC/NPC_ARRIVE/SAY/ATTACK/GATE → стимулы/перцепты/оверлеи, `SCENE_FRAME` → роли-стимулы и сценический скрипт `go_to/act/wait` участникам, `DIRECT_BEAT` → toast→cheer и т.п., `VENUE` → смена venue), `collectDigest()` (уходит с `/api/turn`), `saveCheckpoint`/`restoreCheckpoint`, `liveCommit`. Подключён в `tavern-stage.js` (`applyCue`/`syncGame`), `app.js` (digest, live SAY пузыри, checkpoint, resume).
- **M1 доведение до спеки**: планировщик в `mind.js` — приоритеты P0 (обращение) … P5 (periodic think), wakeups по перцептам (огонь/опасность → P1, речь/адрес → P0/P3, конец плана → P2, подход игрока → P4), debounce, coalescing/dirty, один in-flight на актора, бюджеты (2 одновременных, 20 вызовов/мин, интервал 2.2 с), stale-guard по `requestSeq`, пауза/возобновление, Wake all/Reset, индикаторы `idle/thinking/queued/paused`. `public/scene/mock-mind.js` + `tools/fixtures/mind/*.json` — фикстуры Mock Mind (`greeting_bram`, `order_mira`, `fire_escape`, `question_igan`), детерминированные побайтово.
- **Финал**: Ending Agent уважает вердикт story-рефери (`unsolved` не может стать `solved`), в фактах есть `story` и `caseTruth` (слои, свидетель, омен).
- **Инфраструктура тестов и плей-тестов**: `tools/playtest-all.cjs` (все headless-наборы → `docs/playtest-headless-report.json`), `tools/playtest-llm.cjs` (реальные LLM-прогоны через HTTP API со скриптовым игроком, отчёт `docs/playtest-llm-report.json`), `tools/playtest-report.cjs` (сводный `docs/PLAYTEST_V2.md`), постоянные браузерные харнессы в `tools/browser/` (`story_probe`, `story_resume_probe`, `story_dialog_probe`, `m1_probe`, `mind_probe`, `living_ui`, `mobile_interact`, `probe_deskperf`, `living_mobile`, `llm-ui-playtest`), npm-скрипты в `package.json`.

---

## 15. Риски и открытые вопросы

1. **Сходимость LLM** (все помогают, всё рассказывают): лечится промптами-паспортами (секрет/алиби/причина молчать), правилами отказа, штрафами за болтливость и плейтест-аудитом. Без этого уникальность структурная останется, а «на ощупь» прогоны будут похожи.
2. **Чужие файлы ядра**: S3–S5 требуют правок `engine/*`, `agents/*`, `server.js` (сейчас read-only/untracked). До этого story-core живёт как прототип, а S1–S2 делаются в наших `public/scene/*`.
3. **Чужие ветки локаций**: `castle.js`/`herbalist.js` лежат в worktree `end-of-eg-castle` (ветки `feat/castle-exterior`, `feat/heartwood-v19`); в `main` их нет. Варианты: дождаться мержа или сделать в v2 собственные минимальные прототипы `castle_ext`/`hut_ext` как fallback.
4. **Контент-объём**: 8 пространств × каст × реплики — большой объём; приоритет — таверна/площадь/хижина/замок, лес и конюшня — минимальными сценами.
5. **Тон/безопасность**: dark-fantasy (убийства, яд, шантаж, огонь) — рамки в промптах; без натурализма сверх нужды.
6. **Локализация**: тексты story-core — английские (как и ядро V1); при игре на русском LLM переводит реплики/описания, а `fragment/detail` улик можно локализовать отдельным словарём.
7. **Судьба V1-скелета**: story-core совместим по seed (убийца/подстава/жертва/раскладка), поэтому внедрение — надстройка, а не переписывание; старые сессии без `state.case` работают по-старому.

---

*S0 завершён: спецификация + генератор + тесты. Следующий шаг — S1 (локации-прототипы и `setLocation`) и S2 (каст деревни), затем S3 (ядро).*
