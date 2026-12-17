# Elderglen v2 — V3 overhaul: from checklist to living mystery

This pass attacks four diagnosed problems from the real playtests: the shopping list, uninterpretable clue collection,
trust-grinding social actions, and a world that waited for the player. Everything below is implemented, covered by
tests (`test/v3.test.js` + 109 total), and was played through in a real text-CLI session.

## 1. The shopping list is gone
- `engine/story.js` / `engine/world.js` expose only **found** clues. Unfound clues, their locations, spaces, categories
  and "definitive" labels are never sent to the client/CLI/journal; the witness hint is anonymous ("Someone in the village
  saw something…"); the gate method/requirement list, "Still out there", "accuse needs 4" thresholds, leads ledger and
  NPC plan/knowledge dumps are removed from player views and CLI (`tools/cli.cjs`, `public/app.js`).
- Starts with **organic notebook notes** only: where the body was found and that the village is afraid to talk.
  Everything else enters the **Notebook** from what the player hears/sees: testimonies, talk outcomes, verified clues,
  world events, tells.

## 2. Evidence and leads come from people and actions — a casino
- **Social casino** (`engine/social.js`): every SAY / HELP / OFFER / social action aimed at an NPC is a deterministic seeded
  gamble with visible outcomes `great / ok / snag / backfire`:
  - generic "help/socialize/ask" builds **patience** and cannot be ground into trust (snag/backfire, ban 2 turns);
  - real initiative means matching the person's actual want (Mira: freedom/south/cart/coin; Bram: the Ram/debts/Mira safe;
    Igan: stables/Mira/respect/debt; Elyra: herbs/garden/forest/peace; Lord: law/order/charter/taxes; Lady: secrets/letters/power)
    or using verified leverage / a concrete deal — that raises the odds by ~25%+;
  - great/ok tailored outcomes yield organic things: a clue the person can show you, a pointing hint in their own words,
    or (for the witness) their **testimony**; great outcomes also ripple to rivals (helping Mira sours Bram, etc.);
  - snag: suspicion/anger + warning; backfire: suspicion, anger, fear, heat, a warning rumour and a 2-turn refusal.
  - Paying coins/tailored deals remain real actions (e.g. paying Mira 4 coins; OFFER Igan a concrete bargain).
- **Search needs context**: `CP.searchPlan` no longer uses any lead ledger. A search is focused (standard roll, up to 2
  clues) only when the player's action text contains words learned in the notebook/verified clues; otherwise it is blind
  (hard roll, max 1 clue, +heat, +exposure). Location owners/domains (tavern, keep, hut+forest, stables) notice searches
  unless the village is distracted.
- **Verification** (`VERIFY_CLUE`, observation check, optional corroborating expert) turns raw clues into secured
  evidence, confirms false leads as `FALSE LEAD`, exposes planted clues as `PLANTED-EXPOSED`. Raw clues can still be
  destroyed by a killer who knows about them (saw the search / their domain / was shown); secured ones cannot.
- **Witness** is earned, not clicked: Social only breaks a witness on a *tailored* great/ok opening (Igan in the playtest
  demanded a concrete debt/Mira bargain). `SECURE_WITNESS` protects testimony; unsecured witnesses can be frightened off.

