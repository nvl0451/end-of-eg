// ToolRegistry: one typed catalog shared by Character / Director / Start / Chapter / Ending agents.
'use strict';
const WHO = { character: 'character', director: 'director', start: 'start', chapter: 'chapter', ending: 'ending' };
const TOOLS = {};
function def(name, who, required, logical, visual, extra = {}) {
  TOOLS[name] = { name, who, required, logical, visual, maxArgsBytes: extra.maxArgsBytes || 4000, ...extra };
}
// ---------- Character tools ----------
def('MOVE', ['character'], ['to'], 'Изменить локацию персонажа (с проверкой выхода/скрытности; запрещено в активной дуэли).', 'Анимация перехода/шага, смена сцены, пыль/следы.', { maxPerTurn: 1 });
def('LOOK', ['character'], ['target'], 'Уточнить наблюдаемый объект/сцену; может выдать детали в observation.', 'Подсветка/фокус объекта, маркер внимания.');
def('SEARCH', ['character'], ['target'], 'Проверка Observation по предброску; найти скрытые улики/предметы в локации или контейнере.', 'Анимация обыска, пыль, звук, карточка находки.');
def('SAY', ['character'], ['text'], 'Создать речевое событие (свидетели обновляют убеждения/слухи); реплика показывается дословно.', 'Реплика в UI, пузырь/субтитр, фокус камеры, иконка шёпота/крика.', { maxText: 420 });
def('INTERACT', ['character'], ['target', 'verb'], 'Открыть/закрыть/запереть/зажечь/потушить/прочитать объект; меняет props/light.', 'Анимация двери/замка/света, звук.');
def('USE_ITEM', ['character'], ['itemId'], 'Применить предмет из инвентаря одним из 10 типизированных способов: args {itemId, use?: "u1".."u10", target?}. Ядро проверяет цель, бросок навыка (если нужен), эффекты и расход предмета.', 'Анимация использования, частицы/свет/звук/удар по описанию способа.', { maxText: 420 });
def('TAKE_ITEM', ['character'], ['itemId'], 'Взять лежащий в текущей локации предмет (или улику) в инвентарь/знания; чужие вещи требуют STEAL.', 'Предмет исчезает со сцены, иконка в инвентаре/журнале.');
def('GIVE_CLUE', ['character'], ['to', 'clueId'], 'Передать улику/доказательство; обновляет знания цели, trust, события.', 'Анимация передачи, карточка улики у получателя.');
def('SHARE_RUMOR', ['character'], ['text'], 'Создать слух с источником/достоверностью; распространяется по графу свидетелей.', 'Иконка «шепот», волны/дымок.');
def('LIE', ['character'], ['text'], 'Создать ложное убеждение/слух с источником; опровержимо уликами/свидетелями.', 'Та же визуальная подача, иной тон/иконка.');
def('DROP_PROP', ['character', 'director'], ['prop'], 'Изменить состояние prop/света/пожара (drop/break/ignite/douse).', 'Падение/разбитие/искры/пламя/дым, звук, тряска камеры.', { maxPerTurn: 1 });
def('FOLLOW', ['character'], ['target'], 'Установить приказ/режим следования (shadow/escort/hunt).', 'Маркер пути/следы, анимация движения.');
def('HIDE', ['character'], ['spot'], 'Включить hidden, проверка Stealth; влияние на видимость/обнаружение.', 'Персонаж уходит в тень/за объект, alpha/частицы, иконка «скрыт».');
def('REPORT', ['character'], ['to', 'subject'], 'Передать донесение; обновляет убеждения/приказы/розыск; возможен ордер.', 'Иконка донесения, маркер заказа/тревоги.');
def('DETAIN', ['character'], ['target'], 'Попытка задержания/ареста (скилл/полномочия/свидетели); статус arrested, дело.', 'Захват, наручники, анимация, звук, статус в UI.');
def('ATTACK', ['character'], ['target'], 'Открыть/продолжить бой или дуэль; урон по правилам/броскам; возможна смерть.', 'Выпад, удар, вспышка, красный виньеточный эффект, тряска.', { maxPerTurn: 2 });
def('DEFEND', ['character'], ['stance'], 'Защитный модификатор в бою/дуэли (guard/dodge/parry).', 'Стойка, щит/уклонение, звук блока.');
def('CHALLENGE_DUEL', ['character'], ['target'], 'Предложить дуэль (stakes/weapon); создаёт deathmatch при согласии/правилах.', 'Скрещённые клинки, круг зрителей, фокус камеры.');
def('FLEE', ['character'], [], 'Попытка побега/выхода из боя/сцены (скилл); возможна атака вслед.', 'Бег, пыль/дым, смена локации.');
def('STEAL', ['character'], ['target', 'itemId'], 'Проверка Stealth против Observation цели; перенос предмета; преступление при свидетелях.', 'Скрытное движение, иконка кражи, сигнал стражи при провале.');
def('OFFER', ['character'], ['target', 'terms'], 'Социальная проверка/сделка; trust/desire/флаги, контракт/долг.', 'Рукопожатие/монеты, иконка сделки.');
def('SEDUCE', ['character'], ['target'], 'Социальная проверка против воли/интереса; desire/trust, романтические флаги.', 'Тёплый свет/иконка сердца, сближение камеры.');
def('HELP', ['character'], ['target'], 'Помощь/поддержка: бонус к проверке цели или рост trust/loyalty.', 'Иконка помощи, совместное действие.');
def('THREATEN', ['character'], ['target'], 'Запугивание: проверка Charm/Combat против воли; страх/ярость/страйки при провокации.', 'Резкий свет/тень, камера, иконка угрозы.');
def('ACCUSE', ['character'], ['target', 'evidence'], 'Формальное обвинение: проверка улик/свидетелей; арест/суд/раскрытие.', 'Указание, гул толпы, вспышка/фокус на обвиняемом.');
def('CONFESS', ['character'], [], 'Признание: создаёт truth-событие, меняет флаги/статусы/мнение.', 'Драматический свет/тишина, запись в журнал.');
def('WORK', ['character'], [], 'Заняться своим делом/рутиной в текущей локации (ремесло, торговля, служба, уход, наблюдение); продвигает личную цель по её профилю (сильнее — если это дело из рутины).', 'Анимация занятия/ремесла, звук работы, иконка дела над персонажем.', { maxPerTurn: 1 });
def('ADAPT_PLAN', ['character'], ['intent'], 'Переписать активный шаг личного плана под изменившийся мир/игрока: intent (новое намерение), advanceOn? (какое действие ядро зачтёт), target?, location?, reason?. Прогресс шага начинается заново; засчитывает и награждает только ядро.', 'Обновлённая запись плана в досье; маркер «план изменён».', { maxPerTurn: 1, maxText: 420 });
def('WAIT', ['character'], [], 'Пропуск действия/отдых/наблюдение; обновляет кулдауны/восстановление.', 'Лёгкое течение времени, смена света/атмосферы.');
def('GATE', ['character'], [], 'Игрок пытается открыть закрытое пространство (хижина/зал замка/ночной лес): args { method?, space? }. Метод проверяет требования дела (трава, доверие, одолжение, доклад, плащ, время/слой) и бросок, если нужен; без method пробует доступные способы по порядку, подготавливая предмет/услугу/доклад/доверие.', 'Анимация двери/ворот, звон ward, тёплый свет открытого прохода или холодный отказ.');
def('STORY_ERRAND', ['character'], ['kind'], 'Поручение по делу: kind = forest_herb | rowan_twig | spy_cloak | coin | report | wait. Добывает траву/рябину/плащ, берёт смену (+4 монеты), докладывает капитану (нужна улика) или ждёт рассвет/закат.', 'Дорожная сценка/кошелёк/значок поручения, смена света при ожидании.');
def('STORY_SOCIAL', ['character'], ['target', 'act'], 'Социальное действие по делу: act = socialize | favor | pay | threaten | present | ask. args { coins?, what?, clueId?, topic? }. Доверие/одолжение/оплата/угроза/предъявление улики/вопрос по делу.', 'Иконка действия над персонажем, реплика/жест, карточка улики.');
def('READ_OMEN', ['character'], [], 'Прочитать знамение в текущей локации (если есть магия, место доступно и есть знание: доверие Элиры ≥ 0.25 или лесной обет).', 'Дрожь воздуха/свеча клонится, холодное свечение, карточка знамения.');
def('IMPROVISE', ['character'], ['intent'], 'Импровизация игрока: создать/поставить/смастерить/исполнить то, чего нет среди типовых тулов (ловушка, приманка, оберег, ритуал, трюк, отвлечение, баррикада). args { intent, target?, location? }. Ядро зовёт LLM-импровизатора, который собирает объект/эффект из общих примитивов (урон, обездвиживание, перемещение, влияние, жар, триггер на вход/сейчас); объект реально существует в мире и реагирует на вход персонажей.', 'Сцена/объект появляется в мире, срабатывает на вход или сразу; карточка импровизации в журнале.', { maxPerTurn: 1, maxText: 420, playerOnly: true });
// ---------- Director tools ----------
def('ADVANCE_CLOCK', ['director'], ['clock'], 'Двигает clock; при порогах запускает события/давление.', 'Индикатор давления/угрозы в UI, усиление атмосферы.', { maxPerTurn: 1 });
def('SET_PRESSURE', ['director'], ['thread'], 'Меняет напряжение сюжетной линии/угрозы.', 'Маркер треда/угрозы в UI.');
def('SET_ORDER', ['director'], ['npc', 'order'], 'Создаёт/меняет приказ персонажу; не телепортирует; агент/ядро реализуют поиск/движение.', 'Значок приказа/тревоги над персонажем, маркер маршрута.');
def('DISPATCH_PATROL', ['director'], ['guards', 'location'], 'Назначает группу стражников на патруль/обыск локации; обновляет orders/searchState.', 'Стражники получают маршрут/тревогу, маркеры на сцене.');
def('TRIGGER_EVENT', ['director'], ['eventId', 'location'], 'Инстанцирует событие из белого списка шаблонов; ядро валидирует последствия.', 'Событийный эффект: персонаж/предмет/свет/звук/дым/тряска.');
def('SPREAD_RUMOR', ['director'], ['text'], 'Распространяет слух по сети локаций/персонажей; обновляет убеждения.', 'Иконки «шепот»/волны над локациями, слухи в UI.');
def('ESCALATE_SECURITY', ['director'], ['location', 'level'], 'Усиливает охрану/розыск в локации; модификатор к поиску/аресту.', 'Больше стражников/факелов, красная подсветка, значки тревоги.');
def('SET_VENUE', ['director'], ['venue'], 'Меняет профиль заведения (tavern | fight_club); fight_club требует основания (владение таверной/сюжет). args { venue, reason? }.', 'Смена декораций/мебели и ролей, рамка сцены, уведомление.');
def('SET_GATE', ['director'], ['space'], 'Открывает/закрывает врата дела (hut_in | castle_in | forest) по основанию. args { space, open?:boolean, method?, reason? }.', 'Звук врат/ward, тёплый свет прохода или холодный отказ.');
def('DIRECT_BEAT', ['director'], ['sceneId', 'beat'], 'Короткий режиссёрский акцент в активной сцене (toast/blackout/guards_enter/...): перцепт/стимул, не кукловодство. args { sceneId, beat, participants?, params? }.', 'Акцент сцены: жест/свет/звук, заметка в рамке.');
def('OPEN_SCENE', ['director'], ['sceneId', 'location'], 'Создаёт формальную сцену с правилами/ограничениями (trial/feast/duel/interrogation). args { sceneId, location, participants?, params? { positions, rules, roleHints, venue, durationTurns } }.', 'Сценическая рамка (виньетка, фокус, музыка, UI сцены).');
def('CLOSE_SCENE', ['director'], ['sceneId'], 'Закрывает сцену, применяет итоги/флаги.', 'Снятие рамки, переходный эффект.');
def('SCHEDULE_ARRIVAL', ['director'], ['npc', 'location', 'inTurns'], 'Планирует появление NPC в локации через N ходов; ядро двигает по расписанию.', 'Маркер/уведомление прибытия, шаги/дверь при появлении.');
def('SET_WEATHER', ['director'], ['type'], 'Меняет погоду; логические модификаторы (шум дождя/грома, видимость, скользкость).', 'Частицы, небо, звук, цветокоррекция.');
def('SET_ATMOSPHERE', ['director'], ['fog'], 'Меняет туман/дым/пыль/цветовой тон; модификаторы видимости/настроения.', 'Туман/дым/пыль/цветовой грейд/виньетка.');
def('SET_LIGHT', ['director'], ['level'], 'Меняет уровень света (влияет на скрытность/наблюдательность).', 'Плавное изменение освещения, тени, блики.');
def('SPAWN_SMOKE', ['director'], ['density'], 'Добавляет дым (штраф к видимости/наблюдательности, маскировка).', 'Частицы дыма, диффузия, затемнение сцены.');
def('SHAKE_CAMERA', ['director'], ['intensity'], 'Только визуальный/иммерсивный эффект (не меняет правила).', 'Тряска экрана/камеры.');
def('FOCUS_CAMERA', ['director'], ['target'], 'Только визуальный эффект.', 'Плавный наезд/перевод камеры.');
def('PLAY_SOUND_CUE', ['director'], ['cue'], 'Только аудио (если не задано шаблоном события).', 'Звуковой эффект/эмбиент.');
def('EPIC_ACT', ['character'], ['approach'], 'Boss confrontation action for an active epic (serpent under the keep, mere spirit, drowned church): args { approach: fight|bind|parley|ring|plunder|flee, epicId? }. Uses the skill of the chosen approach.', 'Epic boss duel bar, impact FX, resolve pips.', { playerOnly: true });
def('BLAST_ACT', ['character'], ['action'], 'Act II — The Blast: act during the explosion (fight | rally | bargain | ride | hide | help). args { action }. Fight the waking power, rally the village, bargain with it, ride out, shelter in place or pull people out.', 'A decisive beat in the blast: raised blade, barricade, a horse on the road, a hand pulling someone clear.', { maxPerTurn: 1 });
def('DEDUCE', ['character'], [], 'Piece the evidence together into a theory slot against a suspect: args { suspect, slot?: presence|method|motive, claim, evidenceIds? }. Needs verified support; wrong suspects cost credibility and heat. All three insights are required for a court-grade accusation.', 'Deduction card in the casebook; ink-stamp on the theory board.', { playerOnly: true, maxPerTurn: 1, maxArgsBytes: 600 });
def('VERIFY_CLUE', ['character'], [], 'Authenticate a raw clue into secured evidence (observation check; optional expert witness present): args { clueId?, with? }. Verified evidence cannot be tampered with; planted/false leads are exposed.', 'Clue badge flips from RAW to VERIFIED; seal stamp in the journal.', { playerOnly: true, maxPerTurn: 1, maxArgsBytes: 400 });
def('SECURE_WITNESS', ['character'], [], 'Put a witness who has spoken under protection / take a sworn statement (charm check; the keep is safest): args { target }. Secured testimony cannot be frightened away by the killer.', 'Witness card gains a shield; sworn-statement banner.', { playerOnly: true, maxPerTurn: 1, maxArgsBytes: 300 });
def('WATCH_SCENE', ['character'], [], 'Keep a quiet watch over a place for two turns (default: here): args { location? }. Tampering with evidence there is foiled and revealed.', 'Watcher eye marker on the location; foil flash.', { playerOnly: true, maxPerTurn: 1, maxArgsBytes: 300 });
// ---------- Start agent tools ----------
def('SET_PLAYER_SKILLS', ['start'], ['observation', 'charm', 'stealth', 'combat'], 'Распределяет ровно 5 очков навыков (0..5) под персону/бога.', 'Полосы навыков на стартовом экране/досье.');
def('SET_MYSTERY', ['start'], ['motive', 'method'], 'Заполняет жертву/мотив/метод/подставу в рамках фиксированного ядром убийцы.', 'Текст дела в досье/журнале, карточка жертвы.');
def('SET_CLUE_TEXT', ['start'], ['clues'], 'Заполняет текст/детали/подозреваемых 9 улик; локации/категории защищены ядром.', 'Иконки/тексты улик в журнале и на доске.');
def('SET_CAST_MASK', ['start'], ['npc'], 'Личность/секрет/агенда/цель NPC; проверка секрета убийцы.', 'Досье персонажа/портрет/подсказки.');
def('SELECT_EXTRAS', ['start'], ['extras'], 'Добирает дополнительных персонажей из пула до maxChars; валидация id/локаций.', 'Портреты в ростере/на сцене.');
def('SET_RELATION_MODIFIER', ['start'], ['from', 'to'], 'Простые модификаторы к базовой матрице отношений (лимит 6).', 'Линии/теги отношений в досье.');
def('SET_ROUTINE', ['start'], ['npc', 'routine'], 'Задаёт/переопределяет рутину персонажа по фазам дня (morning/noon/dusk/night → location + activity).', 'Маршрут/распорядок персонажа в досье и на сцене.');
def('SET_NPC_PLAN', ['start'], ['npc', 'beats'], 'Задаёт личный сюжетный план NPC (2–4 намерения-шага: {intent, advanceOn[], target?, location?, need?}); LLM-сценарий вместо детерминированного, ядро проверяет и засчитывает.', 'Личная сюжетная линия/цели в досье персонажа.');
def('SET_OPENING', ['start'], ['text'], 'Вступительный текст партии.', 'Стартовый экран.');
def('SET_START_ATMOSPHERE', ['start'], ['weather'], 'Начальный VisualState + логические модификаторы видимости.', 'Стартовая сцена/погода/свет.');
// ---------- Chapter tools ----------
def('WRITE_CHAPTER', ['chapter'], ['title', 'summary'], 'Запись главы в хронику; проверка длины/спойлеров.', 'Карточка главы, плавный переход.');
def('SET_CHAPTER_PLAN', ['chapter'], ['beats'], 'Планирует следующие сцены-биты следующей главы: beats = [{title, goal}...] (3–5). План читают Director и Showrunner; это намерения, не чек-лист.', 'Скрытая разметка плана в chronicle.');
def('QUEUE_NEXT_BEAT', ['chapter'], ['command'], 'Ставит 1 валидированную Director-команду в очередь на следующий ход/главу.', 'Предвестник/атмосферный маркер.');
def('SET_CHAPTER_ATMOSPHERE', ['chapter'], [], 'Меняет VisualState на границе главы.', 'Смена погоды/света/тона.');
// ---------- Ending tools ----------
def('SET_VERDICT', ['ending'], ['verdict'], 'Устанавливает вердикт из допустимого набора; сверка с флагами/причиной финала.', 'Заголовок/цвет финального экрана.');
def('SET_FATE', ['ending'], ['npc', 'fate'], 'Запись судьбы персонажа; проверка согласованности со статусом/фактами.', 'Карточки судеб с портретами.');
def('WRITE_EPILOGUE', ['ending'], ['paragraphs'], 'Финальный текст (2–4 абзаца).', 'Финальный экран/скролл; стриминг.');
def('STAGE_ENDING_SCENE', ['ending'], [], 'Финальный VisualState.', 'Финальная сцена: погода/свет/фокус/дым.');

