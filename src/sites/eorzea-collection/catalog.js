import { DICT_EC, dictGetRevision } from '../../core/data/dictionary.js';
import { dataGetIndex } from '../../core/data/data-manager.js';
import { isECSeriesLink } from '../../core/content-scope.js';
import { localScope, queryIn } from '../../core/dom.js';

export {
  ecAccessoryDisplayName, ecGearsetDisplayName, ecTitleRoots,
  resolveECGearsetSearch, suggestECGearsetsByZh, translateECGearsetNames,
};

// EC /gearsets 标题不是单件物品：按系列 + 职能合成，不能交给 resolveByName
// 的装备卡片链（否则找不到译名，还可能将套装链接改写到灰机物品页）。
// 系列译名取自 dict-ec.json，只有经确认的系列参与转换，未知名称保留英文。
// Gearsets 的英文标题不是单件物品名。只收录在 EC Gearsets 页面确认存在、
// 且译名可由国服物品表核验的系列；未知套装仍保留英文，避免猜译。
// 为避免把不存在的角色套装列为搜索候选，每个系列单独声明实际职能。
const EC_GEARSET_ROLES = ['Fending', 'Maiming', 'Striking', 'Scouting', 'Aiming', 'Casting', 'Healing'];
const EC_GEARSET_ROLE_SERIES = new Map([
  ['Phantom Vision', EC_GEARSET_ROLES],
  ["Vana'dielian", EC_GEARSET_ROLES],
  ['Praemagitek', EC_GEARSET_ROLES],
  ['Mistwake', EC_GEARSET_ROLES],
  ['Mistic Memory', EC_GEARSET_ROLES],
  ["War Cloud's", ['Fending', 'Maiming']],
  ["Prishe's", ['Striking']],
  ['Mayakov', ['Scouting', 'Aiming']],
  ['Orastery', ['Casting', 'Healing']],
  // Observed EC sorting results. Mixed-material sets use the name of their
  // principal body equipment, rather than requiring three matching prefixes.
  ["Cobalt Tungsten", ["Fending","Maiming"]],
  ["Sarcenet", ["Striking","Scouting","Aiming","Casting","Healing"]],
  ["Mountain Linen", ["Striking","Scouting","Aiming","Casting","Healing"]],
  ["Gargantuaskin", ["Striking"]],
  ["Thunderyards", ["Aiming","Scouting","Gathering"]],
  ["Loboskin", ["Gathering"]],
  ["Snow Cotton", ["Crafting"]],
  ["Lunar Envoy", EC_GEARSET_ROLES],
  ["Chondrite", ["Maiming"]],
  ["Ophiotauroskin", ["Aiming", "Casting", "Healing", "Scouting"]],
  ["Darkhempen", ["Casting", "Crafting", "Gathering", "Healing"]],
  ["Gajaskin", ["Aiming", "Fending", "Maiming", "Scouting", "Striking"]],
  ["Imperial", ["Aiming", "Casting", "Fending", "Healing"]],
  ["Snow Linen", ["Casting"]],
  ["Eden's Verse", EC_GEARSET_ROLES],
  ["Eden's Promise", EC_GEARSET_ROLES],
]);
const EC_GEARSET_SINGLE_SERIES = new Set([
  "Beastmaster's", "Beast Herder's", "Successor's", 'Yozakura', "Zero's Luminary",
  'Coronal', "Lord's", 'Onion',
  "Classical Dimachaerius's", "Classical Eques's", "Classical Hoplomachus's",
  "Classical Medicus's", "Classical Sagittarius's", "Classical Secutor's", "Classical Signifer's",
  "Isle Explorer's (Culottes)", "Isle Explorer's (Trousers)",
  "Isle Farmhand's (Cutoffs)", "Isle Farmhand's (Widebottoms)",
  "Makai Harbinger's", "Makai Harrower's", "Makai Vanbreaker's", "Makai Vanguard's",
  "Virtu Aoido's",
  "Bookwyrm's", "Harvester's", "Muzhik", "Therapeutes's",
  "Manganese Behemoth King", "Manganese Behemoth Queen",
  "Kumbhiraskin Rising Dragon", "Kumbhiraskin Falling Dragon",
  "Scarlet Black Griffin", "Scarlet White Griffin", "Scarlet Last Unicorn",
  "Viera Male",
  "Avalanche Leader's", "Avalanche Brawler's",
  "Cosmic Explorer's", 'Comfy Valentione', 'Cozy Valentione', 'Powersuit', 'Legend',
  "Cosmosuit", "Noct", "Astrum", "Gloam", "Auroral", "Evenstar", "Daystar",
  "Heavy Wolfram", "Cashmere Healing", "Protector's", "Shikaree's", "Magician's", "Manor War", "Manor Magic",
  "Wolfram", "Hussar's", "Fistfighter's", "Pilgrim's",
  "Light", "Fuma", "Ballad", "Crimson", "Royal",
  "Leisurewear (High-cut Knit Top)", "Leisurewear (High-cut Shirt)",
  'Tule', 'Torna', 'Carwen', 'Tradewinds', "Neo Citizen's",
  'Plain Hooded', 'Festival Hooded', 'Succubus Hooded', 'Oversized Plain Hooded',
  'Graffiti Neotunic', 'Festival Neotunic', "Aunt Tii's Neotunic",
  "Fallen's", "En Fortune-teller's", "Realm-roamer's", "Vibran Princess's",
  'Galatea', 'Fuath', 'Hope [F]', 'Hope [M]', "Gaffgarion's", "Ovelia's",
  "Ramza's", 'Star Captain', 'Star Pilot', 'Alternative', 'Maritime',
  'Alpha Wolf', 'Eagleclaw', 'Star Tech Crafting', 'Star Tech Gathering',
  'Hrothgar Female', "Painter's", 'Snakebite',
  'Woodland Warden (Breeches)', 'Woodland Warden (Skirt)',
  'Artful Afflatus', "Brand New Alisaie's", 'Cactuar Pajamas', 'Chocobo Pajamas',
  'Fat Cat (Halfslops)', 'Fat Cat (Shorts)', 'Natural Afflatus',
  'Plain Pajamas', 'Prestige Light', 'Prestige Shadow Fuma', 'Wake Doctor',
]);
// Only verified EC Hoodie variants; never combine unknown set names or fits.
const EC_GEARSET_HOODED_BASES = ['Plain Hooded', 'Festival Hooded', 'Succubus Hooded'];
const EC_GEARSET_HOODED_FITS = Object.freeze({
  'Form-fitting': '修身',
  'Oversized': '大码',
});
// 这些译名核对自 data/source/ff14-items.tsv（装备前缀或对应的 Attire/Armor 套装物品）。
// 仅用于 EC Gearsets 标题，不混入单件装备译名与通用 UI 词典。
const EC_GEARSET_NAME_EXTRAS = Object.freeze({
  // EC raid-tier titles use the verified official armor-family stems.
  "Eden's Verse": '伊甸之律', // Edenchoir bodies 29056–29092
  "Eden's Promise": '伊甸之晨', // Edenmorn bodies 32295–32331
  // EC live Gearsets catalogue, distinct from the same-named earring pages.
  "Avalanche Brawler's": '雪崩斗手套装', // Item 52589
  "Cosmic Explorer's": '宇宙探索者套装', // Both gender variants 52599/52603
  'Comfy Valentione': '舒心恋人套装', // Item 50715
  'Cozy Valentione': '温暖恋人套装', // Item 50714
  'Powersuit': '宇宙动力服套装', // Two pieces 50301/50302
  'Legend': '神话传令官套装', // Items 50252-50256
  // EC detail equipment lists cross-checked against official Item names.
  // These three observed pages have multiple items sharing the same official Chinese stem.
  'Coronal': '盛花套装', // Items 7534, 7536
  "Lord's": '领主套装', // Items 6704, 6709, 6715, 6721, 6727
  'Onion': '洋葱套装', // Items 2956, 3272, 3738, 3513, 3957
  // Titles without a formal package use descriptive equipment-family names.
  "Cosmosuit": '宇航服套装', // Item 48744
  "Noct": '宵光套装', // Item 7294
  "Astrum": '星光套装', // Item 7304
  "Gloam": '暮光套装', // Item 7310
  "Auroral": '曙光套装', // Item 7320
  "Evenstar": '昏光套装', // Item 7340
  "Daystar": '晨光套装', // Item 7330
  "Heavy Wolfram": '钨钢重甲套装', // Item 7481
  "Cashmere Healing": '羊绒治愈套装', // Item 7505
  "Protector's": '保护者套装', // Item 7444
  "Shikaree's": '狩猎者套装', // Item 7462
  "Magician's": '魔术师套装', // Item 7474
  "Manor War": '庄园战斗精英套装', // Item 31457
  "Manor Magic": '庄园魔法导师套装', // Item 31463
  // Actual EC catalogue titles and matching official equipment stems;
  // individual detail-page membership remains part of the live audit.
  "Wolfram": '钨钢套装', // Items 7486, 7487, 7488
  "Hussar's": '轻骑兵套装', // Items 7450, 7451, 7452
  "Fistfighter's": '拳法师套装', // Items 7456, 7457, 7458
  "Pilgrim's": '朝圣者套装', // Items 7468, 7469, 7470
  "Light": '光之套装', // Items 2955, 3271, 3737
  "Fuma": '风魔套装', // Items 2952, 3268, 3509
  "Ballad": '民谣套装', // Items 2953, 3269, 3510
  "Crimson": '深红套装', // Items 2957, 3273, 3514
  "Royal": '皇室套装', // Items 2954, 3270, 3511
  // The official packages include the variant in the complete Item name.
  "Leisurewear (High-cut Knit Top)": '运动休闲短罩衫套装', // Item 45570
  "Leisurewear (High-cut Shirt)": '运动休闲破烂罩衫套装', // Item 45569
  "Cobalt Tungsten": '钴钨', // Official body equipment names: 42167, 42172
  "Sarcenet": '薄绢', // Official body equipment names: 42177, 42187, 42182, 42197, 42192
  "Mountain Linen": '高山亚麻', // Official body equipment names: 42023, 42033, 42028, 42043, 42038
  // Newly observed two-piece gearsets; verified against official Item names.
  "Gargantuaskin": '卡冈图亚革', // Items 42485, 42487
  "Thunderyards": '落雷绢', // Items 42490, 42492, 42495, 42497, 43320, 43322
  // Gearset titles verified against the official Chinese Item names in Ixion.
  "Chondrite": '球粒陨石', // Item 34706, 34707
  "Ophiotauroskin": '蛇牛革', // Items 34716, 34719, 34721, 34726, 34729, 34731, 34734
  "Classical Dimachaerius's": '古典风格双剑斗士套装', // Items 35060–35064
  "Classical Eques's": '古典风格骑士套装', // Items 35045–35049
  "Classical Hoplomachus's": '古典风格剑斗士套装', // Items 35040–35044
  "Classical Medicus's": '古典风格医护兵套装', // Items 35065–35069
  "Classical Sagittarius's": '古典风格弓斗士套装', // Items 35055–35059
  "Classical Secutor's": '古典风格拳斗士套装', // Items 35050–35054
  "Classical Signifer's": '古典风格旗手套装', // Items 35070–35074
  "Isle Explorer's (Culottes)": '海岛探险者及膝裤组合', // Item 45482
  "Isle Explorer's (Trousers)": '海岛探险者软甲裤组合', // Item 45481
  "Isle Farmhand's (Cutoffs)": '海岛农场磨边短裤组合', // Item 45480
  "Isle Farmhand's (Widebottoms)": '海岛农场宽松裤组合', // Item 45479
  "Makai Harbinger's": '魔戒斗师·刃装束·阳', // Item 50504
  "Makai Harrower's": '魔戒斗师·刃装束·阴', // Item 50505
  "Makai Vanbreaker's": '魔戒军师装束·阴', // Item 50503
  "Makai Vanguard's": '魔戒军师装束·阳', // Item 50502
  "Virtu Aoido's": '美德叙诗套装', // EC spelling; official Item 45448 is Virtu Aoidos' Attire
  // Page 21-24 gearsets cross-checked against the official Item table.
  "Darkhempen": '黑麻', // Items 34126-34133, 35404-35412
  "Gajaskin": '伽迦象革', // Items 34101-34124
  "Imperial": '帝国', // Official Attire packages 51568-51574
  "Snow Linen": '雪亚麻', // Items 34431, 34433
  "Bookwyrm's": '书龙套装', // Items 36015-36019
  "Harvester's": '丰耕套装', // Items 36644-36648
  "Muzhik": '勇耕套装', // Items 36020-36024
  "Therapeutes's": '疗救套装', // Items 36650-36654
  "Manganese Behemoth King": '锰钢贝希摩斯王套装', // Items 34550-34554
  "Manganese Behemoth Queen": '锰钢贝希摩斯女王套装', // Items 34555-34559
  "Kumbhiraskin Rising Dragon": '金毗罗鳄革升龙套装', // Items 34560-34564
  "Kumbhiraskin Falling Dragon": '金毗罗鳄革堕龙套装', // Items 34570-34574
  "Scarlet Black Griffin": '绛红草布黑狮鹫套装', // Items 34580-34584
  "Scarlet White Griffin": '绛红草布白狮鹫套装', // Items 34575-34579
  "Scarlet Last Unicorn": '绛红草布最后的独角兽套装', // Items 34565-34569
  "Viera Male": '维埃拉男性套装', // Items 33943-33946
  // Additional titles recovered from the historical EC catalogue replay.
  'Loboskin': '银狼革', // Items 43290, 43291, 43293; Gathering family
  'Snow Cotton': '雪木棉', // Items 43285, 43287, 43289; Crafting family
  'Hrothgar Female': '硌狮服装套装【女】', // Item 50480; pieces 41790–41793
  "Painter's": '画家套装', // Items 43195–43199; coffer 43538
  'Snakebite': '蛇咬套装', // Items 43189–43193; coffer 43537
  'Woodland Warden (Breeches)': '林地守护者马裤装备套装', // Item 45539
  'Woodland Warden (Skirt)': '林地守护者短裙装备套装', // Item 45540
  // Additional titles recovered from the next historical EC replay batch.
  'Artful Afflatus': '灵感巧匠套装', // Items 39846–39850
  "Brand New Alisaie's": '新款阿莉塞服装套装', // Item 38688
  'Cactuar Pajamas': '仙人刺寝室套装', // Item 45519
  'Chocobo Pajamas': '陆行鸟寝室套装', // Item 45520
  'Fat Cat (Halfslops)': '猫小胖五分裤套装', // Item 45486
  'Fat Cat (Shorts)': '猫小胖短裤套装', // Item 45487
  'Natural Afflatus': '灵感大地套装', // Items 39851–39855
  'Plain Pajamas': '朴素寝室套装', // Item 45518
  'Prestige Light': '威望光之套装', // Item 45496
  'Prestige Shadow Fuma': '威望风魔装束·阴', // Item 45500
  'Wake Doctor': '守夜医套装', // Item 45484
  'Lunar Envoy': '月使', // Role variants: Fending through Healing
  'Graffiti Neotunic': '涂鸦新式文化衫套装', // Items 52433–52435
  'Festival Neotunic': '欢庆新式文化衫套装',
  "Aunt Tii's Neotunic": '缇姨塔可饼新式文化衫套装',
  'Mistwake': '雾迹',
  'Mistic Memory': '雾忆',
  "War Cloud's": '沃·克劳德',
  "Prishe's": '普利修',
  'Mayakov': '马雅科夫',
  'Orastery': '口之院',
  "Fallen's": '堕落套装',
  "En Fortune-teller's": '恩城预言师套装',
  "Realm-roamer's": '维度漫游者套装',
  "Vibran Princess's": '威布拉公主套装',
  'Galatea': '伽拉忒亚装备套装',
  'Fuath': '水妖装束',
  'Hope [F]': '希望套装【女】',
  'Hope [M]': '希望套装【男】',
  "Gaffgarion's": '加夫加利昂装备套装',
  "Ovelia's": '奥薇莉亚装备套装',
  "Ramza's": '拉姆萨装备套装',
  'Star Captain': '宇宙舰长套装',
  'Star Pilot': '宇宙驾驶员套装',
  'Alternative': '另类装备套装',
  'Maritime': '滨海套装',
  'Alpha Wolf': '头狼套装',
  'Eagleclaw': '雕爪套装',
  'Star Tech Crafting': '星际科技巧匠套装',
  'Star Tech Gathering': '星际科技大地套装',
});
// EC labels every /gearset page "Set", but some verified pages link to only
// one official item. Use that item's official name without a fabricated set suffix.
const EC_SINGLE_ITEM_GEARSETS = new Map([
  ['Inferno Jacket', '火神夹克衫'], // One wearable member, Item 17470
  ['Cloche', '花草帽'], // Item 7543
  ['Goblin', '哥布林兜帽'], // Item 7545
  ['Pelubill', '佩鲁佩鲁突骑帽'], // Item 44957
  ['Spriggan Cap', '魔石精兜帽'], // Item 7544
  ['Golden Tora Kabuto', '金漆猛虎武士盔'], // Item 32804
  ['Silver Tora Kabuto', '银漆猛虎武士盔'], // Item 32805
  ["Little Lady's Crown", '公主迷你王冠'], // Item 35857
  ['Street (Jacket)', '街头外套'], // Item 36831
  ['Street (Top)', '街头上装'], // Item 36827
  ['Excite-I-Mask', '惊奇眼罩'], // Item 35859
  ['Migratory Plume', '候鸟羽饰'], // Item 35858
  ['Northsea Coat', '北洋外套'], // Item 35851
  ['Red Ribbon', '红缎带'], // Item 35862
  ['Sharlayan Diadema', '萨雷安叶冠'], // Item 35860
  ['Thavnairian Ribbon', '萨维奈缎带'], // Item 35861
  ["Glossy Winner's", '闪亮胜者王冠'], // Item 41796
  ["Matte Winner's", '哑光胜者王冠'], // Item 41564
  ['Island Leaf', '海岛树叶头饰'], // Item 41585
  ['Minmisle', '海岛迷你礼帽'], // Item 41586
  ['Leafman Head', '草人头'], // Item 39629
  ['Blooming Eyeglasses', '彩花装饰眼镜'],
  ['Chicken Eyeglasses', '彩蛋小鸡眼镜'],
  ['Painted Eggy Eyeglasses', '装饰彩蛋眼镜'],
  ['Party Eggy Eyeglasses', '四颗彩蛋眼镜'],
  ['Slim Frame Eggy Eyeglasses', '窄框彩蛋眼镜'],
  ['Spriggan Eyeglasses', '魔石精眼镜'],
  ['Masha Neotunic', '大码马夏文化衫'],
  ['Narumi Neotunic', '大码鸣海文化衫'], // Item 50850
  ['Picot Neotunic', '大码皮科特文化衫'], // Item 50851
  ['Ulala Neotunic', '大码乌拉拉文化衫'], // Item 50848
  // Related Pieces lists the other fits separately; these are ordinary-fit items.
  ["Mica Neotunic", '亩鼠米卡文化衫'], // Item 48998
  ["Cactuar Neotunic", '仙人刺文化衫'], // Item 48997
  ["Chocobo Neotunic", '陆行鸟文化衫'], // Item 48996
  ["Moogle Neotunic", '莫古力文化衫'], // Item 48995
  ["Plain Neotunic", '纯色文化衫'], // Item 48994
  ["Sharlayan Prodigy's", '萨雷安神童装'], // Item 31418
  ['Red Champa Corsage', '红色大季花花环'], // Item 47212
  ['Blue Champa Corsage', '蓝色大季花花环'], // Item 47213
  ['Yellow Champa Corsage', '黄色大季花花环'], // Item 47214
  ['Green Champa Corsage', '绿色大季花花环'], // Item 47215
  ['Orange Champa Corsage', '橙色大季花花环'], // Item 47216
  ['Purple Champa Corsage', '紫色大季花花环'], // Item 47217
  ['White Champa Corsage', '白色大季花花环'], // Item 47218
  ['Black Champa Corsage', '黑色大季花花环'], // Item 47219
  ['Rainbow Champa Corsage', '混色大季花花环'], // Item 47222
]);
// Observed EC flower titles correspond to one actual Item, not an outfit.
// Do not generate names from flower/color fragments or create speculative EC
// search entries. Use the full native Item name; preserve official variants
// such as Tulip Corsage (腕带) and Rainbow (混色).
const EC_CORSAGE_COLOR_ZH = Object.freeze({
  Red: '红色', Blue: '蓝色', Yellow: '黄色', Green: '绿色', Orange: '橙色',
  Purple: '紫色', White: '白色', Black: '黑色', Rainbow: '混色',
});
function ecGearsetSingleItemZh(native) {
  const known = EC_SINGLE_ITEM_GEARSETS.get(native);
  if (known) return known;
  const color = /^(Red|Blue|Yellow|Green|Orange|Purple|White|Black|Rainbow) .{1,70} Corsage$/u.exec(native)?.[1];
  if (!color) return null;
  const zh = dataGetIndex('nameMap')?.[native];
  return typeof zh === 'string' && zh.startsWith(EC_CORSAGE_COLOR_ZH[color])
    && /(?:头花|花环|腕带)$/u.test(zh) ? zh : null;
}