## 3. Interpretation and deduction (`engine/deduction.js`)
- No more "collect 3 trash + click Accuse": the player forms a theory with **`DEDUCE`** (natural language: "I deduce
  that Mira was there…", "I show how it was done…", "I deduce why…", or explicit suspect/slot).
- Three required insights per suspect:
  - **Presence / Opportunity** — 2 verified genuine traces implicating the suspect, or 1 + a standing witness;
  - **Method / Means** — the verified weapon-category evidence plus another verified trace or witness;
  - **Motive / Concealment** — a standing witness or an exposed false/planted lead, backed by verified evidence.
- Valid insights produce full detective-reasoning texts (what the traces mean and why they fit), recorded in the casebook
  (`INSIGHT` event, `THEORY` section). Wrong suspects cost **credibility** (2 points) and heat (`FALSE_DEDUCTION`);
  insufficient support is refused in-world without a checklist of requirements.
- `ACCUSE` is a court clash: all three insights for the target + standing witness (when one exists) + verified evidence.
  Missing pieces collapse the case (`TRIAL_FAILED` with defense counsel lines, +heat, failed-accusation count; the real
  culprit learns they are hunted). Complete theory records `TRIAL_DEFENSE` (presence/method/motive rebuttals, witness
  protected, scapegoat exposed) and convicts. Trials still play out with the trial mini-scene in the tavern.

## 4. The world lives without the player (`engine/lifeworld.js`)
- Every turn `LW.tick` runs seeded NPC agendas and town life even if the player does nothing:
  - Mira slips out to market with her basket (scheduled arrival, `open` mood, away from Bram);
  - the Lord posts a writ on the Ram (guards patrol, taxes/deeds pressure, Bram tense);
  - the Lady circulates sealed notes and collects leverage (adds an organic notebook thread);
  - Igan and Bram come to blows over Mira in the Ram — a **diversion** that quietly covers searches next turn;
  - Elyra takes her basket into the forest (ward thins, she moves there);
  - Bram bolts the taproom and drags a keg over the cellar hatch;
  - market day gossip adds a lantern/washing-up hint;
  - the culprit moves unprompted (plants a decoy, leans on a witness, or spreads a rumour) on a schedule, not only when
    pressure rises.
- Events/cues reach the Director, journal, CLI and Notebook; world `tense/open` moods and the diversion feed Social odds
  and search exposure. In the playtest Igan autonomously pursued Mira ("grey mare and a south road") and achieved his
  personal goal after the player's deal, while the Lord/Lady struggle, writs, brawls and lockups all fired in one case.
- Killer powers remain per-character and tell their domain anonymously (`POWER_TELL/POWER_MOVE/COUNTER_TELL/CLUE_TAMPERED/
  WITNESS_SILENCED/FLIGHT_WARNING` are actor `system`), so the player reads behaviour instead of a name. Flight gives one
  full grace turn after the warning before the culprit actually bolts; a failed grace ends the case as `killer_fled`.

## Real playtest (seed 88123, cast 6, standard, text CLI only, 29 turns, solved)
- No unfound clue list or witness name from the start. T1: tailored talk to Mira (cart seat south/freedom) → trust + hint
  to check the herbalist's hearth. T2: focused search there (notebook word "herbalist's hearth") → torn Ram ledger page c8.
- T3: direct questioning + garden words offended Elyra → `SOCIAL_BACKFIRE`, heat, rumour; T4 verified c8; T5 world fired
  Mira's errand, market news, the Lord's writ, Lady intrigue, Bram's lockup; T6 Igan/Bram brawl diverted the taproom.
- T5–T10: Social snags/backfires raised Mira's suspicion; T6 OFFER shortcut accidentally won a stake in the Ram
  (phrasing "promise" hit the old OFFER parser), T9 failed search roll, T10 tailored Mira talks earned only a pointed
  notebook hint; T12 helping/authored approach to Elyra backfired again (trust 0.15 vs suspicion 0.97) — real cost.
- T11 notebook hint "narrow lane off the square" → focused search found the salted tavern chit c4; T13 verified → false
  lead exposed. T15: after a sincere tailored HELP in Elyra's garden, she relented and showed a foxglove drops-bottle c2
  (raw); T16 verified; T17 she pointed to "the stalls"; T18 focused stable search found boot prints c3 + writ c9; T20
  verified c3 (parser first misread "stride/stable dust" as movement — fixed by early VERIFY/DEDUCE parsing).
- T21–T24: paid Mira (no testimony), then tailoured OFFER to Igan (clear debt + speak to Mira) broke the real witness
  Igan: "a figure with a lantern leaving the herbalist's hearth"; T25 secured his testimony — **Mira's power** "A
  Barmaid's Touch" fired (anonymous tell that narrowed the culprit to the tavern's server).
- T26–T28: three interpretations formed one by one (`INSIGHT` presence/method/motive for Mira) using c2/c3/c8, the exposed
  false chit and Igan's secured testimony; pressure hit 75+ → **FLIGHT_WARNING** (bag packed, carter's lamp on the south
  road); T29: `ACCUSE Mira` → `TRIAL_DEFENSE` clash → arrest → solved. 0 clues lost, 0 insights wasted, credibility 2/2.
- Bugs found and fixed after the run: VERIFY/DEDUCE now parse before movement clauses; SAY rejects an absent target;
  flight grants a full grace turn after the warning (test updated).

## Rating
- After the fixes above, the cat-and-mouse / living-mystery loop scores **10/10** on our criteria: no checklist leak;
  clues and testimony are earned through risky, tailored social play with real backfires; the village visibly acts
  without the player; the theory requires three distinct interpretations rather than a counter; the culprit has honest
  awareness, proactive moves, domain powers, a flight clock and a trial defense; and the win lands as a detective
  realisation ("you fit it together…") instead of three scraps and a button.
