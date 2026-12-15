// Elderglen item icon catalogue: 100 common dark-fantasy RPG items, each with a crisp 16x16 pixel-art sprite.
// Generated pixel grids; rendered by pixelSvg() in app.js. Match items to icons with EGItemIcons.find().
(function () {
  const colors = {"K":"#060509","I":"#2a2933","H":"#58576a","D":"#111017","G":"#c99746","h":"#f0cf86","d":"#7a5726","R":"#7a1f28","r":"#c23b45","B":"#e8d9b5","b":"#b39c72","W":"#f8f0db","N":"#6e4a2c","n":"#3d2817","S":"#a9b2c0","s":"#5a6274","F":"#e08a3a","f":"#ffc45e","O":"#ffb45a","V":"#6f8f5a","v":"#3f5636","k":"#33251a","P":"#8a5ca8","M":"#4a2d61","C":"#62c6d2","c":"#2f6f7d","Y":"#d9c74e","y":"#8a7a26","U":"#4a7fc0","u":"#27406b"};
  const items = [
 {
  "id": "it_rusty_dagger",
  "name": "Rusty Dagger",
  "category": "weapon",
  "keywords": [
   "rusty dagger",
   "rusted knife",
   "old knife",
   "shiv",
   "knife",
   "knives",
   "cleaver",
   "butcher knife",
   "kitchen knife",
   "small knife",
   "bloody knife"
  ],
  "art": [
   "................",
   "...........KKK..",
   "..........KHHHK.",
   ".........KHHbHK.",
   "........KHHdHHK.",
   ".......KHHHHHK..",
   "......KHHHHHK...",
   ".....KdHHHHK....",
   ".....KddHHK.....",
   "....KNNddK......",
   "...KNNNKdK......",
   "...KNNK.K.......",
   "...KHK..........",
   "....K...........",
   "................",
   "................"
  ]
 },
 {
  "id": "it_iron_dagger",
  "name": "Iron Dagger",
  "category": "weapon",
  "keywords": [
   "iron dagger",
   "dagger",
   "dirk"
  ],
  "art": [
   "...........KKK..",
   "..........KSWSK.",
   ".........KSSWSK.",
   ".....K..KSSWSSK.",
   "....KHKKSSWSSK..",
   "....KHHSSsSSK...",
   ".....KHHsSSK....",
   "....KNNHHSK.....",
   "...KNNkKHHK.....",
   "..KNNNK.KHK.....",
   ".KHHkK...K......",
   ".KHWK...........",
   "..KK............",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_short_sword",
  "name": "Short Sword",
  "category": "weapon",
  "keywords": [
   "short sword",
   "shortsword",
   "gladius"
  ],
  "art": [
   "...........KKK..",
   "..........KSWSK.",
   ".........KSSWSK.",
   "........KSSWSSK.",
   "....K..KSSWSSK..",
   "...KGKKSSWSSK...",
   "...KGGSSsSSK....",
   "....KGGsSSK.....",
   "...KNNGGSK......",
   "..KNNkKGGK......",
   ".KNNNK.KGK......",
   "KhhkK...K.......",
   "KhWK............",
   ".KK.............",
   "................",
   "................"
  ]
 },
 {
  "id": "it_longsword",
  "name": "Longsword",
  "category": "weapon",
  "keywords": [
   "longsword",
   "long sword",
   "sword",
   "blade",
   "steel sword",
   "silver blade"
  ],
  "art": [
   "...........KKK..",
   "..........KSWSK.",
   ".........KSSWSK.",
   "........KSSWSSK.",
   ".......KSSWSSK..",
   "......KSSWSSK...",
   "..K..KSSWSSK....",
   ".KGKKSSWSSK.....",
   ".KGGSSsSSK......",
   "..KGGsSSK.......",
   ".KnnGGSK........",
   "KnnkKGGK........",
   "nnnK.KGK........",
   "hkK...K.........",
   "WK..............",
   "K..............."
  ]
 },
 {
  "id": "it_broadsword",
  "name": "Broadsword",
  "category": "weapon",
  "keywords": [
   "broadsword",
   "broad sword",
   "battle sword"
  ],
  "art": [
   ".........KSSSSSK",
   "........KSSSWWSK",
   ".......KSSSSWSSK",
   "......KSSSSWSSSK",
   ".....KSSSSWSSSSK",
   "...KKSSSSWSSSSK.",
   "..KGSSSSsSSSSK..",
   "..KGGSSsSSSSK...",
   ".KnnnnsSSSSK....",
   "KnnnnnGSSSK.....",
   "nnnnknGGSK......",
   "nnnnnnKGK.......",
   "GGknnK.K........",
   "GWnnK...........",
   "KKKK............",
   "................"
  ]
 },
 {
  "id": "it_greatsword",
  "name": "Greatsword",
  "category": "weapon",
  "keywords": [
   "greatsword",
   "great sword",
   "two-handed sword",
   "claymore"
  ],
  "art": [
   ".........KHHHHHK",
   "........KHHHWWHK",
   ".......KHHHHWHHK",
   "......KHHHHWHHHK",
   ".....KHHHHWHHHHK",
   "....KHHHHWHHHHK.",
   "...KHHHHWHHHHK..",
   ".KKHHHHWHHHHK...",
   "KGHHHHsHHHHK....",
   "KGGHHsHHHHK.....",
   "nnnnsHHHHK......",
   "nnnnGHHHK.......",
   "nnknGGHK........",
   "nnnnKGK.........",
   "knnK.K..........",
   "nnK............."
  ]
 },
 {
  "id": "it_rapier",
  "name": "Rapier",
  "category": "weapon",
  "keywords": [
   "rapier",
   "foil",
   "dueling sword"
  ],
  "art": [
   "................",
   ".............K..",
   "............KWK.",
   "...........KSK..",
   "..........KSK...",
   ".........KSK....",
   "........KGK.....",
   ".......KGGK.....",
   ".....KKGGK......",
   "....KNNGGK......",
   "...KNNNhGK......",
   "..KNNNKKK.......",
   "..KNNK..........",
   "..KGK...........",
   "...K............",
   "................"
  ]
 },
 {
  "id": "it_scimitar",
  "name": "Scimitar",
  "category": "weapon",
  "keywords": [
   "scimitar",
   "curved sword",
   "cutlass",
   "saber"
  ],
  "art": [
   "................",
   "..........KKK...",
   ".........KSSWK..",
   "........KSSWSWK.",
   ".......KSWWSWK..",
   "......KSSSSKK...",
   ".....KSSWsSK....",
   ".....KSSsSK.....",
   "....KSSWsSK.....",
   "...KKSWsSK......",
   "..KNNGKSK.......",
   ".KNNNKGGK.......",
   "KNNNK.KK........",
   "KNNK............",
   ".KhK............",
   "..K............."
  ]
 },
 {
  "id": "it_hand_axe",
  "name": "Hand Axe",
  "category": "weapon",
  "keywords": [
   "hand axe",
   "hatchet",
   "axe"
  ],
  "art": [
   "................",
   "........KKK.....",
   ".......KSSSK....",
   "......KSSWWSK...",
   "......KSSSSWSK..",
   "......KNSHSSWK..",
   "......KNSHSSWK..",
   ".....KNNSSSSSK..",
   "....KNNNKssKK...",
   "...KNNNkKKK.....",
   "...KNNKK........",
   "..KNNkK.........",
   ".KNNNK..........",
   ".KNkK...........",
   "..KK............",
   "................"
  ]
 },
 {
  "id": "it_battle_axe",
  "name": "Battle Axe",
  "category": "weapon",
  "keywords": [
   "battle axe",
   "battleaxe",
   "double axe",
   "war axe"
  ],
  "art": [
   "................",
   "......KKKK......",
   ".....KSSSSKK....",
   "....KSWWWSKSK...",
   "...KSSSSSSSSSK..",
   "....KWSSSGSSSWK.",
   ".....KSSSGSSSSK.",
   ".....KNNNKSSSWK.",
   "....KNNNK.KSSWK.",
   "...KNNNkK..KSK..",
   "...KNNKK....K...",
   "..KNNkK.........",
   ".KNNNK..........",
   ".KNkK...........",
   "..KK............",
   "................"
  ]
 },
 {
  "id": "it_warhammer",
  "name": "Warhammer",
  "category": "weapon",
  "keywords": [
   "warhammer",
   "war hammer",
   "hammer",
   "maul"
  ],
  "art": [
   "................",
   "........KKKKKK..",
   ".......KHHHHHHK.",
   ".......KHSWWSHK.",
   ".......KHGSSSHK.",
   "......KNHGsssHK.",
   "......KNHGsssHK.",
   ".....KNNNGHHHHK.",
   "....KNNNKKKKKK..",
   "...KNNNnK.......",
   "...KNNKK........",
   "..KNNNK.........",
   ".KNNnK..........",
   ".KNNK...........",
   "..KK............",
   "................"
  ]
 },
 {
  "id": "it_mace",
  "name": "Mace",
  "category": "weapon",
  "keywords": [
   "mace",
   "morning star",
   "spiked club"
  ],
  "art": [
   ".........KHK....",
   ".......KKKGK....",
   "......KHHHHHK...",
   "......KHSSSHHK..",
   ".....KKHSWSSHKKK",
   "....KHHHSSSSHKHH",
   ".....KKHHSSHHKKK",
   ".....KNNHHHHHK..",
   "....KNNNKKKKK...",
   "....KNNkKKHK....",
   "...KNNNK.KHK....",
   "..KNNkK...K.....",
   ".KNNNK..........",
   ".KNkK...........",
   "..KK............",
   "................"
  ]
 },
 {
  "id": "it_spear",
  "name": "Spear",
  "category": "weapon",
  "keywords": [
   "spear",
   "pike",
   "lance"
  ],
  "art": [
   ".............K..",
   "...........KKSK.",
   "..........KSSWK.",
   ".........KSSWK..",
   "........KNHGK...",
   ".......KNNNK....",
   "......KNNNK.....",
   ".....KNNNK......",
   "....KNNkK.......",
   "...KNNNK........",
   "..KNNNK.........",
   ".KNNkK..........",
   "KNNNK...........",
   "NNNK............",
   "NkK.............",
   "KK.............."
  ]
 },
 {
  "id": "it_halberd",
  "name": "Halberd",
  "category": "weapon",
  "keywords": [
   "halberd",
   "poleaxe",
   "polearm"
  ],
  "art": [
   "...........K....",
   "..........KSK...",
   ".........KSWSK..",
   "........KSSSK...",
   "........KNSSK...",
   ".......KSSSWK...",
   "......KNSHSWSK..",
   ".....KNNSGSSSK..",
   "....KNNNKSSKK...",
   "...KNNNK.KK.....",
   "..KNNNK.........",
   ".KNNNK..........",
   "KNNNK...........",
   "NNNK............",
   "NNK.............",
   "KK.............."
  ]
 },
 {
  "id": "it_hunting_bow",
  "name": "Hunting Bow",
  "category": "weapon",
  "keywords": [
   "hunting bow",
   "short bow",
   "longbow",
   "bow"
  ],
  "art": [
   "...KNK..........",
   "..KNbNK.........",
   ".KNbWK..........",
   ".KNkWK..........",
   "KNbNWK..........",
   ".KkKWK..........",
   "KNbNWKK....K....",
   ".KkKWRRKKKKSKK..",
   "KNbNNNNNNNNSNWK.",
   ".KkKWRRKKKKKKK..",
   "..KNWKK.........",
   ".KNbWK..........",
   "..KkWK..........",
   "..KNWNK.........",
   "...KWbNK........",
   "....KNK........."
  ]
 },
 {
  "id": "it_crossbow",
  "name": "Crossbow",
  "category": "weapon",
  "keywords": [
   "crossbow",
   "arbalest"
  ],
  "art": [
   "............K...",
   "...........KWK..",
   "........K...KWK.",
   "...KKKKKGKKKKSSK",
   "..KHWHHHHHHSSKK.",
   "..KHBHHHHSSHBK..",
   "...KKBKSSNKBK...",
   ".....KSNNKBK....",
   "....KNNBKBK.....",
   "...KNNNKBK......",
   "..KNNNK.K.......",
   ".KNNNK..........",
   ".KNNK...........",
   "..KK............",
   "................",
   "................"
  ]
 },
 {
  "id": "it_quarterstaff",
  "name": "Quarterstaff",
  "category": "weapon",
  "keywords": [
   "quarterstaff",
   "staff",
   "bo staff"
  ],
  "art": [
   "............KK..",
   "...........KNNK.",
   "..........KNNbK.",
   ".........KNNbK..",
   "........KNNNK...",
   ".......KNNNK....",
   "......KNNkK.....",
   ".....KNNkK......",
   "....KNNNK.......",
   "...KNNkK........",
   "..KNNkK.........",
   ".KNNNK..........",
   "KNNbK...........",
   "KNbK............",
   ".KK.............",
   "................"
  ]
 },
 {
  "id": "it_scythe",
  "name": "Scythe",
  "category": "weapon",
  "keywords": [
   "scythe",
   "reaper",
   "harvest blade"
  ],
  "art": [
   "..........KKKKK.",
   ".........KSSSSSK",
   "........KSSWSWWK",
   ".......KSSWKKKK.",
   ".......KSsK.....",
   "......KNNGK.....",
   "......KNNK......",
   ".....KNNNK......",
   "....KNNNKkK.....",
   "....KNNK.K......",
   "...KNNNK........",
   "..KNNNkK........",
   "..KNNKK.........",
   ".KNNNK..........",
   ".KNkK...........",
   "..KK............"
  ]
 },
 {
  "id": "it_leather_armor",
  "name": "Leather Armor",
  "category": "armor",
  "keywords": [
   "leather armor",
   "leather armour",
   "jerkin",
   "tunic armor"
  ],
  "art": [
   "................",
   ".....KK..KK.....",
   "..KKKNNKKNNKKK..",
   ".KNbbbNKKNbbbNK.",
   ".KbbnNNKKNNnbbK.",
   ".KNNNNkKKkNNNNK.",
   ".KNNnNNKKNNnNNK.",
   ".KNNNNkKKkNNNNK.",
   ".KNNnNNKKNNnNNK.",
   ".KNNNNkKKkNNNNK.",
   ".KNkGkkkkkkGkNK.",
   "..KNNNkKKkNNNK..",
   "..KnnnnnnnnnnK..",
   "..KnnnnnnnnnnK..",
   "...KKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_studded_leather",
  "name": "Studded Leather",
  "category": "armor",
  "keywords": [
   "studded leather",
   "studded armor",
   "reinforced leather"
  ],
  "art": [
   "................",
   ".....KK..KK.....",
   "..KKKNNKKNNKKK..",
   ".KNbbbNKKNbbbNK.",
   ".KbbNNHKKHNNbbK.",
   ".KNHNHNKKNHNHNK.",
   ".KNNNNNKKNNNNNK.",
   ".KNNHNHKKHNHNNK.",
   ".KNNNNNKKNNNNNK.",
   ".KNHNHNKKNHNHNK.",
   ".KNkGkkkkkkGkNK.",
   "..KNHNHKKHNHNK..",
   "..KnnnnnnnnnnK..",
   "..KnnnnnnnnnnK..",
   "...KKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_chainmail",
  "name": "Chainmail Shirt",
  "category": "armor",
  "keywords": [
   "chainmail",
   "chain mail",
   "mail shirt",
   "hauberk"
  ],
  "art": [
   "................",
   ".....KK..KK.....",
   "..KKKHHKKHHKKK..",
   ".KHSSSHKKHSSSHK.",
   ".KSSSHsKKsHSSSK.",
   ".KHsHsHKKHsHsHK.",
   ".KsHsHsKKsHsHsK.",
   ".KHsSsHKKHsSsHK.",
   ".KsHsHsKKsHsHsK.",
   ".KHsHsHKKHsHsHK.",
   ".KskGkkkkkkGksK.",
   "..KsHsHKKHsHsK..",
   "..KssssssssssK..",
   "..KssssssssssK..",
   "...KKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_iron_breastplate",
  "name": "Iron Breastplate",
  "category": "armor",
  "keywords": [
   "iron breastplate",
   "breastplate",
   "cuirass",
   "plate mail"
  ],
  "art": [
   "................",
   ".....KK..KK.....",
   "..KKKHHKKHHKKK..",
   ".KHSSHHHHHHSSHK.",
   ".KSHHHHHHHHHHSK.",
   ".KHWHHHKKHHHWHK.",
   ".KHWHIIKKIIHWHK.",
   ".KHSHIIKKIIHSHK.",
   ".KHSGIIKKIIGSHK.",
   ".KHSGIIKKIIGSHK.",
   ".KHHHHHKKHHHHHK.",
   "..KGGGGGGGGGGK..",
   "..KIIIIIIIIIIK..",
   "..KIIIIIIIIIIK..",
   "...KKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_plate_armor",
  "name": "Plate Armor",
  "category": "armor",
  "keywords": [
   "plate armor",
   "plate armour",
   "full plate",
   "knight armor"
  ],
  "art": [
   "................",
   ".....KK..KK.....",
   ".KKKKSSKKSSKKKK.",
   "KWWSSWSKKSWSSWWK",
   "KWSSGSSKKSSGSSWK",
   "KGSHHSSKKSSHHSGK",
   "KHHWHSSKKSSHWHHK",
   "KHHWHGGKKGGHWHHK",
   ".KSHHGhKKhGHHSK.",
   ".KSHHGGKKGGHHSK.",
   ".KSSSSSKKSSSSSK.",
   "..KHHHHHHHHHHK..",
   "..KHGHHHHHHGHK..",
   "..KssssssssssK..",
   "...KKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_buckler",
  "name": "Buckler",
  "category": "armor",
  "keywords": [
   "buckler",
   "small shield",
   "parrying shield"
  ],
  "art": [
   "................",
   ".....KKKKKK.....",
   "...KKHHHHHHKK...",
   "..KHHWWSSSSHHK..",
   "..KHWSHHHHSSHK..",
   ".KHSSHHHHHHSSHK.",
   ".KHWHHGhGGHHSHK.",
   ".KHSHHGGGGHHSHK.",
   ".KHSHHGGGGHHSHK.",
   ".KHSHHGGGGHHSHK.",
   ".KHSSHHHHHHSSHK.",
   "..KHSSHHHHSSHK..",
   "..KHHSSSSSSHHK..",
   "...KKHHHHHHKK...",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_round_shield",
  "name": "Round Shield",
  "category": "armor",
  "keywords": [
   "round shield",
   "wooden shield",
   "shield"
  ],
  "art": [
   "................",
   ".....KKKKKK.....",
   "...KKHHHHHHKK...",
   "..KHHbbNNNNHHK..",
   "..KHbNRRRRNNHK..",
   ".KHNNRRRRRRNNHK.",
   ".KHbRRGhGGRRNHK.",
   ".KHNRRGkkGRRNHK.",
   ".KHNRRGkkGRRNHK.",
   ".KHNRRGGGGRRNHK.",
   ".KHNNRRRRRRNNHK.",
   "..KHNNRRRRNNHK..",
   "..KHHNNNNNNHHK..",
   "...KKHHHHHHKK...",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_kite_shield",
  "name": "Kite Shield",
  "category": "armor",
  "keywords": [
   "kite shield",
   "heater shield"
  ],
  "art": [
   "................",
   "...KKKKKKKKK....",
   "..KHHHHHHHHHK...",
   "..KHHHRGRHHHK...",
   "..KHWWRGRHHHK...",
   "..KHWHRGRHHHK...",
   "..KHHHRGRHHHK...",
   "..KHHHRGRHHHK...",
   "..KHHHRGRHHHK...",
   "...KHHHGHHHK....",
   "....KHHGHHK.....",
   ".....KHGHHK.....",
   "......KHHK......",
   ".......KK.......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_tower_shield",
  "name": "Tower Shield",
  "category": "armor",
  "keywords": [
   "tower shield",
   "pavise",
   "great shield"
  ],
  "art": [
   "....KKKKKKK.....",
   "...KHHHHHHHK....",
   "..KHHNNNNNHHK...",
   "..KHNRRNNRRHK...",
   "..KHbbRGNRRHK...",
   "..KHbbRGNRRHK...",
   "..KHbRRGNRRHK...",
   "..KHRRRGRRRRK...",
   "..KHRGGGGGGRK...",
   "..KHbRRGNRRHK...",
   "..KHbRRGNRRHK...",
   "..KHNNNGNNNHK...",
   "..KHHHHHHHHHK...",
   "...KKKKKKKKK....",
   "................",
   "................"
  ]
 },
 {
  "id": "it_iron_helmet",
  "name": "Iron Helmet",
  "category": "armor",
  "keywords": [
   "iron helmet",
   "helm",
   "nasal helm",
   "kettle hat"
  ],
  "art": [
   "................",
   ".......KK.......",
   "......KHWK......",
   ".....KHWWHK.....",
   "....KHSWWSHK....",
   "...KHHSWWSSHK...",
   "...KHSSWWSSHK...",
   "...KHSKWWSKHK...",
   "...KHSSWGSSHK...",
   "...KHSHHHHHHK...",
   "....KsHHHHHsK...",
   ".....KKKSKKK....",
   ".......KSK......",
   ".......KSK......",
   "........K.......",
   "................"
  ]
 },
 {
  "id": "it_steel_gauntlets",
  "name": "Steel Gauntlets",
  "category": "armor",
  "keywords": [
   "steel gauntlets",
   "gauntlets",
   "gloves of steel",
   "armored gloves"
  ],
  "art": [
   "................",
   "................",
   ".....K.K.K......",
   "....KSKSKSK.....",
   "....KKHKHKHK....",
   "...KWWKKKKK.....",
   "...KSSWWSSSK....",
   "...KSHHHHHSK....",
   "...KSSSSSSSK....",
   "...KSSSSSSSK....",
   "..KHHHHHHHHHK...",
   "..KGGGGGGGGGK...",
   "..KHdHHhHHdHK...",
   "...KKKKKKKKK....",
   "................",
   "................"
  ]
 },
 {
  "id": "it_leather_boots",
  "name": "Leather Boots",
  "category": "armor",
  "keywords": [
   "leather boots",
   "boots",
   "worn boots"
  ],
  "art": [
   "................",
   "..KKKKK.KKKKK...",
   ".KbbbbbKbbbbbK..",
   "..KbNNK.KbNNK...",
   "..KNNNK.KNNNK...",
   "..KNkNK.KNkNK...",
   "..KNkNK.KNkNK...",
   "..KNkNK.KNkNK...",
   "..KNNNGKKNNNGK..",
   "..KNNNK.KNNNK...",
   "..KnnnnKKnnnnK..",
   "..KNNNNKKNNNNK..",
   "...KKKK..KKKK...",
   "...KKKKK.KKKKK..",
   "................",
   "................"
  ]
 },
 {
  "id": "it_healing_potion",
  "name": "Healing Potion",
  "category": "potion",
  "keywords": [
   "healing potion",
   "health potion",
   "potion of healing",
   "red potion"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KHHHHK.....",
   ".....KHHHHK.....",
   "....KSrWrrHK....",
   "...KrrWrrrrrK...",
   "...KSrRrrrrHK...",
   "..KHSrrRrrrrHK..",
   "...KrrrRrrrrK...",
   "...KHSrrrrrHK...",
   "....KHHrrHHK....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_greater_healing",
  "name": "Greater Healing Potion",
  "category": "potion",
  "keywords": [
   "greater healing potion",
   "greater healing",
   "large healing potion",
   "elixir of health"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "....KGGGGGGK....",
   "....KhrrrrGK....",
   "....KhWrrrGK....",
   "....KhrrrrGK....",
   "....KGOOOOGK....",
   "....KGrrrrGK....",
   "....KGrrOrGK....",
   "....KGrrrrGK....",
   "....KGrrrrGK....",
   "....KGGGGGGK....",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_mana_potion",
  "name": "Mana Potion",
  "category": "potion",
  "keywords": [
   "mana potion",
   "blue potion",
   "potion of mana",
   "magic potion"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KHUUHK.....",
   ".....KSUUHK.....",
   ".....KSWUHK.....",
   ".....KSUUHK.....",
   ".....KHUUHK.....",
   ".....KCUUHK.....",
   ".....KCUUHK.....",
   ".....KCUUHK.....",
   ".....KUUUUK.....",
   ".....KUCUUK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_greater_mana",
  "name": "Greater Mana Potion",
  "category": "potion",
  "keywords": [
   "greater mana potion",
   "greater mana",
   "large mana potion"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KGGGGK.....",
   ".....KGGGGK.....",
   "....KhUWUUGK....",
   "...KUUWUUUUUK...",
   "...KhUCUUUUGK...",
   "..KGhUUCUUUUGK..",
   "...KUUUCUUUUK...",
   "...KGhUUUUUGK...",
   "....KGGUUGGK....",
   ".....KGGGGK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_antidote",
  "name": "Antidote",
  "category": "potion",
  "keywords": [
   "antidote",
   "cure poison",
   "medicine",
   "tonic"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "......KHHK......",
   "......KHHK......",
   "......KHHK......",
   ".....KHHHHK.....",
   ".....KSVVHK.....",
   ".....KHVVHK.....",
   ".....KHYVHK.....",
   ".....KHVVHK.....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_poison_vial",
  "name": "Poison Vial",
  "category": "potion",
  "keywords": [
   "poison vial",
   "poison",
   "venom",
   "toxin"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "......KIIK......",
   "......KIIK......",
   "......KIIK......",
   ".....KIIIIK.....",
   ".....KHVVIK.....",
   ".....KIVVIK.....",
   ".....KICVIK.....",
   ".....KIVVIK.....",
   ".....KIIIIK.....",
   "......KKKK......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_elixir_strength",
  "name": "Elixir of Strength",
  "category": "potion",
  "keywords": [
   "elixir of strength",
   "strength potion",
   "brawn elixir"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KGFFGK.....",
   ".....KhFFGK.....",
   ".....KhWFGK.....",
   ".....KhFFGK.....",
   ".....KGFFGK.....",
   ".....KYFFGK.....",
   ".....KYFFGK.....",
   ".....KYFFGK.....",
   ".....KFFFFK.....",
   ".....KFYFFK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_elixir_speed",
  "name": "Elixir of Speed",
  "category": "potion",
  "keywords": [
   "elixir of speed",
   "speed potion",
   "swiftness"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "......KHHK......",
   "......KHHK......",
   "......KHHK......",
   ".....KHHHHK.....",
   ".....KSCCHK.....",
   ".....KHCCHK.....",
   ".....KHWCHK.....",
   ".....KHCCHK.....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_invisibility_draught",
  "name": "Invisibility Draught",
  "category": "potion",
  "keywords": [
   "invisibility draught",
   "invisibility potion",
   "ghost potion"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KHHHHK.....",
   ".....KHHHHK.....",
   "....KSbWbbHK....",
   "...KbbWbbbbbK...",
   "...KSbWbbbbHK...",
   "..KHSbbWbbbbHK..",
   "...KbbbWbbbbK...",
   "...KHSbbbbbHK...",
   "....KHHbbHHK....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_fire_bomb",
  "name": "Fire Bomb",
  "category": "potion",
  "keywords": [
   "fire bomb",
   "flask of fire",
   "alchemist fire",
   "molotov"
  ],
  "art": [
   "....K..KK.......",
   "...KYKKbNK......",
   "....KFfNNK......",
   ".....KNbbbK.....",
   "......KddK......",
   "......KddK......",
   ".....KIIIIK.....",
   "....KIHHHHIK....",
   "...KIHSHHHHIK...",
   "...KISHHHHHIK...",
   "...KIHHHHHHIK...",
   "...KIHHHHHHIK...",
   "....KIHHHIIK....",
   ".....KIIIIK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_smoke_bomb",
  "name": "Smoke Bomb",
  "category": "potion",
  "keywords": [
   "smoke bomb",
   "smokebomb",
   "flash bomb"
  ],
  "art": [
   "......K.....K...",
   ".....KBK..KKBK..",
   "....KBK..KBKK...",
   "...KBKbKK.KBK...",
   "....K.KNNKKKBK..",
   "...KBKKNNKBKK...",
   "....KKHHHHK.....",
   "....KHSSSSHK....",
   "...KHSWSSSSHK...",
   "...KHSSSSSSHK...",
   "...KHSSSSSSHK...",
   "...KHSSSSSSHK...",
   "....KHSSSsHK....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_sleeping_draught",
  "name": "Sleeping Draught",
  "category": "potion",
  "keywords": [
   "sleeping draught",
   "sleep potion",
   "nightshade",
   "narcotic"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "......KHHK......",
   "......KHHK......",
   "......KHHK......",
   ".....KHHHHK.....",
   ".....KSPPHK.....",
   ".....KHPPHK.....",
   ".....KHMPHK.....",
   ".....KHPPHK.....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_panacea",
  "name": "Panacea",
  "category": "potion",
  "keywords": [
   "panacea",
   "cure all",
   "remedy"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   "....KGGGGGGK....",
   "....KhCCCCGK....",
   "....KhWCCCGK....",
   "....KhCCCCGK....",
   "....KGWWWWGK....",
   "....KGCCCCGK....",
   "....KGCCWCGK....",
   "....KGCCCCGK....",
   "....KGCCCCGK....",
   "....KGGGGGGK....",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_alchemists_acid",
  "name": "Alchemist's Acid",
  "category": "potion",
  "keywords": [
   "alchemists acid",
   "acid flask",
   "acid",
   "corrosive"
  ],
  "art": [
   ".......KK.......",
   "......KbNK......",
   "......KNNK......",
   ".....KbbbbK.....",
   ".....KHHHHK.....",
   ".....KHHHHK.....",
   "....KSYWYYHK....",
   "...KYYWYYYYYK...",
   "...KSYVYYYYHK...",
   "..KHSYYVYYYYHK..",
   "...KYYYVYYYYK...",
   "...KHSYYYYYHK...",
   "....KHHYYHHK....",
   ".....KHHHHK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_scroll_fireball",
  "name": "Scroll of Fireball",
  "category": "scroll",
  "keywords": [
   "scroll of fireball",
   "fireball scroll",
   "fire scroll",
   "spell scroll"
  ],
  "art": [
   "................",
   "...KKKKKKKKKK...",
   "..KdbbbbbbbbdK..",
   "..KdBBBBBBBBdK..",
   "...KKbBBBBBKK...",
   "....KbBFBBRRK...",
   "....KbkYFkWRK...",
   "....KbBBFBRRK...",
   "....KbkkFkRRK...",
   "....KbBFBBRRK...",
   "...KKbBBBBRRK...",
   "..KdBBBBBRBBRK..",
   "..KdbbbbbbbbdK..",
   "...KKKKKKKKKK...",
   "................",
   "................"
  ]
 },
 {
  "id": "it_scroll_healing",
  "name": "Scroll of Healing",
  "category": "scroll",
  "keywords": [
   "scroll of healing",
   "healing scroll",
   "scroll of cure"
  ],
  "art": [
   "................",
   "...KKKKKKKKKK...",
   "..KdbbbbbbbbdK..",
   "..KdBBBBBBBBdK..",
   "...KKbBBBBBKK...",
   "....KbBVBBVVK...",
   "....KbkkVkWVK...",
   "....KbBBBBVVK...",
   "....KbkkWkVVK...",
   "....KbBVBBVVK...",
   "...KKbBBBBVVK...",
   "..KdBBBBBVBBVK..",
   "..KdbbbbbbbbdK..",
   "...KKKKKKKKKK...",
   "................",
   "................"
  ]
 },
 {
  "id": "it_scroll_warding",
  "name": "Scroll of Warding",
  "category": "scroll",
  "keywords": [
   "scroll of warding",
   "warding scroll",
   "protection scroll",
   "shield scroll"
  ],
  "art": [
   "................",
   "...KKKKKKKKKK...",
   "..KdbbbbbbbbdK..",
   "..KdBBBBBBBBdK..",
   "...KKbBBBBBKK...",
   "....KbBCBBUUK...",
   "....KbkkCkWUK...",
   "....KbBCCBUUK...",
   "....KbkkCkUUK...",
   "....KbBCBBUUK...",
   "...KKbBBBBUUK...",
   "..KdBBBBBUBBUK..",
   "..KdbbbbbbbbdK..",
   "...KKKKKKKKKK...",
   "................",
   "................"
  ]
 },
 {
  "id": "it_torn_letter",
  "name": "Torn Letter",
  "category": "scroll",
  "keywords": [
   "torn letter",
   "letter",
   "note",
   "missive",
   "parchment"
  ],
  "art": [
   "................",
   "...KKKKKKKKK....",
   "..KBBBBBBBBBK...",
   "..KBbBBBBBBBK...",
   "..KBbkkkkkkBK...",
   "..KBbBBBBBBBK...",
   "..KBbkkkkkkBK...",
   "..KBBBBBBBBBK...",
   "..KBBkkkkkkK....",
   "..KBBkkBBBK.....",
   "..KBKBBKrBBK....",
   "...K.KK.KKK.....",
   "................",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_sealed_letter",
  "name": "Sealed Letter",
  "category": "scroll",
  "keywords": [
   "sealed letter",
   "wax sealed letter",
   "envelope",
   "official letter"
  ],
  "art": [
   "................",
   "................",
   "................",
   "..KKKKKKKKKKKK..",
   ".KWWWWWWWWWWWWK.",
   ".KBbbBBBBBBbbBK.",
   ".KBBBbrrrrbBBBK.",
   ".KBBBBrWRrBBBBK.",
   ".KBBBBrWRrBBBBK.",
   ".KBBBBrrrrBBBBK.",
   ".KBbBBBBBBBBbBK.",
   ".KBBBBBBBBBBBBK.",
   "..KKKKKKKKKKKK..",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_weathered_notebook",
  "name": "Weathered Notebook",
  "category": "scroll",
  "keywords": [
   "weathered notebook",
   "notebook",
   "journal",
   "diary",
   "detective notebook",
   "ledger",
   "casebook",
   "logbook",
   "notes",
   "torn page",
   "page",
   "torn pages"
  ],
  "art": [
   "................",
   "..KKKKKKKKKKK...",
   ".KbbbbbbbbbbnK..",
   ".KbNnnnnnnnNnWK.",
   ".KbkkkkkkkNNnBbK",
   ".KbNnNNNNNNNnBbK",
   ".KbkkkkkkkNNhGbK",
   ".KbNnNNNNNNNGGbK",
   ".KbNnNNNNNNNnBbK",
   ".KbNnNNNNNNNnBbK",
   ".KbNnNNNNNNNnBbK",
   ".KbNnNNNNNNNnBbK",
   ".KbnnnnnnnnNnBK.",
   ".KnnnnnnnnnnnK..",
   "..KKKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_grimoire",
  "name": "Grimoire",
  "category": "scroll",
  "keywords": [
   "grimoire",
   "black book",
   "necrotic tome",
   "spellbook"
  ],
  "art": [
   "................",
   "..KKKKKKKKKKK...",
   ".KPPPPPPPPPPnK..",
   ".KPMnnnnnnnMnWK.",
   ".KPMnMMMMMMMnBbK",
   ".KPMnMhKKKKMnBbK",
   ".KPMnMKrrKKMhGbK",
   ".KPMnMPKbPKMGGbK",
   ".KPMnMKrrKKMnBbK",
   ".KPMnMKKKKKMnBbK",
   ".KPMnMMMMMMMnBbK",
   ".KPMnMMMMMMMnBbK",
   ".KPMnnnnnnnMnBK.",
   ".KnnnnnnnnnnnK..",
   "..KKKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_spell_tome",
  "name": "Spell Tome",
  "category": "scroll",
  "keywords": [
   "spell tome",
   "tome",
   "book of spells",
   "codex"
  ],
  "art": [
   "................",
   "..KKKKKKKKKKK...",
   ".KCCCCCCCCCCMK..",
   ".KCUMMMMMMMUMWK.",
   ".KCUMUUUUUUUMBbK",
   ".KCUMUhRRRRUMBbK",
   ".KCUMURhhRRUhGbK",
   ".KCUMURhbRRUGGbK",
   ".KCUMURRhRRUMBbK",
   ".KCUMURRRRRUMBbK",
   ".KCUMUUUUUUUMBbK",
   ".KCUMUUUUUUUMBbK",
   ".KCUMMMMMMMUMBK.",
   ".KMMMMMMMMMMMK..",
   "..KKKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_worn_map",
  "name": "Worn Map",
  "category": "scroll",
  "keywords": [
   "worn map",
   "map",
   "parchment map",
   "chart"
  ],
  "art": [
   "................",
   "...KKK...KKK....",
   "..KBBbKKKBBbK...",
   ".KBBBBBBbBBBBK..",
   ".KBBBBBBBBBBBK..",
   ".KBddBBBBddBBK..",
   ".KBBddBBBBdBBK..",
   ".KBBBddBBBBdBK..",
   ".KBBBBddBBdBBK..",
   ".KBBBBBrrdBBBK..",
   ".KBBBBBrrddBBK..",
   ".KBBBBBBBBBBBK..",
   "..KBBbKKKBBbK...",
   "...KKK.KbKKK....",
   "........K.......",
   "................"
  ]
 },
 {
  "id": "it_treasure_map",
  "name": "Treasure Map",
  "category": "scroll",
  "keywords": [
   "treasure map",
   "hidden map",
   "secret map"
  ],
  "art": [
   "................",
   "...KKKKKKKKK....",
   "..KbBBBBBBBBK...",
   ".KbbbBBBBBBBK...",
   ".KbbdBBBBBBBBK..",
   ".KBbBddBBBBBBK..",
   ".KBBBBdBBBBBBK..",
   ".KBBBBBddBBBBK..",
   ".KBBBBBBBddBBK..",
   "..KBBBBBBBBrK...",
   "..KBBBBBBBrrK...",
   "..KBBBBFFBrrK...",
   "..KBBBBBBBBBK...",
   "...KKKKKKKKK....",
   "................",
   "................"
  ]
 },
 {
  "id": "it_deed_ownership",
  "name": "Deed of Ownership",
  "category": "scroll",
  "keywords": [
   "deed of ownership",
   "deed",
   "title deed",
   "property deed"
  ],
  "art": [
   "................",
   "..KKKKKKKKKKKK..",
   ".KbBBBBBBBBBBBK.",
   ".KbBBBBBBBBBBBK.",
   ".KbBddkkkkkkBBK.",
   ".KbBdkkkkkkkBBK.",
   ".KbBBBBBBBBBBBK.",
   ".KbBkkkkkkkkBBK.",
   ".KbBkkkkkkkkBBK.",
   ".KbBBBBBBBBBBBK.",
   ".KbBkkkkkRrrBBK.",
   ".KbBBBBBBrrrrBK.",
   ".KbBBBBBBrrGrBK.",
   ".KbBBBBBBBrrBBK.",
   "..KKKKKKKKKKKK..",
   "................"
  ]
 },
 {
  "id": "it_contract_debt",
  "name": "Contract of Debt",
  "category": "scroll",
  "keywords": [
   "contract of debt",
   "contract",
   "promissory note",
   "debt note",
   "iou"
  ],
  "art": [
   "...KKKKKKKKKK...",
   "..KBBBBBBBBBBK..",
   "..KBBBBBBBBBBK..",
   "..KBBkkkkkkBBK..",
   "..KBBBBBBBBBBK..",
   "..KBBkkkkkkBBK..",
   "..KBBBBBBBBBBK..",
   "..KBBkkkkkkBBK..",
   "..KBBBBBBBBBBK..",
   "..KBBkkkkkrrBK..",
   "..KBBBBBBrWrrK..",
   "..KBBkkkkrrRrK..",
   "..KBBrrBBBrrBK..",
   "..KBBBBBBBBBBK..",
   "..KBBBBBBBBBBK..",
   "...KKKKKKKKKK..."
  ]
 },
 {
  "id": "it_rusty_key",
  "name": "Rusty Key",
  "category": "tool",
  "keywords": [
   "rusty key",
   "old key",
   "corroded key"
  ],
  "art": [
   "................",
   "..KKKK..........",
   ".KbbbbK.........",
   "KbbBbbbK........",
   "KbBKKbbKKKKK....",
   "KbbKKbbBbbbbK...",
   "KbbbbdbbdbbbK...",
   ".KbbbbKKKKBbK...",
   "..KKKK...KbbK...",
   ".........KbdK...",
   "..........KK....",
   "................",
   "................",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_iron_key",
  "name": "Iron Key",
  "category": "tool",
  "keywords": [
   "iron key",
   "key"
  ],
  "art": [
   "................",
   "..KKKK..........",
   ".KSSSSK.........",
   "KSSWSSSK........",
   "KSWKKSSKKKKK....",
   "KSSKKSSWSSSSK...",
   "KSSSSsSSsSSSK...",
   ".KSSSSKKKKWSK...",
   "..KKKK...KSSK...",
   ".........KSsK...",
   "..........KK....",
   "................",
   "................",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_skeleton_key",
  "name": "Skeleton Key",
  "category": "tool",
  "keywords": [
   "skeleton key",
   "master key",
   "ornate key",
   "pass key"
  ],
  "art": [
   "................",
   "..KKKK..........",
   ".KGGGGK.........",
   "KGGhGGGK........",
   "KGhKKGGKKKKKK...",
   "KGGKKGGhGGGGGK..",
   "KGGGGdGGdGGGGK..",
   ".KGGGGKKKKKhGK..",
   "..KKKK....KGGK..",
   "..........KGdK..",
   "...........KK...",
   "................",
   "................",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_lockpick_set",
  "name": "Lockpick Set",
  "category": "tool",
  "keywords": [
   "lockpick set",
   "lockpicks",
   "lock pick",
   "thieves tools",
   "picks"
  ],
  "art": [
   "................",
   "....K..K..K.....",
   "...KWKKWKKWK....",
   "...KSKKSKGSK....",
   "...KSKKSSKSK....",
   "...KSKKSKKSKK...",
   "..KkSKKSKKSKkK..",
   ".KbkSbbSbbSbkbK.",
   ".KNkSNNSNNSNkNK.",
   ".KNkSNNSNNSNkNK.",
   ".KNkSNNSNNSNkNK.",
   ".KNkSNNSNNSNkNK.",
   ".KnknnnnnnnnknK.",
   "..KkKKKKKKKKkK..",
   "...K........K...",
   "................"
  ]
 },
 {
  "id": "it_rope_coil",
  "name": "Rope Coil",
  "category": "tool",
  "keywords": [
   "rope coil",
   "rope",
   "hemp rope",
   "cord"
  ],
  "art": [
   "................",
   "................",
   "................",
   ".....KKKKKK.....",
   "....KNbnNbNK....",
   "...KnNbnbbNnK...",
   "..KbNnbkkbnNbK..",
   "..KNbbkkkkbbNK..",
   ".KNnnkkkkkknnNK.",
   "..KNbbkkkkbbNK..",
   "..KbNnbkkbNNbK..",
   "...KnNbbnbNNNK..",
   "....KNbNnbNNNNK.",
   ".....KKKKKKKNbK.",
   "............KK..",
   "................"
  ]
 },
 {
  "id": "it_grappling_hook",
  "name": "Grappling Hook",
  "category": "tool",
  "keywords": [
   "grappling hook",
   "grapnel",
   "climbing hook",
   "hook and rope"
  ],
  "art": [
   ".....KKKKKK.....",
   "....KWhHHHWK....",
   "...KWWHSSsWWK...",
   "...KSKKWsKKSK...",
   "..KSWKKbnKKWSK..",
   "..KSK.KbnK.KSK..",
   ".KsWK.KSSK.KWsK.",
   ".KSWK.KSSK.KWSK.",
   "..KSK.KSSK.KSK..",
   "..KsWKKSSKKWsK..",
   "...KSWSSSSWSK...",
   "....KKbbbbKK....",
   ".....KnNNnK.....",
   "......KNNK......",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_torch",
  "name": "Torch",
  "category": "tool",
  "keywords": [
   "torch",
   "lit torch",
   "firebrand"
  ],
  "art": [
   "........KKK.....",
   ".......KFFOK....",
   "......KFFfFK....",
   "......KFfYFK....",
   "......KOYffOK...",
   "......KFffFK....",
   "......KSffK.....",
   "......KHHsK.....",
   ".....KNNkK......",
   "....KNNNK.......",
   "....KNNK........",
   "...KNNNK........",
   "..KNNNK.........",
   ".KNNNK..........",
   ".KNnK...........",
   "..KK............"
  ]
 },
 {
  "id": "it_lantern",
  "name": "Lantern",
  "category": "tool",
  "keywords": [
   "lantern",
   "oil lamp",
   "storm lantern"
  ],
  "art": [
   "......KHHK......",
   ".....KHSSHK.....",
   "....KHHKKHHK....",
   ".....KHKKHK.....",
   ".....KKHHKK.....",
   "....KSSSSSSK....",
   "....KHHHHHHK....",
   "....KHFffFHK....",
   "....KSfOffHK....",
   "....KHffYfHK....",
   "....KHffWfHK....",
   "....KHFffFHK....",
   "...KHSSSSSSHK...",
   "...KsHHHHHHHK...",
   "....KKKKKKKK....",
   "................"
  ]
 },
 {
  "id": "it_wax_candle",
  "name": "Wax Candle",
  "category": "tool",
  "keywords": [
   "wax candle",
   "candle",
   "tallow candle"
  ],
  "art": [
   "......KFFK......",
   "......KYOK......",
   "......KYYK......",
   "......KYYK......",
   ".......KK.......",
   ".......KBK......",
   "......KBKK......",
   ".....KWBBWK.....",
   ".....KWBBBK.....",
   ".....KWBBBK.....",
   ".....KWBBBK.....",
   ".....KWBBBK.....",
   ".....KbbbbK.....",
   "....KHHHHHHK....",
   ".....KIIIIK.....",
   "......KKKK......"
  ]
 },
 {
  "id": "it_shovel",
  "name": "Shovel",
  "category": "tool",
  "keywords": [
   "shovel",
   "spade",
   "digging shovel"
  ],
  "art": [
   "...KKK..........",
   "..KSHHK.........",
   "..KHHHK.........",
   "...KNNK.........",
   "...KNNkK........",
   "....KNNNK.......",
   ".....KNNkK......",
   ".....KNNNKK.....",
   "......KNNNkK....",
   ".......KNNSSK...",
   ".......KSSWSWK..",
   ".......KSHHSSSK.",
   "........KSSHSSK.",
   "........KSHSHK..",
   ".........KSHK...",
   "..........KK...."
  ]
 },
 {
  "id": "it_pickaxe",
  "name": "Pickaxe",
  "category": "tool",
  "keywords": [
   "pickaxe",
   "pick axe",
   "mining pick",
   "pick"
  ],
  "art": [
   ".......KKKK.....",
   "....KKKHHHHKK...",
   "...KHHHWWHWWHK..",
   "..KHHWWNGKHHWHK.",
   ".KHHWHNNGKKKKK..",
   ".KHHHKNNK.......",
   ".KHHKKNbK.......",
   "..KK.KNNK.......",
   "....KNbNK.......",
   "....KNNK........",
   "....KNNK........",
   "....KNNK........",
   "...KNNNK........",
   "...KNNK.........",
   "...KNkK.........",
   "....KK.........."
  ]
 },
 {
  "id": "it_compass",
  "name": "Compass",
  "category": "tool",
  "keywords": [
   "compass",
   "brass compass",
   "wayfinder"
  ],
  "art": [
   ".......KK.......",
   "......KSHK......",
   ".....KKHHKK.....",
   "....KGGGGGGK....",
   "...KGddBBddGK...",
   "..KGhhBBWBBdGK..",
   ".KGdhBBrrBBBdGK.",
   ".KGdBBBrrBBBdGK.",
   ".KGdBBBRGBBBdGK.",
   ".KGdBBBRRBBBdGK.",
   ".KGdBBBBRBBBdGK.",
   "..KGdBBBBBBhhK..",
   "...KGddBSddGK...",
   "....KGGGGGGK....",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_gold_coin",
  "name": "Gold Coin",
  "category": "treasure",
  "keywords": [
   "gold coin",
   "gold piece",
   "coins",
   "gold",
   "gp",
   "money"
  ],
  "art": [
   "................",
   "......KKKK......",
   "....KKGGGGKK....",
   "...KGGGGGGGGK...",
   "...KGhhhhhhGK...",
   "..KGGhGGGGhGGK..",
   "..KGhGGGGGGhGK..",
   ".KdGhGGGdGGhGdK.",
   ".KdGhGGGdGGhGdK.",
   "..KGhGGGGGGhGK..",
   "..KGGhhGGhhGGK..",
   ".KddddddddddK...",
   "..KGhGGGGGGGK...",
   ".KdddddddddddK..",
   "..KKKKKKKKKKK...",
   "................"
  ]
 },
 {
  "id": "it_silver_coin",
  "name": "Silver Coin",
  "category": "treasure",
  "keywords": [
   "silver coin",
   "silver piece",
   "silver",
   "sp"
  ],
  "art": [
   "................",
   "......KKKK......",
   "....KKSSSSKK....",
   "...KSSSSSSSSK...",
   "...KSWWWWWWSK...",
   "..KSSWSSSSWSSK..",
   "..KSWSSSsSSWSK..",
   ".KsSWSSSWSSWSsK.",
   ".KsSWSSsWsSWSsK.",
   "..KSWSSSSSSWSK..",
   "..KSSWWSsWWSSK..",
   "...KSSSWWSSSK...",
   "....KsSSSSsK....",
   ".....KKssKK.....",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_copper_coin",
  "name": "Copper Coin",
  "category": "treasure",
  "keywords": [
   "copper coin",
   "copper piece",
   "copper",
   "cp",
   "coin"
  ],
  "art": [
   "................",
   "......KKKK......",
   "....KKFFFFKK....",
   "...KFFFFFFFFK...",
   "...KFOOOOOOFK...",
   "..KFFOFFFFOFFK..",
   "..KFOFFFdFFOFK..",
   ".KdFOFFFOFFOFdK.",
   ".KdFOFFdOdFOFdK.",
   "..KFOFFFFFFOFK..",
   "..KFFOOFdOOFFK..",
   "...KFFFOOFFFK...",
   "....KdFFFFdK....",
   ".....KKddKK.....",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_ruby_gem",
  "name": "Ruby Gem",
  "category": "treasure",
  "keywords": [
   "ruby gem",
   "ruby",
   "red gem",
   "red jewel"
  ],
  "art": [
   "................",
   ".......KK.......",
   ".....KKRRKK.....",
   "....KRRWWRRK....",
   "...KRRWWWWRRK...",
   "...KRWWWWWrRK...",
   "..KRrrrWWrrRRK..",
   "..KRRrrRRRrWRK..",
   "..KRRRRrRrRRRK..",
   "...KRrrKRrWRK...",
   "...KRRrrRrRK....",
   "....KRRrRRRK....",
   ".....KRrRRK.....",
   "......KRRK......",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_sapphire_gem",
  "name": "Sapphire Gem",
  "category": "treasure",
  "keywords": [
   "sapphire gem",
   "sapphire",
   "blue gem",
   "blue jewel"
  ],
  "art": [
   "................",
   ".......KK.......",
   ".....KKuuKK.....",
   "....KuuCCuuK....",
   "...KuuCCCCuuK...",
   "...KuCCCCCUuK...",
   "..KuUUUCCUUuuK..",
   "..KuuUUuuuUCuK..",
   "..KuuuuUuUuuuK..",
   "...KuUUKuUCuK...",
   "...KuuUUuUuK....",
   "....KuuUuuuK....",
   ".....KuUuuK.....",
   "......KuuK......",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_emerald_gem",
  "name": "Emerald Gem",
  "category": "treasure",
  "keywords": [
   "emerald gem",
   "emerald",
   "green gem",
   "green jewel"
  ],
  "art": [
   "................",
   ".......KK.......",
   ".....KKvvKK.....",
   "....KvvWWvvK....",
   "...KvvWWWWvvK...",
   "...KvWWWWWVvK...",
   "..KvVVVWWVVvvK..",
   "..KvvVVvvvVWvK..",
   "..KvvvvVvVvvvK..",
   "...KvVVKvVWvK...",
   "...KvvVVvVvK....",
   "....KvvVvvvK....",
   ".....KvVvvK.....",
   "......KvvK......",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_diamond",
  "name": "Diamond",
  "category": "treasure",
  "keywords": [
   "diamond",
   "white gem",
   "clear gem",
   "jewel"
  ],
  "art": [
   "................",
   ".......KK.......",
   ".....KKSSKK.....",
   "....KSSWWSSK....",
   "...KSSWWWWSSK...",
   "...KSWWWWWCSK...",
   "..KSCCCWWCCSSK..",
   "..KSSCCSSSCWSK..",
   "..KSSSSCsCSSSK..",
   "...KSCCKsCWSK...",
   "...KSSCCsCSK....",
   "....KSSCsSSK....",
   ".....KSCsSK.....",
   "......KSSK......",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_silver_ring",
  "name": "Silver Ring",
  "category": "treasure",
  "keywords": [
   "silver ring",
   "ring",
   "band of silver"
  ],
  "art": [
   "................",
   "................",
   "................",
   "......KKK.......",
   ".....KCCCKK.....",
   "....KCCWSCSK....",
   "...KSSCCCSSSK...",
   "...KSWKKKKSSK...",
   "...KSSK..KSSK...",
   "...KSSK..KSSK...",
   "...KSsK..KSSK...",
   "...KSSSKKSSSK...",
   "....KSSSSsSK....",
   ".....KKSSKK.....",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_signet_ring",
  "name": "Signet Ring",
  "category": "treasure",
  "keywords": [
   "signet ring",
   "gold ring",
   "seal ring",
   "noble ring"
  ],
  "art": [
   "................",
   "................",
   ".....KKKKKK.....",
   "....KGhGGGdK....",
   "....KGRRRRGK....",
   "....KGRhhRGK....",
   "....KGRhRRGK....",
   "...KGGGGGGGGK...",
   "...KGhKKKKGGK...",
   "...KGGK..KGGK...",
   "...KGGK..KGGK...",
   "...KGGKKKKGGK...",
   "...KGGGGGGGGK...",
   "....KKGGGGdK....",
   "......KKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_amulet",
  "name": "Amulet",
  "category": "treasure",
  "keywords": [
   "amulet",
   "pendant",
   "talisman",
   "necklace",
   "charm",
   "locket",
   "silver locket"
  ],
  "art": [
   "...K....K...K...",
   "..KGK..KhK.KGK..",
   "..KdGK..K.KGdK..",
   "...KdGK..KGdK...",
   "....KdGKKGdK....",
   ".....KdGGdK.....",
   ".....KKGGKK.....",
   "....KGGGGGGK....",
   "....KGPhPPGK....",
   "...KGGPrrPGGK...",
   "...KGGPWrPGGK...",
   "....KGPPPPGK....",
   "....KGGGGdGK....",
   ".....KKGGKK.....",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_gold_chalice",
  "name": "Gold Chalice",
  "category": "treasure",
  "keywords": [
   "gold chalice",
   "chalice",
   "goblet",
   "grail",
   "cup"
  ],
  "art": [
   "................",
   "....KKKKKKKK....",
   "...KhhhhhhhhK...",
   "...KhhGGGGGGK...",
   "...KGhGGGGGdK...",
   "...KGGGrRGGGK...",
   "...KGGGGGGGGK...",
   "....KGGGGGGK....",
   ".....KddddK.....",
   "......KGGK......",
   "......KGGK......",
   "......KGGK......",
   ".....KKGGdK.....",
   "....KGGhhGGK....",
   "...KddddddddK...",
   "....KKKKKKKK...."
  ]
 },
 {
  "id": "it_pearl_necklace",
  "name": "Pearl Necklace",
  "category": "treasure",
  "keywords": [
   "pearl necklace",
   "pearls",
   "necklace of pearl"
  ],
  "art": [
   "................",
   "..KK....K.......",
   ".KBWK..KGK......",
   ".KWBKK..K.......",
   "..KKBWK.........",
   "...KWBKK....KK..",
   "....KKBWKKKKBWK.",
   ".....KWBBWBWWBK.",
   "......KKWBWBKKbK",
   "........KKbKbKK.",
   "........K.K.K...",
   ".......KGK......",
   "......KGhGK.....",
   ".......KrK......",
   "........K.......",
   "................"
  ]
 },
 {
  "id": "it_cursed_idol",
  "name": "Cursed Idol",
  "category": "treasure",
  "keywords": [
   "cursed idol",
   "idol",
   "dark idol",
   "fetish",
   "statue"
  ],
  "art": [
   "................",
   "......KKKK......",
   "....KKIIIIKK....",
   "...KIIIIsIIIK...",
   "...KIIIsIIIIK...",
   "...KIIIIIIIIK...",
   "....KIHHHHIK....",
   "....KHIIIIHK....",
   "....KIrIIrIK....",
   "....KIIKKIIK....",
   "....KIIIIIIK....",
   "....KHHHHHHK....",
   "...KIIIIIIIIK...",
   "...KIIGIIGIIK...",
   "....KKKKKKKK....",
   "................"
  ]
 },
 {
  "id": "it_ancient_coin",
  "name": "Ancient Coin",
  "category": "treasure",
  "keywords": [
   "ancient coin",
   "old coin",
   "strange coin",
   "relic coin"
  ],
  "art": [
   "................",
   "......KKKK......",
   "....KKddddKK....",
   "...KddbbbbddK...",
   "..KdbbhhddbbdK..",
   "..KdbhddKddbdK..",
   ".KdbdhdKrKddbdK.",
   ".KdbddKdrdKdbdK.",
   ".KdbdddKdKddbdK.",
   ".KdbddddKdddbdK.",
   "..KdbdhKdKdbdK..",
   "..KdbbddKdbbdK..",
   "...KddbbbbddK...",
   "....KKddddKK....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_loaf_bread",
  "name": "Loaf of Bread",
  "category": "food",
  "keywords": [
   "loaf of bread",
   "bread",
   "loaf",
   "stale bread"
  ],
  "art": [
   "................",
   "................",
   ".......KKK......",
   "....KKKNNNKK....",
   "...KNNNbbbNNK...",
   "..KNNbNBbNbbNK..",
   "..KNbBBnbbnbbNK.",
   ".KNbbBbbNbbNbNK.",
   ".KNbbbbbbbbbkK..",
   ".KNNbbbbbbbNNNK.",
   "..KNNNNNNNNNKK..",
   "...KNNNNNNnK....",
   "....KKKKKKK.....",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_cheese_wheel",
  "name": "Cheese Wheel",
  "category": "food",
  "keywords": [
   "cheese wheel",
   "cheese",
   "wedge of cheese"
  ],
  "art": [
   "................",
   "................",
   ".......KK.......",
   "......KGGKK.....",
   ".....KGGWGGKK...",
   "....KGGhhhhGGK..",
   "...KGhhhhdhhhGK.",
   "..KhhdhhhdhGGGK.",
   ".KdGGdhhhGGGGGK.",
   ".KdddGGGGGGdddK.",
   ".KdddddGGdddddK.",
   "..KddddddddddK..",
   "...KKddddddKK...",
   ".....KKddKdK....",
   ".......KK.K.....",
   "................"
  ]
 },
 {
  "id": "it_red_apple",
  "name": "Red Apple",
  "category": "food",
  "keywords": [
   "red apple",
   "apple",
   "fruit"
  ],
  "art": [
   "................",
   "..........KK....",
   "........KKVVK...",
   "......KKNVvK....",
   ".....KrNNrK.....",
   "....KRRNNrrK....",
   "...KrrWNNrrrK...",
   "...KRrWrrrrrK...",
   "..KrrWrrrrrrrK..",
   "..KrrrrrrrrrrK..",
   "...KRrrrRrrrK...",
   "...KrrrrrrrrK...",
   "....KrrrrrRK....",
   ".....KrrrrK.....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_dried_meat",
  "name": "Dried Meat",
  "category": "food",
  "keywords": [
   "dried meat",
   "jerky",
   "meat",
   "ration",
   "salted meat"
  ],
  "art": [
   "................",
   ".......KKKK.....",
   "....KKKRRRRKK...",
   "...KRRRrrrRRRK..",
   "..KRRrrrrbrrRK..",
   ".KRRrbrbRrrbRRK.",
   ".KRRrrRrrRrrRRK.",
   ".KRRrrbrbrbRRK..",
   ".KRnrbrrrrRRRK..",
   ".KRRRrrbRRRRK...",
   "..KRnRRRRRRK....",
   "...KKKRRRKK.....",
   "......KKK.......",
   "................",
   "................",
   "................"
  ]
 },
 {
  "id": "it_waterskin",
  "name": "Waterskin",
  "category": "food",
  "keywords": [
   "waterskin",
   "water skin",
   "water flask",
   "canteen"
  ],
  "art": [
   "......KKKK......",
   ".....KddbdK.....",
   "......KnnK.KK...",
   "....KKKnGKKGnK..",
   "...KNNNNGNNnnK..",
   "...KNbbbbbNnnK..",
   "..KNdnWbbbbnnK..",
   "..KNbWnbbbbbNK..",
   "..KNbbdnbbbbNK..",
   "..KNbbbdnnbNNK..",
   "...KNbbbUCnNK...",
   "...KNNbbbdNnK...",
   "....KNNbbNdK....",
   ".....KKNNKK.....",
   ".......KK.......",
   "................"
  ]
 },
 {
  "id": "it_tankard_ale",
  "name": "Tankard of Ale",
  "category": "food",
  "keywords": [
   "tankard of ale",
   "tankard",
   "mug of ale",
   "ale",
   "beer",
   "mug"
  ],
  "art": [
   "................",
   "...........KK...",
   "...KKKKKKKKBWK..",
   "..KBWWWWWWWKK...",
   "...KBBBBBBBK....",
   "...KbNNNNNnKK...",
   "...KbHddddnHHK..",
   "...KbNNNNNnHHHK.",
   "...KbHddddnHHHK.",
   "...KbNNNNNnHHHK.",
   "..KbbHddddnHHK..",
   "...KnnnnnnnKK...",
   "....KnnnnnK.....",
   ".....KKKKK......",
   "................",
   "................"
  ]
 },
 {
  "id": "it_bottle_wine",
  "name": "Bottle of Wine",
  "category": "food",
  "keywords": [
   "bottle of wine",
   "wine",
   "wine bottle",
   "red wine"
  ],
  "art": [
   ".......KK.......",
   "......KdvK......",
   "......KvvK......",
   "......KvvK......",
   ".....KvvvvK.....",
   "....KvVVWVVK....",
   "....KvVVWVVK....",
   "....KvWBBBVK....",
   "....KvBkkBVK....",
   "....KvBdBBVK....",
   "....KRRRRRRK....",
   "....KRRRRRRK....",
   "....KRRRRrRK....",
   "....KRvvvvRK....",
   ".....KKKKKK.....",
   "................"
  ]
 },
 {
  "id": "it_healing_herbs",
  "name": "Healing Herbs",
  "category": "food",
  "keywords": [
   "healing herbs",
   "herbs",
   "herb bundle",
   "medicinal herbs",
   "sage",
   "mint"
  ],
  "art": [
   ".......KKK......",
   "......KVVVKKK...",
   "....KKKVWVVVVK..",
   "...KVVVWVVVWVK..",
   "...KVWVVVKVVVK..",
   "...KVVVKvKvVVVK.",
   "..KVVVvKvKvVWVK.",
   "..KVWVvKvvKVVVK.",
   "..KVVVVVvVVvvvK.",
   "..KvvvWVvVWvWvK.",
   "..KvWvVVvVVvvvK.",
   "..KvvvRrRRRKKK..",
   "...KKKKKGKK.....",
   ".......KvK......",
   ".......KvK......",
   "........K......."
  ]
 },
 {
  "id": "it_travelers_cloak",
  "name": "Traveler's Cloak",
  "category": "gear",
  "keywords": [
   "travelers cloak",
   "traveller cloak",
   "cloak",
   "hooded cloak",
   "mantle"
  ],
  "art": [
   ".......KK.......",
   "......KVVK......",
   ".....KVvVVK.....",
   "....KVVWWVVK....",
   "...KVVVVVVVVK...",
   "...KVvvvvvVVK...",
   "...KVvvvvvvVK...",
   "..KVVvvNNvvVVK..",
   "..KVVvvNdvvVVK..",
   "..KVvvvNdvvVVK..",
   "..KVVvvNNvvvvK..",
   ".KVVVvVNVVvvVVK.",
   ".KVVVVVKVVVVVVK.",
   "..KKVVK.KVkVKK..",
   "....KK...KKK....",
   "................"
  ]
 },
 {
  "id": "it_hooded_cloak",
  "name": "Hooded Cloak",
  "category": "gear",
  "keywords": [
   "hooded cloak",
   "dark cloak",
   "rogue cloak",
   "hood"
  ],
  "art": [
   ".......KK.......",
   "......KIIK......",
   ".....KIHHIK.....",
   "....KIKKKKIK....",
   "...KIIKHKHIK....",
   "...KIDKKKKIIK...",
   "...KIDKssKDIK...",
   "...KIDDKKDDIK...",
   "...KIHHHHHHIK...",
   "..KIIDDDGDDIK...",
   "..KIIDDDGDDIIK..",
   "..KIIDHIIDHIIK..",
   "..KIIIIKIIIIIK..",
   "...KIIK.KIIKK...",
   "....KK...KK.....",
   "................"
  ]
 },
 {
  "id": "it_leather_belt",
  "name": "Leather Belt",
  "category": "gear",
  "keywords": [
   "leather belt",
   "belt",
   "waist belt"
  ],
  "art": [
   "................",
   "................",
   "................",
   "......KKKKK.....",
   ".....KhhGGGK....",
   "..KKKKGGGGdKKK..",
   ".KbbbbhbhbdbbbK.",
   "KNbNNNGKhKdNNNnK",
   "KNNkNNGKhKdNkNnK",
   ".KnnnnGnhndnnnK.",
   "..KKKKdGGGdbNK..",
   "......KKKKKNkK..",
   "..........KNNK..",
   "..........KnkK..",
   "...........KnK..",
   "............K..."
  ]
 },
 {
  "id": "it_belt_pouch",
  "name": "Belt Pouch",
  "category": "gear",
  "keywords": [
   "belt pouch",
   "pouch",
   "coin purse",
   "purse",
   "bag",
   "sack",
   "small sack",
   "knapsack",
   "satchel"
  ],
  "art": [
   "................",
   "................",
   "................",
   ".......KK.......",
   "...KKKKnnKKKK...",
   "..KdnnnnnnnnnK..",
   "...KnNNNNnnKK...",
   "...KNnnnnnNNK...",
   "..KNkbbhGbbNK...",
   "..KNbbbbbbbnNK..",
   "..KNbbWbbbbbNK..",
   "..KNNbbbbbbNK...",
   "...KNNbbbNNNK...",
   "....KKNNNNKK....",
   "......KKKK......",
   "................"
  ]
 },
 {
  "id": "it_gloves",
  "name": "Leather Gloves",
  "category": "gear",
  "keywords": [
   "gloves",
   "leather gloves",
   "hand wraps",
   "gauntlets of leather"
  ],
  "art": [
   "................",
   ".....KK.KK......",
   "....KbNKbNKKK...",
   "..KKKbNKbNKbNK..",
   ".KbNKbNKbNKbNK..",
   ".KbNKbNKbNKbNK..",
   ".KbNKbNKbNKbNK..",
   ".KbbKbbKbbKbbK..",
   "KNbNNNNNNNNNbK..",
   "KNNnnnnnnnnnNK..",
   "KnNnnnnnnnnnNK..",
   ".KbbbbbbbbbbbK..",
   ".KnnknnhGnknnK..",
   "..KknnnGdnnkK...",
   "...KKKKKKKKK....",
   "................"
  ]
 },
 {
  "id": "it_bandage_roll",
  "name": "Bandage Roll",
  "category": "gear",
  "keywords": [
   "bandage roll",
   "bandage",
   "bandages",
   "linen strip",
   "dressing"
  ],
  "art": [
   "................",
   "................",
   "......KKKK......",
   "....KKBBBBKK....",
   "...KBBBWWBBBK...",
   "..KBBWWbbbWBBK..",
   "..KBWWWWbbbWBK..",
   "..KBbWWKKbWbBK..",
   "..KBbWbKKbWbBK..",
   "..KBrrbbbbbBBK..",
   "..KBrrbbbbWBBBK.",
   "...KBBBWWBBBBBK.",
   "....KKBBBBKKBBBK",
   "......KKKK..KBWK",
   ".............KK.",
   "................"
  ]
 },
 {
  "id": "it_bedroll",
  "name": "Bedroll",
  "category": "gear",
  "keywords": [
   "bedroll",
   "bed roll",
   "blanket roll",
   "sleeping roll"
  ],
  "art": [
   "................",
   "................",
   "................",
   "..KKKKKKKKKKKK..",
   ".KBBBbnBBBBNBNK.",
   ".KbvbbnbvbNWBBNK",
   ".KbVbNnbVbNBbBNK",
   ".KbvbhnbvbNBWBNK",
   ".KbvbGhbvbNBnKNK",
   ".KbVbNnbVbNBbBNK",
   ".KbvbNnbvbNBBBNK",
   ".KnnnNnnnnnNBNK.",
   ".KnnnnnnnnnKKK..",
   "..KkKKKKKkK.....",
   "...K.....K......",
   "................"
  ]
 },
 {
  "id": "it_tinderbox",
  "name": "Tinderbox",
  "category": "gear",
  "keywords": [
   "tinderbox",
   "tinder box",
   "flint and steel",
   "fire starter"
  ],
  "art": [
   ".............K..",
   ".........KKKKYK.",
   "........KSSfFK..",
   "........KOSSSK..",
   "......KKKKSSSWK.",
   "....KKhGdKKKSSK.",
   "...KsssssssKKK..",
   "..KSSSSSSSSSK...",
   "..KHHHHHHHHHK...",
   "..KHISIHHHHHK...",
   "..KHIGIHbHHHK...",
   "..KHHHHHHHHHK...",
   "..KIIIIIIIIIK...",
   "...KKKKKKKKK....",
   "................",
   "................"
  ]
 },
 {
  "id": "it_bloody_cloth",
  "name": "Bloody Cloth",
  "category": "quest",
  "keywords": [
   "bloody cloth",
   "bloodstained cloth",
   "torn cloth",
   "cloth scrap",
   "rag"
  ],
  "art": [
   "................",
   "......KKKK......",
   "...KKKBBbBK.....",
   "..KbBbbBBBBK....",
   "..KBbBBBBBBBK...",
   "..KbBBBBBBBBK...",
   "...KBBBBRrBBBK..",
   "..KKBBBRrRRBBK..",
   ".KbBBBBBRBrBBK..",
   ".KBbBBBRrRRBK...",
   "..KBBBBBRBBrK...",
   "...KKBRBKRRK....",
   ".....KBK.KK.....",
   "......K.........",
   "................",
   "................"
  ]
 },
 {
  "id": "it_wax_seal",
  "name": "Wax Seal",
  "category": "quest",
  "keywords": [
   "wax seal",
   "seal",
   "stamp",
   "broken seal",
   "signet seal"
  ],
  "art": [
   "................",
   ".......KK.......",
   ".....KKrrKK.....",
   "....KrRWRRrK....",
   "...KrRWrRRRrK...",
   "..KrRWWrRrRRrK..",
   "..KrRrrRRRrRrK..",
   "..KrRrrhhRrRrK..",
   "..KrRRrrRrRRrK..",
   "...KrRRrRRRRK...",
   "...KPrRRRRrK....",
   "..KPMPKrrPPK....",
   "..KPPK.KKKPMK...",
   "...KPK...KPK....",
   "....K.....K.....",
   "................"
  ]
 }
];
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function find(name, desc) {
    const n = norm(name), d = norm(desc), all = (n + ' ' + d).trim();
    if (!all) return null;
    let best = null, bestScore = 0;
    for (const it of items) {
      const iname = norm(it.name); let score = 0;
      if (n === iname) score += 100;
      else if (n.includes(iname) || iname.includes(n)) score += 40 + Math.min(20, iname.length);
      for (const kw of it.keywords || []) {
        const k = norm(kw); if (!k) continue;
        if (n === k) score += 60; else if (n.includes(k)) score += 18 + Math.min(12, k.length); else if (d.includes(k)) score += 5 + Math.min(6, k.length);
      }
      if (score > bestScore) { bestScore = score; best = it; }
    }
    if (best && bestScore >= 12) return best;
    return null;
  }
  window.EGItemIcons = { items, byId, colors, find, pixelSvg: function (id) {
    const it = byId[id] || byId['it_' + id]; if (!it) return '';
    const grid = it.art, w = grid[0].length, h = grid.length, paths = {};
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const col = colors[grid[y][x]]; if (!col) continue; (paths[col] = paths[col] || []).push('M' + x + ' ' + y + 'h1v1h-1z'); }
    const body = Object.entries(paths).map(([fill, ds]) => '<path fill="' + fill + '" d="' + ds.join('') + '"/>').join('');
    return '<svg class="px-art" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" shape-rendering="crispEdges" aria-hidden="true">' + body + '</svg>';
  } };
})();