// 分类后缀仅用于解析卡片同节点文本；不允许把来源名误识别为套装名。
const EC_GEARSET_SOURCES = [
  'Battle Content Gear', 'Other Content Gear', 'Grand Company Gear',
  'Seasonal Event Gear', 'Job Artifact Armor', 'Tomestones Exchange',
  'Scrips Exchange', 'Achievement Reward', 'Gold Saucer Prize',
  'Crafted Glamour', 'Crafted Sets', 'Dungeon Drop', 'Trial Drop',
  'Raid Gear', 'Token Exchange', 'Quest Reward', 'Mogstation Set',
  'Promotional Set', 'PVP Gear', 'Bought in Shop',
];

function ecGearsetSeriesZh(en) {
  return EC_GEARSET_NAME_EXTRAS[en] || DICT_EC[en] || null;
}

// EC Gearsets uses "Crafting/Gathering" as equipment roles; ordinary UI
// translation "Crafting → 制作" is not an official equipment-name suffix.
const EC_GEARSET_ITEM_ROLES = /^(.*?) of (Fending|Maiming|Striking|Scouting|Aiming|Casting|Healing|Crafting|Gathering)$/;
const EC_GEARSET_TITLE_ROLES = /^(.*?) (Fending|Maiming|Striking|Scouting|Aiming|Casting|Healing|Crafting|Gathering)$/;
const EC_GEARSET_NONCOMBAT_ROLE_ZH = Object.freeze({ Crafting: '巧匠', Gathering: '大地' });
function ecGearsetRoleZh(role) {
  return EC_GEARSET_NONCOMBAT_ROLE_ZH[role] || DICT_EC[role] || null;
}