function getTool(name) { return TOOLS[String(name || '').toUpperCase()] || null; }
function validateToolCall(call, who) {
  if (!call || typeof call !== 'object') return { ok: false, reason: 'tool call must be an object' };
  const name = String(call.tool || call.op || '').toUpperCase();
  const t = getTool(name);
  if (!t) return { ok: false, reason: 'unknown tool ' + name };
  if (!t.who.includes(who)) return { ok: false, reason: `tool ${name} is not available to ${who}` };
  const args = (call.args && typeof call.args === 'object' && !Array.isArray(call.args)) ? call.args : {};
  for (const req of t.required) {
    const v = args[req];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) return { ok: false, reason: `tool ${name} missing required arg: ${req}` };
  }
  if (JSON.stringify(args).length > (t.maxArgsBytes || 4000)) return { ok: false, reason: `tool ${name} args too large` };
  for (const [k, v] of Object.entries(args)) {
    if (typeof v === 'string' && v.length > (t.maxText || 600)) return { ok: false, reason: `tool ${name} arg ${k} too long` };
    if (typeof v === 'number' && !Number.isFinite(v)) return { ok: false, reason: `tool ${name} arg ${k} is not finite` };
  }
  return { ok: true, name, tool: t, args };
}
function catalogFor(who) {
  return Object.values(TOOLS).filter(t => t.who.includes(who)).map(t => ({ name: t.name, required: t.required, logical: t.logical, visual: t.visual, playerOnly: !!t.playerOnly }));
}
module.exports = { TOOLS, WHO, getTool, validateToolCall, catalogFor };