// 自动推导仅使用 V3 已有的官方英中装备映射，不维护逐套名单：
// 如 3 件 Ceremonial ... of Scouting 同时映射至「仪仗游击...」，
// 则推断 Ceremonial Scouting → 仪仗游击套装。
// 依赖“多件独立装备 + 共同中文前缀 + 与英文职能一致”三重校验；
// 达不到阈值时保留原英文，防止猜造非官方的套装名称。
function ecGearsetCommonZhPrefix(names) {
  if (names.length < 3) return '';
  let prefix = names[0];
  for (const name of names.slice(1)) {
    while (prefix && !name.startsWith(prefix)) prefix = prefix.slice(0, -1);
    if (!prefix) break;
  }
  return prefix;
}

function ecGearsetAddInferredGroups(grouped, native, zh, englishPart, role) {
  const words = englishPart.split(' ');
  for (let n = 1; n < words.length && n <= 4; n++) {
    const title = words.slice(0, n).join(' ') + ' ' + role;
    if (!grouped.has(title)) grouped.set(title, new Map());
    grouped.get(title).set(native, zh);
  }
}

function ecGearsetInferredRow(native, items) {
  if (items.size < 3) return null;
  const names = [...new Set(items.values())];
  if (names.length < 3) return null;
  const prefix = ecGearsetCommonZhPrefix(names);
  const role = native.slice(native.lastIndexOf(' ') + 1);
  const roleZh = ecGearsetRoleZh(role);
  if (!roleZh || prefix.length < roleZh.length + 2 || !prefix.endsWith(roleZh)
      || prefix.length > 22) return null;
  return { native, zh: prefix + '套装' };
}

function inferECGearsetsFromItems(nameIndex) {
  const grouped = new Map();
  for (const [native, zh] of Object.entries(nameIndex || {})) {
    const hit = EC_GEARSET_ITEM_ROLES.exec(native);
    if (!hit || !/^[\u3400-\u9fff]/u.test(zh)) continue;
    const roleZh = ecGearsetRoleZh(hit[2]);
    if (!roleZh || !zh.includes(roleZh)) continue;
    ecGearsetAddInferredGroups(grouped, native, zh, hit[1], hit[2]);
  }
  const derived = [];
  for (const [native, items] of grouped) {
    const row = ecGearsetInferredRow(native, items);
    if (row) derived.push(row);
  }
  return derived;
}

// Game outfit packages use "Attire (Variant)" while EC shows "(Variant)"
// with the package type removed. Two distinct officially named variants of
// the same series give strong evidence for a shared native series search.
// Suggestions are site searches, never invented direct /gearset links.
function ecGearsetOfficialVariantRows(nameIndex) {
  const grouped = new Map();
  const pattern = /^(.+?) (?:Attire|Armor|Set|Outfit) (\([^()]{1,60}\)|\[[^\]]{1,40}\])$/;
  for (const [item, zh] of Object.entries(nameIndex || {})) {
    const match = pattern.exec(item);
    if (!match || !/[\u3400-\u9fff]/u.test(zh)
        || !/(?:套装|装束)$/u.test(zh)) continue;
    const native = match[1] + ' ' + match[2];
    if (!grouped.has(match[1])) grouped.set(match[1], new Map());
    grouped.get(match[1]).set(native, zh);
  }
  const rows = [];
  for (const variants of grouped.values()) {
    if (variants.size < 2) continue;
    for (const [native, zh] of variants) rows.push({ native, zh });
  }
  return rows;
}

// Official game outfit packages also cover standalone and single-variant
// sets. They do NOT prove the corresponding EC Gearset page exists, so rows
// from this broad catalogue are provisional search suggestions only.
// Never invent or navigate to a /gearset/<slug> link from these entries.
function ecGearsetOfficialOutfitRows(nameIndex) {
  const rows = [];
  const pattern = /^(.+?) (?:Attire|Armor)(?: (\([^()]{1,60}\)|\[[^\]]{1,40}\]))?$/;
  for (const [item, zh] of Object.entries(nameIndex || {})) {
    const match = pattern.exec(item);
    if (!match || !/[\u3400-\u9fff]/u.test(zh)
        || !/(?:套装|装束)$/u.test(zh)) continue;
    const native = match[1] + (match[2] ? ' ' + match[2] : '');
    rows.push({ native, zh, provisional: true });
  }
  return rows;
}

// Existing localized base + observed fit = descriptive label, not an
// invented official CN item name. Official outfit package always wins.
function ecGearsetHoodedVariantRows(nameIndex) {
  const rows = [];
  for (const base of EC_GEARSET_HOODED_BASES) {
    if (!EC_GEARSET_SINGLE_SERIES.has(base)) continue;
    const baseZh = ecGearsetSeriesZh(base);
    if (!baseZh?.endsWith('套装')) continue;
    for (const [fit, zhFit] of Object.entries(EC_GEARSET_HOODED_FITS)) {
      const native = fit + ' ' + base;
      const official = ecGearsetOfficialPackageZh(native, nameIndex);
      rows.push({
        native, zh: official || zhFit + baseZh,
        ...(official ? {} : { descriptive: true }),
      });
    }
  }
  return rows;
}

function ecGearsetRoleRows() {
  const rows = [];
  for (const [series, roles] of EC_GEARSET_ROLE_SERIES) {
    const zhSeries = ecGearsetSeriesZh(series);
    if (!zhSeries) continue;
    for (const role of roles) {
      const zhRole = ecGearsetRoleZh(role);
      if (zhRole) rows.push({ native: series + ' ' + role, zh: zhSeries + zhRole + '套装' });
    }
  }
  return rows;
}

function ecGearsetSingleSeriesRows(nameIndex) {
  const rows = [];
  for (const native of EC_GEARSET_SINGLE_SERIES) {
    const fallback = DICT_EC['gearset:' + native];
    const zh = fallback ? (ecGearsetOfficialPackageZh(native, nameIndex) || fallback) : ecGearsetSeriesZh(native);
    if (zh) rows.push({ native, zh });
  }
  return rows;
}

function ecGearsetSearchSingletonRows(seen) {
  const rows = [];
  // Index only observed single-item titles; generic fit prefixes are ambiguous.
  for (const native of [
    "Glossy Winner's", "Matte Winner's", "Island Leaf", "Minmisle", "Leafman Head",
    'Golden Tora Kabuto', 'Silver Tora Kabuto', "Little Lady's Crown",
    'Street (Jacket)', 'Street (Top)', 'Excite-I-Mask', 'Migratory Plume',
    'Northsea Coat', 'Red Ribbon', 'Sharlayan Diadema', 'Thavnairian Ribbon',
  ]) {
    const zh = EC_SINGLE_ITEM_GEARSETS.get(native);
    if (!zh || seen.has(native)) continue;
    rows.push({ native, zh });
    seen.add(native);
  }
  return rows;
}

function ecGearsetKnownRows(nameIndex) {
  const rows = [...ecGearsetRoleRows(), ...ecGearsetSingleSeriesRows(nameIndex)];
  const seen = new Set(rows.map(row => row.native));
  rows.push(...ecGearsetSearchSingletonRows(seen));
  for (const row of ecGearsetHoodedVariantRows(nameIndex)) {
    if (seen.has(row.native)) continue;
    rows.push(row);
    seen.add(row.native);
  }
  return rows;
}

function ecGearsetAppendInferredRows(rows, nameIndex) {
  if (!nameIndex) return;
  const seen = new Set(rows.map(row => row.native));
  // Truncating an item prefix can infer a second native title for a set we
  // already know (Phantom Fending vs. Phantom Vision Fending).
  const knownZh = new Set(rows.map(row => row.zh));
  const derived = [
    ...inferECGearsetsFromItems(nameIndex).filter(row => !knownZh.has(row.zh)),
    // An explicit EC title is the canonical search target when the official
    // Item table also exposes the same outfit under a package-name spelling.
    // Avoid duplicate candidates such as "Woodland Warden (Breeches)" and
    // "Woodland Warden's (Breeches)" for the same Chinese outfit.
    ...ecGearsetOfficialVariantRows(nameIndex).filter(row => !knownZh.has(row.zh)),
    ...ecGearsetOfficialOutfitRows(nameIndex).filter(row => !knownZh.has(row.zh)),
  ];
  for (const row of derived) {
    if (seen.has(row.native)) continue;
    rows.push(row);
    seen.add(row.native);
  }
}

// DOM 观察器可能频繁重扫，按词典修订号缓存，不在每次处理卡片时重建目录。
let _ecGearsetRows = null;
let _ecGearsetHadItemIndex = false;
let _ecGearsetRevision = -1;
function ecGearsetCatalog() {
  const revision = dictGetRevision();
  const nameIndex = dataGetIndex('nameMap');
  const hasItems = !!nameIndex;
  if (_ecGearsetRows && _ecGearsetRevision === revision && _ecGearsetHadItemIndex === hasItems) {
    return _ecGearsetRows;
  }
  const rows = ecGearsetKnownRows(nameIndex);
  ecGearsetAppendInferredRows(rows, nameIndex);
  _ecGearsetRows = rows;
  _ecGearsetRevision = revision;
  _ecGearsetHadItemIndex = hasItems;
  return rows;
}

function ecGearsetDescriptiveName(native) {
  // 站点的 Hempen <种族> <性别> 是服装搭配组合而非单条官方物品名。
  // 仅当页面确实出现该英文标题时，用固定语法生成【描述性】译名；
  // 不为未见过的种族变体创建搜索候选，也不宣称它是国服官方套装名。
  const match = /^Hempen (Au Ra|Hyur|Elezen|Miqo'te|Lalafell|Roegadyn|Viera|Hrothgar|Auri|Midlander|Highlander|Lalafellin) (Male|Female)$/.exec(native);
  if (!match) return null;
  const raceAliases = { Auri: 'Au Ra', Lalafellin: 'Lalafell' };
  const race = DICT_EC[raceAliases[match[1]] || match[1]];
  const gender = DICT_EC[match[2]];
  return race && gender ? race + gender + '贴身衣套装' : null;
}

// EC drops the item-type word from many official outfit items:
// "Wintertide Attire (Culottes)" -> displayed "Wintertide (Culottes)".
// Keep the parenthesized / bracketed variant exactly; the variant distinguishes
// genuinely different official sets such as Culottes vs Sheath Skirt.
// Only a real official item with an outfit-style Chinese name is accepted.
function ecGearsetOfficialPackageZh(native, nameIndex) {
  if (!nameIndex) return null;
  const match = /^(.+?) (\([^)]{1,60}\)|\[[^\]]{1,40}\])$/.exec(native);
  const base = match ? match[1] : native;
  const variant = match ? ' ' + match[2] : '';
  for (const type of [' Attire', ' Armor', ' Set', ' Outfit']) {
    const official = nameIndex[base + type + variant];
    if (official && /(?:套装|装束)$/u.test(official)) return official;
  }
  return null;
}

// A visible EC title is evidence that the set exists; official package
// lookups can translate it without adding speculative search suggestions.
function ecGearsetObservedTitleZh(native) {
  const singleItem = ecGearsetSingleItemZh(native);
  if (singleItem) return singleItem;
  const exact = DICT_EC[native];
  if (exact && /[\u3400-\u9fff]/u.test(exact)) return exact;
  const parts = EC_GEARSET_TITLE_ROLES.exec(native);
  if (parts) {
    const series = DICT_EC[parts[1]];
    const role = ecGearsetRoleZh(parts[2]);
    if (series && role && /[\u3400-\u9fff]/u.test(series)
        && !/(?:套装|装束)$/u.test(series)) return series + role + '套装';
  }
  const nameIndex = dataGetIndex('nameMap');
  const official = ecGearsetOfficialPackageZh(native, nameIndex);
  if (official) return official;
  // Some EC titles add possessive 's (Royal Seneschal's) while the
  // official game package omits it (Royal Seneschal Attire).
  if (native.endsWith("'s")) {
    const withoutPossessive = ecGearsetOfficialPackageZh(native.slice(0, -2), nameIndex);
    if (withoutPossessive) return withoutPossessive;
  }
  // The site may elide "Far" (Eastern Socialite's vs Far Eastern
  // Socialite's); only apply this to an already observed Gearsets title.
  if (native.startsWith('Eastern ')) {
    return ecGearsetOfficialPackageZh('Far ' + native, nameIndex);
  }
  return null;
}

function ecGearsetDisplayName(raw) {
  const text = String(raw || '').trim();
  if (!text || text.length > 110) return null;
  const source = EC_GEARSET_SOURCES.find(s => text.endsWith(' ' + s));
  const title = source ? text.slice(0, -(source.length + 1)) : text;
  const bare = title.endsWith(' Set') ? title.slice(0, -4) : title;
  const row = ecGearsetCatalog().find(r => r.native === bare);
  const zh = row?.zh || ecGearsetDescriptiveName(bare) || ecGearsetObservedTitleZh(bare);
  if (!zh) return null;
  const suffix = source ? ' ' + (DICT_EC[source] || source) : '';
  return zh + suffix;
}

// EC /accessories is a *series* catalogue, separate from /gearsets.
// Its titles omit the slot and often omit "Accessories" on the cards.
// Infer a shared game-localized series prefix from independent earrings,
// neckpieces, bracelets and rings rather than hardcoding every new release.
// Parse native names using strict slot classification rather than a single
// highly complex alternation regex (Sonar S5843). Unsupported roles are
// rejected before item names can contribute to a translated series.
const EC_ACCESSORY_ROLE_SUFFIXES = new Set([
  'Fending', 'Maiming', 'Striking', 'Scouting', 'Aiming', 'Casting',
  'Healing', 'Slaying', 'Crafting', 'Gathering', 'Blood', 'Magic',
]);
// Only strip prefixes confirmed by the game's localized stat-specific names.
const EC_ACCESSORY_STAT_PREFIX = Object.freeze({ Blood: '力之', Magic: '魔之' });
// These series have only one earring each; the inference threshold correctly
// rejects them. Use the confirmed localized item stems, not the attire names.
const EC_ACCESSORY_NAME_EXTRAS = new Map([
  ["Avalanche Leader's", '雪崩领导者'],
  ["Avalanche Brawler's", '雪崩斗手'],
]);

// Multiple earring forms count as ONE real slot, not separate accessories.
function ecAccessoryItemSlot(part) {
  if (/^(?:Earrings?|Ear Cuffs?|Ear Clips?)$/.test(part)) return 'ears';
  if (/^(?:Necklaces?|Chokers?|Collars?|Neckbands?|Necklets?)$/.test(part)) return 'neck';
  if (/^(?:Bracelets?|Wristlets?|Wristbands?|Armillae|Bangles?)$/.test(part)) return 'wrists';
  if (/^Rings?$/.test(part)) return 'rings';
  return null;
}

// EC sometimes reverses the order: "Ring of the Sea-folk".
function ecAccessoryItemDescriptor(native) {
  const pivot = native.indexOf(' of the ');
  if (pivot >= 0) {
    const slot = ecAccessoryItemSlot(native.slice(0, pivot));
    const series = native.slice(pivot + ' of the '.length);
    return slot && series.length >= 2 && series.length <= 80 ? { series, slot } : null;
  }
  const role = / of ([A-Za-z]+)$/.exec(native);
  if (role && !EC_ACCESSORY_ROLE_SUFFIXES.has(role[1])) return null;
  const bare = role ? native.slice(0, -role[0].length) : native;
  const words = bare.split(' ');
  const twoWordPart = words.slice(-2).join(' ');
  const part = ecAccessoryItemSlot(twoWordPart) ? twoWordPart : words.at(-1);
  const slot = ecAccessoryItemSlot(part);
  const series = bare.slice(0, -(part.length + 1));
  if (!slot || !series) return null;
  return { series, slot, stat: role?.[1] };
}

function ecAccessoryGroupEntry(groups, native, zh) {
  if (!/^[\u3400-\u9fff]/u.test(zh)) return;
  const item = ecAccessoryItemDescriptor(native);
  if (!item) return;
  const statPrefix = EC_ACCESSORY_STAT_PREFIX[item.stat];
  // "Occult Earrings of Blood" -> "力之新月魔耳饰":
  // only remove the stat label after it matches the official Chinese name.
  if (statPrefix && !zh.startsWith(statPrefix)) return;
  const localized = statPrefix ? zh.slice(statPrefix.length) : zh;
  let entries = groups.get(item.series);
  if (!entries) { entries = new Map(); groups.set(item.series, entries); }
  entries.set(native, { zh: localized, slot: item.slot });
}

function ecAccessoryGroupRow(native, entries) {
  if (entries.size < 3 || new Set([...entries.values()].map(x => x.slot)).size < 2) return null;
  const names = [...new Set([...entries.values()].map(x => x.zh))];
  const prefix = ecGearsetCommonZhPrefix(names);
  const roleEndings = ['御敌', '制敌', '强袭', '强攻', '游击', '精准', '咏咒', '治愈', '巧匠', '大地'];
  const role = roleEndings.find(x => prefix.endsWith(x));
  const base = role ? prefix.slice(0, -role.length) : prefix;
  if (base.length < 2 || base.length > 18 || /(?:套装|装束)$/u.test(base)) return null;
  return { native, zh: base };
}

function inferECAccessorySeriesFromItems(nameIndex) {
  const groups = new Map();
  for (const [native, zh] of Object.entries(nameIndex || {})) {
    ecAccessoryGroupEntry(groups, native, zh);
  }
  return [...groups].map(([native, entries]) => ecAccessoryGroupRow(native, entries))
    .filter(Boolean);
}

// Rare EC variant catalogues have only one physical slot but two independent
// officially translated stat versions. Translate an OBSERVED title only when
// both names demonstrate the same localized series stem. This produces a
// descriptive display label, never a new speculative accessory link.
function ecAccessoryDeepStatSeriesZh(native, nameIndex) {
  if (!nameIndex || !native.endsWith(' Deep')) return null;
  const base = native.slice(0, -5);
  const blood = /^超力之([\u3400-\u9fff]{2,18})戒指$/u.exec(nameIndex[base + ' Ring of Deep Blood'] || '');
  const magic = /^超魔之([\u3400-\u9fff]{2,18})戒指$/u.exec(nameIndex[base + ' Ring of Deep Magic'] || '');
  return blood?.[1] && blood[1] === magic?.[1] ? '超' + blood[1] : null;
}

let _ecAccessoryRows = null;
let _ecAccessoryRevision = -1;
let _ecAccessoryHasData = false;
function ecAccessorySeriesZh(native) {
  const confirmed = EC_ACCESSORY_NAME_EXTRAS.get(native);
  if (confirmed) return confirmed;
  // DICT_EC also contains UI labels like "Other" and "Browse All"; they
  // must never be mistaken for verified accessory series names.
  const verified = EC_GEARSET_SINGLE_SERIES.has(native) || EC_GEARSET_ROLE_SERIES.has(native);
  const known = verified ? ecGearsetSeriesZh(native) : null;
  if (known && /[\u3400-\u9fff]/u.test(known)) {
    return known.replace(/(?:装备)?(?:套装|装束)$/u, '') || known;
  }
  const revision = dictGetRevision();
  const nameIndex = dataGetIndex('nameMap');
  const hasData = !!nameIndex;
  if (!_ecAccessoryRows || revision !== _ecAccessoryRevision || hasData !== _ecAccessoryHasData) {
    _ecAccessoryRows = new Map(inferECAccessorySeriesFromItems(nameIndex)
      .map(row => [row.native, row.zh]));
    _ecAccessoryRevision = revision;
    _ecAccessoryHasData = hasData;
  }
  return _ecAccessoryRows.get(native) || ecAccessoryDeepStatSeriesZh(native, nameIndex);
}

function ecAccessoryDisplayName(raw) {
  const text = String(raw || '').trim();
  if (!text || text.length > 110) return null;
  const source = EC_GEARSET_SOURCES.find(value => text.endsWith(' ' + value));
  const title = source ? text.slice(0, -source.length - 1) : text;
  const native = title.endsWith(' Accessories') ? title.slice(0, -12) : title;
  const series = ecAccessorySeriesZh(native);
  if (!series) return null;
  return series + '饰品' + (source ? ' ' + (DICT_EC[source] || source) : '');
}

// 经 EC Gearsets 页面/套装详情页核验的搜索别名，不把单件装备译名
// 冒充套装标题。特别是「东方」对应多个套装，用英文公共关键词
// Eastern 搜索，不能随机选择一套或把它当成单一套装的正式译名。
const EC_GEARSET_SEARCH_ALIASES = Object.freeze([
  { native: "Loyal Housemaid's", zh: '女仆套装', terms: ['女仆', '女僕', '女佣', '女傭'] },
  { native: "Beastmaster's", zh: '兽王（兽主）套装', terms: ['兽王', '獸王'] },
  { native: 'Eastern', zh: '东方系列套装（全部）', terms: ['东方', '東方'] },
]);

function ecGearsetNormalizedZh(raw) {
  return String(raw || '').normalize('NFKC')
    .replace(/[\s·・.,，、'’"（）()[\]【】_-]/gu, '').toLowerCase();
}

function ecGearsetMatchesZh(query, multiword = false) {
  const key = ecGearsetNormalizedZh(query);
  if (key.length < 2 || !/[\u3400-\u9fff]/u.test(key)) return [];
  const terms = multiword ? String(query ?? '').normalize('NFKC').trim().split(/\s+/u)
    .map(ecGearsetNormalizedZh).filter(Boolean) : [key];
  const matchesName = name => {
    const text = ecGearsetNormalizedZh(name);
    return terms.every(term => text.includes(term));
  };
  const matching = ecGearsetCatalog().filter(row => matchesName(row.zh));
  // Stronger evidence always wins over provisional official game packages;
  // include alias matches before choosing the fallback candidate tier.
  const rows = matching.filter(row => !row.provisional);
  // 已核实的 EC 英文套装名/公共关键词，兼容用户实际输入的俗称与简繁体。
  // 去重使用英文原生名，避免常见别名与现有国服译名重复展示。
  for (const alias of EC_GEARSET_SEARCH_ALIASES) {
    const matches = [alias.zh, ...alias.terms].some(matchesName);
    if (matches && !rows.some(row => row.native === alias.native)) {
      rows.push({ native: alias.native, zh: alias.zh });
    }
  }
  return rows.length ? rows : matching.filter(row => row.provisional);
}

// 搜索实际发送的是英文子串：一个中文词若对应多个套装，应寻找所有
// 英文标题共同的「完整词序列」，而不是随机选一个套装或拼接单词碎片。
function ecGearsetCommonNative(rows) {
  if (!rows.length) return null;
  if (rows.length === 1) return rows[0].native;
  const tokens = rows[0].native.split(' ');
  let best = '';
  for (let len = tokens.length; len >= 1; len--) {
    for (let i = 0; i + len <= tokens.length; i++) {
      const candidate = tokens.slice(i, i + len).join(' ');
      const isCommon = rows.every(row => (' ' + row.native + ' ').includes(' ' + candidate + ' '));
      if (isCommon && candidate.length > best.length) best = candidate;
    }
  }
  return best || null;
}

function resolveECGearsetSearch(query) {
  if (/\s/u.test(String(query ?? '').trim())) {
    const names = new Set(suggestECGearsetsByZh(query).map(row => row.native));
    return names.size === 1 ? names.values().next().value : null;
  }
  return ecGearsetCommonNative(ecGearsetMatchesZh(query));
}

function suggestECGearsetsByZh(query) {
  const direct = ecGearsetMatchesZh(query);
  if (!/\s/u.test(String(query ?? '').trim())) return direct;
  const seen = new Set(direct.map(row => row.native));
  return direct.concat(ecGearsetMatchesZh(query, true).filter(row => {
    if (seen.has(row.native)) return false;
    seen.add(row.native);
    return true;
  }));
}

function ecGearsetApplyTitleSuffix(node, raw, title, zh, suffix, hasInlineSuffix, suffixNodes) {
  const splitSuffix = zh.endsWith(suffix) && !hasInlineSuffix;
  const bareTitle = title.endsWith(' Set') ? title.slice(0, -4) : title;
  const singleItem = suffix === '套装' && !!ecGearsetSingleItemZh(bareTitle);
  const next = raw.replace(title, splitSuffix ? zh.slice(0, -suffix.length) : zh);
  node.nodeValue = splitSuffix || singleItem ? next.trimEnd() : next;
  // Split H1 labels must contribute the suffix exactly once, including when
  // the title also contains an acquisition source (e.g. Dungeon Drop).
  // 官方套装名的性别变体可在「套装」后带【男】／【女】；
  // H1 的独立 Set 标记不能再次附加后缀。
  const hasVariantSuffix = suffix === '套装'
    && /(?:套装|装束)(?:【[^】]{1,16}】|（[^）]{1,16}）)(?:\s|$)/u.test(zh);
  const redundant = hasInlineSuffix || zh.endsWith('装束') || zh.includes(suffix + ' ')
    || hasVariantSuffix || singleItem;
  if (redundant) for (const trailing of suffixNodes) trailing.nodeValue = '';
}

function ecGearsetTranslateTitleNode(node, suffixNodes, type) {
  const raw = node.nodeValue || '';
  const zh = type === 'accessories' ? ecAccessoryDisplayName(raw) : ecGearsetDisplayName(raw);
  if (!zh) return;
  const title = raw.trim();
  const suffix = type === 'accessories' ? '饰品' : '套装';
  const hasInlineSuffix = type === 'accessories'
    ? title.endsWith(' Accessories') : title.endsWith(' Set');
  if (suffixNodes.length) {
    ecGearsetApplyTitleSuffix(node, raw, title, zh, suffix, hasInlineSuffix, suffixNodes);
  } else {
    node.nodeValue = raw.replace(title, zh);
  }
}

function ecGearsetTranslateTitleRoot(root, type = 'gearset') {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const suffixPattern = type === 'accessories' ? /^(?:Accessories|饰品)$/iu : /^(?:Set|套装)$/iu;
  const suffixNodes = nodes.filter(n => suffixPattern.test((n.nodeValue || '').trim()));
  for (const node of nodes) {
    if (!suffixNodes.includes(node)) ecGearsetTranslateTitleNode(node, suffixNodes, type);
  }
  // Preserve separate nested suffix styling and idempotence on repeated scans.
  if (root.tagName === 'H1') {
    const en = type === 'accessories' ? 'Accessories' : 'Set';
    const zh = type === 'accessories' ? '饰品' : '套装';
    for (const trailing of suffixNodes) {
      if (trailing.nodeValue?.trim() === en) trailing.nodeValue = trailing.nodeValue.replace(en, zh);
    }
  }
}

function ecTitleRoots(scope, selector) {
  const found = queryIn(scope, selector);
  // MutationObserver may provide only a nested span, not its containing h1/a.
  const parent = scope?.closest?.(selector);
  if (parent && !found.includes(parent)) found.unshift(parent);
  return found;
}

// Gearset link href is never touched; only the verified title text is changed.
function translateECGearsetNames(rootArg) {
  const scope = localScope(rootArg);
  for (const a of ecTitleRoots(scope, 'a[href*="/gearset/"]')) {
    if (isECSeriesLink(a)) ecGearsetTranslateTitleRoot(a);
  }
  for (const a of ecTitleRoots(scope, 'a[href*="/accessories/"]')) {
    if (isECSeriesLink(a)) ecGearsetTranslateTitleRoot(a, 'accessories');
  }
  const path = globalThis.location?.pathname || '';
  if (/^\/gearset\/[^/]+\/?$/.test(path)) {
    for (const h1 of ecTitleRoots(scope, 'h1')) ecGearsetTranslateTitleRoot(h1);
  } else if (/^\/accessories\/[^/]+\/?$/.test(path)) {
    for (const h1 of ecTitleRoots(scope, 'h1')) ecGearsetTranslateTitleRoot(h1, 'accessories');
  }
}
