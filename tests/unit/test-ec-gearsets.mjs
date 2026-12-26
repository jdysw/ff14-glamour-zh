// EC Gearsets 回归：仅翻译已知官方套装系列；中文部分词可转换为站内搜索关键词。
// 独立执行：node tests/unit/test-ec-gearsets.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isECSeriesLink } from '../../src/core/content-scope.js';
import { createChineseSearchController, findSearchInput } from '../../src/core/chinese-search.js';
import { createECSearchStrategy } from '../../src/sites/eorzea-collection-search.js';
import { DICT_EC } from '../../src/core/data/dictionary.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const source = fs.readFileSync(path.join(root, 'src/sites/eorzea-collection/catalog.js'), 'utf8');
const start = source.indexOf('const EC_GEARSET_ROLES =');
assert.ok(start >= 0, 'EC Gearsets 源区段必须存在');

const scope = { anchors: [], accessoryAnchors: [], headings: [] };
const doc = {
  createTreeWalker(element) {
    const nodes = element.nodes || (element.textNode ? [element.textNode] : []);
    let index = 0;
    return {
      currentNode: null,
      nextNode() {
        if (index >= nodes.length) return false;
        this.currentNode = nodes[index++];
        return true;
      },
    };
  },
};
function mockQuery(_root, selector) {
  if (!selector.startsWith('a[href')) return selector === 'h1' ? scope.headings : [];
  const anchors = selector.includes('/accessories/') ? scope.accessoryAnchors : scope.anchors;
  return anchors.map(anchor => Object.assign(anchor, {
    closest: query => query === 'a[href]' && anchor.href ? anchor : null,
    getAttribute: name => name === 'href' ? anchor.href ?? null : null,
  }));
}
let dictRevision = 0;
let itemIndex = Object.create(null);
const api = new Function('DICT_EC', 'dictGetRevision', 'dataGetIndex', 'document', 'NodeFilter', 'localScope', 'queryIn', 'isECSeriesLink', source.slice(start) +
  '\nreturn { ecGearsetDisplayName, ecAccessoryDisplayName, ecAccessoryDeepStatSeriesZh, inferECAccessorySeriesFromItems, resolveECGearsetSearch, suggestECGearsetsByZh, translateECGearsetNames, inferECGearsetsFromItems, ecGearsetOfficialOutfitRows };')(
  DICT_EC, () => dictRevision, () => Object.keys(itemIndex).length ? itemIndex : null,
  doc, { SHOW_TEXT: 4 }, node => node || scope, mockQuery, isECSeriesLink);

const tr = api.ecGearsetDisplayName;
assert.equal(tr('Phantom Vision Fending'), '幻境意象御敌套装');
for (const [role, zh] of [
  ['Fending', '御敌'], ['Maiming', '制敌'], ['Striking', '强袭'],
  ['Scouting', '游击'], ['Aiming', '精准'], ['Casting', '咏咒'], ['Healing', '治愈'],
]) {
  assert.equal(tr(`Eden's Verse ${role} Set`), `伊甸之律${zh}套装`);
  assert.equal(tr(`Eden's Promise ${role} Set`), `伊甸之晨${zh}套装`);
}
assert.equal(tr('Inferno Jacket Set'), '火神夹克衫');
// 直接使用实测 EC /gearset/ceremonial-scouting 中的国服物品英中配对，
 // 不提前把 Ceremonial 放进任何人工 Gearsets 白名单。
Object.assign(itemIndex, {
  'Ceremonial Longcap of Scouting': '仪仗游击护耳帽',
  'Ceremonial Vest of Scouting': '仪仗游击坎肩',
  'Ceremonial Armguards of Scouting': '仪仗游击护臂',
  'Ceremonial Culottes of Scouting': '仪仗游击宽松直筒裤',
  'Ceremonial Crakows of Scouting': '仪仗游击尖头靴',
  'Ceremonial Longcap of Maiming': '仪仗制敌护耳帽',
  'Ceremonial Corselet of Maiming': '仪仗制敌护甲',
  'Ceremonial Vambraces of Maiming': '仪仗制敌臂甲',
  'Ceremonial Hose of Maiming': '仪仗制敌骑兵裤',
  'Ceremonial Greaves of Maiming': '仪仗制敌胫甲',
  'Random Cap of Scouting': '无关游击头盔',
  'Random Coat of Scouting': '其他游击大衣',
  'Random Shoes of Scouting': '其它游击靴',
});
assert.equal(tr('Ceremonial Scouting'), '仪仗游击套装',
  '依 V3 物品中英对应自动生成未维护的套装标题');
assert.equal(tr('Ceremonial Maiming'), '仪仗制敌套装',
  '同系列不同职能单独从游戏物品推导');
assert.equal(tr('Ceremonial Scouting Set'), '仪仗游击套装', '兼容 EC 标题带 Set');
// A real EC gearset title may not belong to the enumerated catalogue, but an
// existing verified localized dictionary series can translate the observed title.
DICT_EC['Verified New Series'] = '核验新系列';
assert.equal(tr('Verified New Series Casting'), '核验新系列咏咒套装',
  '已出现的页面标题可按已有词典自动组词，不需要枚举每个系列');
assert.equal(api.suggestECGearsetsByZh('核验新系列').length, 0,
  '仅观测到的标题可安全兜底，但不能虚构对应站点搜索候选');
delete DICT_EC['Verified New Series'];
itemIndex['Verified Special Attire'] = '核验特殊装束';
assert.equal(tr('Verified Special'), '核验特殊装束',
  '可直接从国服套装物品名字获得译名，而无需维护人工清单');
delete itemIndex['Verified Special'];

assert.equal(tr('Hempen Viera Male'), '维埃拉族男性贴身衣套装',
  '未单独维护的种族内衣套装使用明确的描述性语法');
assert.equal(tr('Hempen Viera Male Set'), '维埃拉族男性贴身衣套装');
assert.equal(tr('Hempen Auri Male'), '敖龙族男性贴身衣套装',
  '站点使用 Auri 代替国服 Au Ra 时自动规范种族译名');
assert.equal(tr('Hempen Lalafellin Female'), '拉拉菲尔族女性贴身衣套装',
  'Lalafellin 实际 Gearset 标题应命中');

assert.equal(tr('Hempen Unknown Male'), null, '不推导不支持的种族/套装');

assert.equal(tr('Random Scouting'), null, '中文共同前缀不一致时不可自动造套装名');
assert.equal(api.resolveECGearsetSearch('仪仗游击'), 'Ceremonial Scouting',
  '自动推导的套装应进入相同的中文搜索引擎');
assert.ok(api.suggestECGearsetsByZh('仪仗制敌').some(r => r.native === 'Ceremonial Maiming'),
  '自动推导套装进入中文候选');

assert.equal(tr('Phantom Vision Fending Set'), '幻境意象御敌套装');
assert.equal(tr('Vana\u0027dielian Casting'), '瓦纳·迪尔咏咒套装');
assert.equal(tr('Praemagitek Healing'), '前魔导治愈套装');
assert.equal(tr('Beastmaster\u0027s'), '兽主套装');
assert.equal(tr('Yozakura'), '夜樱装束');
assert.equal(tr('Graffiti Neotunic'), '涂鸦新式文化衫套装');
assert.equal(tr("Avalanche Leader's"), '雪崩领导套装');
assert.equal(api.resolveECGearsetSearch('雪崩领导套装'), "Avalanche Leader's");
assert.ok(api.suggestECGearsetsByZh('雪崩领导套装').some(row => row.native === "Avalanche Leader's" && row.zh === '雪崩领导套装'));
assert.equal(tr("Avalanche Brawler's"), '雪崩斗手套装');
assert.equal(api.ecAccessoryDisplayName("Avalanche Leader's"), '雪崩领导者饰品');
// An EC Gearset with one item must not gain the same suffix as a real pack.
assert.equal(tr('Blooming Eyeglasses Set'), '彩花装饰眼镜');
for (const [native, zh] of [
  ['Cloche', '花草帽'],
  ['Goblin', '哥布林兜帽'],
  ['Pelubill', '佩鲁佩鲁突骑帽'],
  ['Spriggan Cap', '魔石精兜帽'],
  ["Glossy Winner's", '闪亮胜者王冠'],
  ["Matte Winner's", '哑光胜者王冠'],
  ['Island Leaf', '海岛树叶头饰'],
  ['Minmisle', '海岛迷你礼帽'],
  ['Leafman Head', '草人头'],
]) {
  assert.equal(tr(native), zh, native + ' 使用官方单件物品名称');
  assert.equal(tr(native + ' Set'), zh, native + ' 不添加虚构的套装后缀');
}
for (const [native, zh] of [
  ["Glossy Winner's", '闪亮胜者王冠'],
  ["Matte Winner's", '哑光胜者王冠'],
  ['Island Leaf', '海岛树叶头饰'],
  ['Minmisle', '海岛迷你礼帽'],
  ['Leafman Head', '草人头'],
]) {
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 单件装备也应可通过中文检索');
}
for (const [native, zh] of [
  ['Coronal', '盛花套装'],
  ["Lord's", '领主套装'],
  ['Onion', '洋葱套装'],
]) {
  assert.equal(tr(native), zh, native + ' 依据多件装备的官方名称前缀翻译');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
assert.equal(tr('Chicken Eyeglasses Seasonal Event Gear'), '彩蛋小鸡眼镜 季节活动装备');
assert.equal(tr('Masha Neotunic'), '大码马夏文化衫');
for (const [title, zh] of [["Cosmic Explorer's","宇宙探索者套装"],["Comfy Valentione","舒心恋人套装"],["Cozy Valentione","温暖恋人套装"],["Powersuit","宇宙动力服套装"],["Narumi Neotunic","大码鸣海文化衫"],["Picot Neotunic","大码皮科特文化衫"],["Ulala Neotunic","大码乌拉拉文化衫"]]) {
  assert.equal(tr(title), zh);
  assert.equal(tr(title + ' Set'), zh);
  assert.equal(tr(title + ' Seasonal Event Gear'), zh + ' 季节活动装备');
}
assert.equal(tr('Legend'), '神话传令官套装');
// Seen in actual unfiltered /gearsets or filtered catalogue results.
for (const [native, zh] of [["Wolfram","钨钢套装"],["Hussar's","轻骑兵套装"],["Fistfighter's","拳法师套装"],["Pilgrim's","朝圣者套装"],["Light","光之套装"],["Fuma","风魔套装"],["Ballad","民谣套装"],["Crimson","深红套装"],["Royal","皇室套装"],["Leisurewear (High-cut Knit Top)","运动休闲短罩衫套装"],["Leisurewear (High-cut Shirt)","运动休闲破烂罩衫套装"],["Cobalt Tungsten Fending","钴钨御敌套装"],["Cobalt Tungsten Maiming","钴钨制敌套装"],["Sarcenet Striking","薄绢强袭套装"],["Sarcenet Scouting","薄绢游击套装"],["Sarcenet Aiming","薄绢精准套装"],["Sarcenet Casting","薄绢咏咒套装"],["Sarcenet Healing","薄绢治愈套装"],["Mountain Linen Striking","高山亚麻强袭套装"],["Mountain Linen Scouting","高山亚麻游击套装"],["Mountain Linen Aiming","高山亚麻精准套装"],["Mountain Linen Casting","高山亚麻咏咒套装"],["Mountain Linen Healing","高山亚麻治愈套装"]]) {
  assert.equal(tr(native), zh);
  assert.equal(tr(native + ' Set'), zh);
}
assert.equal(tr('Cobalt Tungsten Casting'), null, 'do not manufacture unobserved mixed-material role variants');
for (const [native, zh] of [
  ['Gargantuaskin Striking', '卡冈图亚革强袭套装'],
  ['Thunderyards Aiming', '落雷绢精准套装'],
  ['Thunderyards Scouting', '落雷绢游击套装'],
  ['Thunderyards Gathering', '落雷绢大地套装'],
]) {
  assert.equal(tr(native), zh, native + ' 使用官方装备名称前缀');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
}
assert.equal(tr('Gargantuaskin Fending'), null, '不虚构未观察的卡冈图亚革职能');
assert.equal(tr('Thunderyards Fending'), null, '不虚构未观察的落雷绢职能');
for (const [native, zh] of [
  ['Chondrite Maiming', '球粒陨石制敌套装'],
  ['Ophiotauroskin Aiming', '蛇牛革精准套装'],
  ['Ophiotauroskin Casting', '蛇牛革咏咒套装'],
  ['Ophiotauroskin Healing', '蛇牛革治愈套装'],
  ['Ophiotauroskin Scouting', '蛇牛革游击套装'],
]) {
  assert.equal(tr(native), zh, native + ' 按官方装备前缀和职能翻译');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [native, zh] of [
  ["Classical Dimachaerius's", '古典风格双剑斗士套装'],
  ["Classical Eques's", '古典风格骑士套装'],
  ["Classical Hoplomachus's", '古典风格剑斗士套装'],
  ["Classical Medicus's", '古典风格医护兵套装'],
  ["Classical Sagittarius's", '古典风格弓斗士套装'],
  ["Classical Secutor's", '古典风格拳斗士套装'],
  ["Classical Signifer's", '古典风格旗手套装'],
  ["Isle Explorer's (Culottes)", '海岛探险者及膝裤组合'],
  ["Isle Explorer's (Trousers)", '海岛探险者软甲裤组合'],
  ["Isle Farmhand's (Cutoffs)", '海岛农场磨边短裤组合'],
  ["Isle Farmhand's (Widebottoms)", '海岛农场宽松裤组合'],
  ["Makai Harbinger's", '魔戒斗师·刃装束·阳'],
  ["Makai Harrower's", '魔戒斗师·刃装束·阴'],
  ["Makai Vanbreaker's", '魔戒军师装束·阴'],
  ["Makai Vanguard's", '魔戒军师装束·阳'],
  ["Virtu Aoido's", '美德叙诗套装'],
]) {
  assert.equal(tr(native), zh, native + ' 使用官方 Item 名称');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [native, zh] of [
  ["Bookwyrm's", '书龙套装'],
  ["Harvester's", '丰耕套装'],
  ['Muzhik', '勇耕套装'],
  ["Therapeutes's", '疗救套装'],
  ['Manganese Behemoth King', '锰钢贝希摩斯王套装'],
  ['Manganese Behemoth Queen', '锰钢贝希摩斯女王套装'],
  ['Kumbhiraskin Rising Dragon', '金毗罗鳄革升龙套装'],
  ['Kumbhiraskin Falling Dragon', '金毗罗鳄革堕龙套装'],
  ['Scarlet Black Griffin', '绛红草布黑狮鹫套装'],
  ['Scarlet White Griffin', '绛红草布白狮鹫套装'],
  ['Scarlet Last Unicorn', '绛红草布最后的独角兽套装'],
  ['Viera Male', '维埃拉男性套装'],
]) {
  assert.equal(tr(native), zh, native + ' 按官方 Item 组成翻译');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [native, zh] of [
  ['Excite-I-Mask', '惊奇眼罩'],
  ['Migratory Plume', '候鸟羽饰'],
  ['Northsea Coat', '北洋外套'],
  ['Red Ribbon', '红缎带'],
  ['Sharlayan Diadema', '萨雷安叶冠'],
  ['Thavnairian Ribbon', '萨维奈缎带'],
]) {
  assert.equal(tr(native), zh, native + ' 使用官方单件物品名称');
  assert.equal(tr(native + ' Set'), zh, native + ' 不添加虚构的套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文单件名称检索');
}
for (const [native, zh] of [
  ['Golden Tora Kabuto', '金漆猛虎武士盔'],
  ['Silver Tora Kabuto', '银漆猛虎武士盔'],
  ["Little Lady's Crown", '公主迷你王冠'],
  ['Street (Jacket)', '街头外套'],
  ['Street (Top)', '街头上装'],
]) {
  assert.equal(tr(native), zh, native + ' 使用官方单件物品名称');
  assert.equal(tr(native + ' Set'), zh, native + ' 不添加虚构的套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文单件名称检索');
}
for (const [native, zh] of [
  ['Darkhempen Casting', '黑麻咏咒套装'],
  ['Darkhempen Crafting', '黑麻巧匠套装'],
  ['Darkhempen Gathering', '黑麻大地套装'],
  ['Darkhempen Healing', '黑麻治愈套装'],
  ['Gajaskin Aiming', '伽迦象革精准套装'],
  ['Gajaskin Fending', '伽迦象革御敌套装'],
  ['Gajaskin Maiming', '伽迦象革制敌套装'],
  ['Gajaskin Scouting', '伽迦象革游击套装'],
  ['Gajaskin Striking', '伽迦象革强袭套装'],
  ['Imperial Aiming', '帝国精准套装'],
  ['Imperial Casting', '帝国咏咒套装'],
  ['Imperial Fending', '帝国御敌套装'],
  ['Imperial Healing', '帝国治愈套装'],
  ['Snow Linen Casting', '雪亚麻咏咒套装'],
]) {
  assert.equal(tr(native), zh, native + ' 按官方 Item 名称前缀和职能翻译');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [role, zhRole] of Object.entries({
  Fending: '御敌', Maiming: '制敌', Striking: '强袭', Scouting: '游击',
  Aiming: '精准', Casting: '咏咒', Healing: '治愈',
})) {
  const native = 'Lunar Envoy ' + role;
  const zh = '月使' + zhRole + '套装';
  assert.equal(tr(native), zh, native + ' 按官方物品前缀与职能翻译');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [native, zh] of [
  ['Hrothgar Female', '硌狮服装套装【女】'],
  ['Loboskin Gathering', '银狼革大地套装'],
  ['Snow Cotton Crafting', '雪木棉巧匠套装'],
  ["Painter's", '画家套装'],
  ['Snakebite', '蛇咬套装'],
  ['Woodland Warden (Breeches)', '林地守护者马裤装备套装'],
  ['Woodland Warden (Skirt)', '林地守护者短裙装备套装'],
  ['Artful Afflatus', '灵感巧匠套装'],
  ["Brand New Alisaie's", '新款阿莉塞服装套装'],
  ['Cactuar Pajamas', '仙人刺寝室套装'],
  ['Chocobo Pajamas', '陆行鸟寝室套装'],
  ['Fat Cat (Halfslops)', '猫小胖五分裤套装'],
  ['Fat Cat (Shorts)', '猫小胖短裤套装'],
  ['Natural Afflatus', '灵感大地套装'],
  ['Plain Pajamas', '朴素寝室套装'],
  ['Prestige Light', '威望光之套装'],
  ['Prestige Shadow Fuma', '威望风魔装束·阴'],
  ['Wake Doctor', '守夜医套装'],
]) {
  assert.equal(tr(native), zh, native + ' 应使用已核实的官方装备名称');
  assert.equal(tr(native + ' Set'), zh, native + ' 不重复添加套装后缀');
  assert.ok(api.suggestECGearsetsByZh(zh).some(row => row.native === native),
    native + ' 应可通过中文套装名检索');
}
for (const [native, zh] of [["Cosmosuit","宇航服套装"],["Noct","宵光套装"],["Astrum","星光套装"],["Gloam","暮光套装"],["Auroral","曙光套装"],["Evenstar","昏光套装"],["Daystar","晨光套装"],["Heavy Wolfram","钨钢重甲套装"],["Cashmere Healing","羊绒治愈套装"],["Protector's","保护者套装"],["Shikaree's","狩猎者套装"],["Magician's","魔术师套装"],["Manor War","庄园战斗精英套装"],["Manor Magic","庄园魔法导师套装"],["Mica Neotunic","亩鼠米卡文化衫"],["Cactuar Neotunic","仙人刺文化衫"],["Chocobo Neotunic","陆行鸟文化衫"],["Moogle Neotunic","莫古力文化衫"],["Plain Neotunic","纯色文化衫"],["Sharlayan Prodigy's","萨雷安神童装"]]) {
  assert.equal(tr(native), zh);
  assert.equal(tr(native + ' Set'), zh);
}
for (const [title, zh] of [["Red Champa Corsage","红色大季花花环"],["Blue Champa Corsage","蓝色大季花花环"],["Yellow Champa Corsage","黄色大季花花环"],["Green Champa Corsage","绿色大季花花环"],["Orange Champa Corsage","橙色大季花花环"],["Purple Champa Corsage","紫色大季花花环"],["White Champa Corsage","白色大季花花环"],["Black Champa Corsage","黑色大季花花环"],["Rainbow Champa Corsage","混色大季花花环"]]) {
  assert.equal(tr(title), zh);
  assert.equal(tr(title + ' Set'), zh);
  assert.equal(tr(title + ' Crafted Glamour'), zh + ' 制作幻化');
}
assert.equal(tr("Aunt Tii's Neotunic Set"), '缇姨塔可饼新式文化衫套装');
assert.equal(tr('Unverified Eyeglasses'), null);
assert.equal(tr('Plain Hooded'), '素色卫衣套装');
// Regress all 3 verified Hoodie base models with standard/oversized/form-fitting
// fit, instead of hardcoding one user-reported untranslated heading.
for (const [native, expected] of [["Form-fitting Plain Hooded","修身素色卫衣套装"],["Form-fitting Festival Hooded","修身欢庆卫衣套装"],["Form-fitting Succubus Hooded","修身梦魔卫衣套装"],["Oversized Plain Hooded","大码素色卫衣套装"],["Oversized Festival Hooded","大码欢庆卫衣套装"],["Oversized Succubus Hooded","大码梦魔卫衣套装"],["Plain Hooded","素色卫衣套装"],["Festival Hooded","欢庆卫衣套装"],["Succubus Hooded","梦魔卫衣套装"]]) {
  assert.equal(tr(native), expected, '卫衣套装标题：' + native);
  assert.equal(tr(native + ' Set'), expected, '卫衣详情标题 Set：' + native);
  assert.equal(tr(native + ' Crafted Glamour'), expected + ' 制作幻化',
    '卫衣目录包含来源标签：' + native);
  assert.equal(api.resolveECGearsetSearch(expected), native,
    '完整中文套装名搜索命中真实 EC 英文标题：' + native);
  assert.ok(api.suggestECGearsetsByZh(expected).some(row => row.native === native && row.zh === expected),
    '中文搜索候选涵盖：' + native);
}
assert.equal(api.resolveECGearsetSearch('修身'), 'Form-fitting',
  '修身型号的共同英文前缀支持系列搜索');
assert.equal(api.resolveECGearsetSearch('大码'), 'Oversized',
  '大码型号的共同英文前缀支持系列搜索');
assert.equal(tr('Form-fitting Unverified Hooded'), null, '不能虚构未经核实的卫衣系列');
assert.equal(tr('Super-Oversized Plain Hooded'), null, '不能虚构未知版型');
assert.equal(tr('Form-fitting Plain Hooded Jacket'), null, '普通装备不得误判为套装');

assert.equal(tr('Phantom Vision Fending Battle Content Gear'), '幻境意象御敌套装 战斗内容装备');
// 缓存须随运行时词典修订而失效，而不是永久锁死首批译名。
const oldSeries = DICT_EC['Phantom Vision'];
DICT_EC['Phantom Vision'] = '临时测试译名';
dictRevision++;
assert.equal(tr('Phantom Vision Fending'), '临时测试译名御敌套装');
DICT_EC['Phantom Vision'] = oldSeries;
dictRevision++;
assert.equal(tr('Phantom Vision Fending'), '幻境意象御敌套装');
assert.equal(tr('An Unknown Personal Gearset'), null, '不臆造未收录套装名');
assert.equal(tr('Mistwake Fending Dungeon Drop'), '雾迹御敌套装 副本掉落');
assert.equal(tr('Mistic Memory Healing Dungeon Drop'), '雾忆治愈套装 副本掉落');
assert.equal(tr("War Cloud's Maiming Raid Gear"), '沃·克劳德制敌套装 副本装备');
assert.equal(tr("Prishe's Striking"), '普利修强袭套装');
assert.equal(tr('Mayakov Scouting'), '马雅科夫游击套装');
assert.equal(tr('Orastery Casting'), '口之院咏咒套装');
assert.equal(tr('Star Tech Crafting Scrips Exchange'), '星际科技巧匠套装 票据兑换');
assert.equal(tr('Star Tech Gathering'), '星际科技大地套装');
assert.equal(tr("Fallen's Set"), '堕落套装');
assert.equal(tr('Galatea Mogstation Set'), '伽拉忒亚装备套装 商城套装');
assert.equal(tr('Fuath Battle Content Gear'), '水妖装束 战斗内容装备');
assert.equal(tr('Hope [F]'), '希望套装【女】');
assert.equal(tr('Hope [M]'), '希望套装【男】');
assert.equal(tr('Eagleclaw'), '雕爪套装');
assert.equal(tr('Legend Crafted Glamour'), '神话传令官套装 制作幻化', '实测且官译核实的系列应翻译');
assert.equal(tr('Unverified Placeholder Series Crafted Glamour'), null, '无国服核验译名的套装不猜译');
assert.equal(tr("Prishe's Healing"), null, '未收录的职业变体不能虚构套装');

// 独立从国服物品表核对新增的系列译名，不用维护代码中的映射反向生成预期。
// Runtime V3 `build/data/make-runtime-data.py` preserves the FIRST valid English
// entry, not Map(last-write-wins). Mirror production precisely: duplicate
// names in the canonical TSV can have different Chinese aliases later on.
const officialById = new Map(fs.readFileSync(path.join(root, 'data/source/ff14-items.tsv'), 'utf8').split('\n').map(line => {
  const fields = line.split('\t');
  return [fields[0], fields[1]];
}));
for (const [id, zh] of [
  ["47212","红色大季花花环"],["47213","蓝色大季花花环"],["47214","黄色大季花花环"],
  ["47215","绿色大季花花环"],["47216","橙色大季花花环"],["47217","紫色大季花花环"],
  ["47218","白色大季花花环"],["47219","黑色大季花花环"],["47222","混色大季花花环"],
  ["50252","神话传令官战冠"],["50253","神话传令官长衣"],["50254","神话传令官护腕"],
  ["50255","神话传令官腰布裙"],["50256","神话传令官战靴"],
  ["7543","花草帽"],["7544","魔石精兜帽"],["7545","哥布林兜帽"],["44957","佩鲁佩鲁突骑帽"],
  ["7534","盛花草帽"],["7536","盛花腕带"],
  ["6704","领主头盔"],["6709","领主胸甲"],["6715","领主软甲裤"],
  ["6721","领主手铠"],["6727","领主铠靴"],
  ["2956","洋葱面具"],["3272","洋葱之铠"],["3738","洋葱手铠"],
  ["3513","洋葱垮裤"],["3957","洋葱长靴"],
  ["42485","卡冈图亚革强袭短衣"],["42487","卡冈图亚革强袭软甲裤"],
  ["42490","落雷绢精准罩衣"],["42492","落雷绢精准软甲裤"],
  ["42495","落雷绢游击罩衣"],["42497","落雷绢游击软甲裤"],
  ["43320","落雷绢大地坎肩"],["43322","落雷绢大地宽松七分裤"],
  ["41796","闪亮胜者王冠"],["41564","哑光胜者王冠"],
  ["41585","海岛树叶头饰"],["41586","海岛迷你礼帽"],
  ["41790","硌狮坎肩"],["41791","硌狮臂甲"],["41792","硌狮紧身裤"],["41793","硌狮战靴"],
  ["50480","硌狮服装套装【女】"],
  ["43285","雪木棉外套"],["43286","银狼革半指护手"],["43287","雪木棉软甲裤"],
  ["43288","银狼革皮靴"],["43289","雪木棉头巾"],["43290","银狼革外套"],
  ["43291","银狼革手套"],["43292","雪木棉马裤"],["43293","银狼革长靴"],
  ["43189","蛇咬头带"],["43190","蛇咬背心"],["43191","蛇咬半指手套"],
  ["43192","蛇咬束膝裤"],["43193","蛇咬长靴"],
  ["43195","画家贝雷帽"],["43196","画家罩衣"],["43197","画家半指手套"],
  ["43198","画家工作裤"],["43199","画家木底鞋"],
  ["43537","旧化的蛇咬装备箱（品级515）"],["43538","旧化的画家装备箱（品级515）"],
  ["41567","林地守护者上装"],["41568","林地守护者指套"],["41569","林地守护者马裤"],
  ["41570","林地守护者长靴"],["41571","林地守护者短裙"],
  ["45539","林地守护者马裤装备套装"],["45540","林地守护者短裙装备套装"],
  ["38688","新款阿莉塞服装套装"],["39629","草人头"],
  ["39846","灵感巧匠工作帽"],["39847","灵感巧匠工作衫"],["39848","灵感巧匠半指手套"],
  ["39849","灵感巧匠骑兵裤"],["39850","灵感巧匠工作靴"],
  ["39851","灵感大地狩猎帽"],["39852","灵感大地外套"],["39853","灵感大地半指手套"],
  ["39854","灵感大地及膝裤"],["39855","灵感大地矮靴"],
  ["37951","月使御敌护面"],["37956","月使制敌包头巾"],["37961","月使强袭护面"],
  ["37966","月使精准护面"],["37971","月使游击包头巾"],["37976","月使治愈发夹"],["37981","月使咏咒发夹"],
  ["44275","月使御敌装备箱（品级630）"],["44276","月使制敌装备箱（品级630）"],
  ["44277","月使强袭装备箱（品级630）"],["44278","月使精准装备箱（品级630）"],
  ["44279","月使游击装备箱（品级630）"],["44280","月使治愈装备箱（品级630）"],["44281","月使咏咒装备箱（品级630）"],
  ["45484","守夜医套装"],["45486","猫小胖五分裤套装"],["45487","猫小胖短裤套装"],
  ["45496","威望光之套装"],["45500","威望风魔装束·阴"],
  ["45518","朴素寝室套装"],["45519","仙人刺寝室套装"],["45520","陆行鸟寝室套装"],
  ["39260","威望光之王冠"],["39261","威望光之铠甲"],["39262","威望光之手铠"],
  ["39263","威望光之裤甲"],["39264","威望光之铠靴"],
  ["39280","威望风魔眼带·阴"],["39281","威望风魔之衣·阴"],["39282","威望风魔手甲·阴"],
  ["39283","威望风魔之袴·阴"],["39284","威望风魔缠足·阴"],
  ["32804","金漆猛虎武士盔"],["32805","银漆猛虎武士盔"],["35857","公主迷你王冠"],
  ["36827","街头上装"],["36831","街头外套"],
  ["34706","球粒陨石制敌上装"],["34707","球粒陨石制敌手套"],
  ["34716","蛇牛革精准上装"],["34719","蛇牛革精准长靴"],
  ["34721","蛇牛革游击上装"],["34726","蛇牛革治愈上装"],["34729","蛇牛革治愈长靴"],
  ["34731","蛇牛革咏咒上装"],["34734","蛇牛革咏咒皮靴"],
  ["35040","古典风格剑斗士头甲"],["35041","古典风格剑斗士兜甲"],["35042","古典风格剑斗士袖甲"],["35043","古典风格剑斗士三角裤"],["35044","古典风格剑斗士胫甲"],
  ["35045","古典风格骑士头甲"],["35046","古典风格骑士长衣"],["35047","古典风格骑士袖甲"],["35048","古典风格骑士三角裤"],["35049","古典风格骑士战靴"],
  ["35050","古典风格拳斗士面具"],["35051","古典风格拳斗士兜甲"],["35052","古典风格拳斗士袖甲"],["35053","古典风格拳斗士三角裤"],["35054","古典风格拳斗士战靴"],
  ["35055","古典风格弓斗士头甲"],["35056","古典风格弓斗士长衣"],["35057","古典风格弓斗士腕环"],["35058","古典风格弓斗士三角裤"],["35059","古典风格弓斗士战靴"],
  ["35060","古典风格双剑斗士面具"],["35061","古典风格双剑斗士兜甲"],["35062","古典风格双剑斗士袖甲"],["35063","古典风格双剑斗士三角裤"],["35064","古典风格双剑斗士战靴"],
  ["35065","古典风格医护兵月桂冠"],["35066","古典风格医护兵长衣"],["35067","古典风格医护兵腕环"],["35068","古典风格医护兵三角裤"],["35069","古典风格医护兵战靴"],
  ["35070","古典风格旗手角冠"],["35071","古典风格旗手长衣"],["35072","古典风格旗手半指护手"],["35073","古典风格旗手裙裤"],["35074","古典风格旗手战靴"],
  ["45448","美德叙诗套装"],
  ["45479","海岛农场宽松裤组合"],["45480","海岛农场磨边短裤组合"],
  ["45481","海岛探险者软甲裤组合"],["45482","海岛探险者及膝裤组合"],
  ["50502","魔戒军师装束·阳"],["50503","魔戒军师装束·阴"],
  ["50504","魔戒斗师·刃装束·阳"],["50505","魔戒斗师·刃装束·阴"],
  ["34101","伽迦象革御敌长衣"],["34104","伽迦象革御敌长靴"],
  ["34106","伽迦象革制敌坎肩"],["34109","伽迦象革制敌长靴"],
  ["34111","伽迦象革强袭坎肩"],["34112","伽迦象革强袭半指护手"],
  ["34116","伽迦象革精准短衣"],["34119","伽迦象革精准皮靴"],
  ["34121","伽迦象革游击坎肩"],["34124","伽迦象革游击皮靴"],
  ["34126","黑麻治愈长衣"],["34127","黑麻治愈半指护手"],["34128","黑麻治愈打底裤"],
  ["34131","黑麻咏咒长衣"],["34132","黑麻咏咒半指护手"],["34133","黑麻咏咒打底裤"],
  ["34431","雪亚麻咏咒长袍"],["34433","雪亚麻咏咒垮裤"],
  ["34550","锰钢贝希摩斯王战盔"],["34551","锰钢贝希摩斯王战甲"],
  ["34552","锰钢贝希摩斯王手铠"],["34553","金毗罗鳄革贝希摩斯王腿甲"],["34554","锰钢贝希摩斯王铠靴"],
  ["34555","锰钢贝希摩斯女王战盔"],["34556","锰钢贝希摩斯女王战甲"],
  ["34557","锰钢贝希摩斯女王手铠"],["34558","金毗罗鳄革贝希摩斯女王腿甲"],["34559","锰钢贝希摩斯女王铠靴"],
  ["34560","锰钢升龙战盔"],["34561","金毗罗鳄革升龙皮甲"],["34562","锰钢升龙手套"],
  ["34563","绛红草布升龙束膝裤"],["34564","锰钢升龙斗鞋"],
  ["34565","锰钢最后的独角兽之角"],["34566","绛红草布最后的独角兽长袍"],
  ["34567","金毗罗鳄革最后的独角兽护臂"],["34568","绛红草布最后的独角兽长裙"],["34569","金毗罗鳄革最后的独角兽甲靴"],
  ["34570","锰钢堕龙战盔"],["34571","金毗罗鳄革堕龙皮甲"],["34572","锰钢堕龙手套"],
  ["34573","绛红草布堕龙束膝裤"],["34574","锰钢堕龙斗鞋"],
  ["34575","绛红草布白狮鹫兜帽"],["34576","绛红草布白狮鹫长袍"],
  ["34577","金毗罗鳄革白狮鹫手套"],["34578","绛红草布白狮鹫裤袜"],["34579","锰钢白狮鹫筒靴"],
  ["34580","绛红草布黑狮鹫兜帽"],["34581","绛红草布黑狮鹫长袍"],
  ["34582","金毗罗鳄革黑狮鹫手套"],["34583","绛红草布黑狮鹫裤袜"],["34584","锰钢黑狮鹫筒靴"],
  ["35404","黑麻帽"],["35405","黑麻胴着"],["35406","伽迦象革半手甲"],
  ["35407","黑麻束裤"],["35408","伽迦象革足袋"],
  ["35410","黑麻旅衣"],["35411","伽迦象革手甲"],["35412","黑麻软裤"],["35413","伽迦象革草履"],
  ["35851","北洋外套"],["35858","候鸟羽饰"],["35859","惊奇眼罩"],
  ["35860","萨雷安叶冠"],["35861","萨维奈缎带"],["35862","红缎带"],
  ["36015","书龙眼镜"],["36016","书龙长袍"],["36017","书龙手套"],["36018","书龙皮裙"],["36019","书龙筒靴"],
  ["36020","勇耕眼罩"],["36021","勇耕外套"],["36022","勇耕缠手带"],["36023","勇耕软甲裤"],["36024","勇耕筒靴"],
  ["36644","丰耕眼罩"],["36645","丰耕外套"],["36646","丰耕缠手带"],["36647","丰耕软甲裤"],["36648","丰耕筒靴"],
  ["36650","疗救眼镜"],["36651","疗救长袍"],["36652","疗救手套"],["36653","疗救皮裙"],["36654","疗救筒靴"],
  ["33943","维埃拉格斗服"],["33944","维埃拉护臂"],["33945","维埃拉束膝裤"],["33946","维埃拉锁甲靴"],
  ["51568","帝国御敌套装"],["51569","帝国制敌套装"],["51570","帝国强袭套装"],
  ["51571","帝国精准套装"],["51572","帝国游击套装"],["51573","帝国治愈套装"],["51574","帝国咏咒套装"]
]) {
  assert.equal(officialById.get(id), zh, '国服物品表 ID ' + id);
}
for (const [id, expected] of [["48744","宇航服套装"],["7294","宵光头冠"],["7304","星光盔帽"],["7310","暮光兜帽"],["7320","曙光兜帽"],["7340","昏光魔术帽"],["7330","晨光头冠"],["7481","钨钢重胸甲"],["7505","羊绒治愈长袍"],["7444","保护者开面盔"],["7462","狩猎者面具"],["7474","魔术师法帽"],["31457","庄园衬衫"],["31463","庄园短袍"],["48998","亩鼠米卡文化衫"],["48997","仙人刺文化衫"],["48996","陆行鸟文化衫"],["48995","莫古力文化衫"],["48994","纯色文化衫"],["31418","萨雷安神童装"]]) {
  assert.equal(officialById.get(id), expected, '国服 Item 名称证据 ' + id);
}
for (const [id, zh] of [["7486","钨钢面罩"],["7487","钨钢胸甲"],["7488","钨钢手铠"],["7450","轻骑兵护目镜"],["7451","轻骑兵外套"],["7452","轻骑兵手套"],["7456","拳法师护目镜"],["7457","拳法师外套"],["7458","拳法师手套"],["7468","朝圣者眼罩"],["7469","朝圣者长袍"],["7470","朝圣者手套"],["2955","光之王冠"],["3271","光之铠甲"],["3737","光之手铠"],["2952","风魔眼带"],["3268","风魔之衣"],["3509","风魔之袴"],["2953","民谣王冠"],["3269","民谣护甲"],["3510","民谣垮裤"],["2957","深红帽子"],["3273","深红背心"],["3514","深红马裤"],["2954","皇室王冠"],["3270","皇室背心"],["3511","皇室马裤"],["45570","运动休闲短罩衫套装"],["45569","运动休闲破烂罩衫套装"],["42167","钴钨御敌坎肩"],["42172","钴钨制敌坎肩"],["42177","薄绢强袭斗服"],["42187","薄绢游击斗服"],["42182","薄绢精准斗服"],["42197","薄绢咏咒斗服"],["42192","薄绢治愈斗服"],["42023","高山亚麻强袭上装"],["42033","高山亚麻游击上装"],["42028","高山亚麻精准斗篷"],["42043","高山亚麻咏咒斗篷"],["42038","高山亚麻治愈斗篷"]]) {
  assert.equal(officialById.get(id), zh, 'EC catalogue official Item evidence ' + id);
}
const officialRows = new Map();
for (const line of fs.readFileSync(path.join(root, 'data/source/ff14-items.tsv'), 'utf8').split('\n')) {
  const row = line.split('\t');
  if (row.length < 3) continue;
  const [zh, en] = [row[1], row[2]];
  if (en && zh && !officialRows.has(en)) officialRows.set(en, zh);
}
for (const [en, zh] of [
  ['Mistwake Visor of Fending', '雾迹御敌面罩'],
  ['Mistic Memory Sallet of Fending', '雾忆御敌角盔'],
  ["War Cloud's Helm of Fending", '沃·克劳德御敌头盔'],
  ["Prishe's Tiara of Striking", '普利修强袭华冠'],
  ['Mayakov Hairpin of Aiming', '马雅科夫精准发夹'],
  ['Orastery Ribbons of Casting', '口之院咏咒缎带'],
  ['Star Tech Top of Crafting', '星际科技巧匠上装'],
  ['Star Tech Coat of Gathering', '星际科技大地外套'],
  ["Fallen's Armor", '堕落套装'],
  ['Galatea Attire', '伽拉忒亚装备套装'],
  ['Hope Attire [F]', '希望套装【女】'],
  ['Alpha Wolf Attire', '头狼套装'],
  ["Comfy Valentione's Attire", '舒心恋人套装'],
  ["Cozy Valentione's Attire", '温暖恋人套装'],
  ['Oversized Narumi Neotunic', '大码鸣海文化衫'],
  ['Oversized Picot Neotunic', '大码皮科特文化衫'],
  ['Oversized Ulala Neotunic', '大码乌拉拉文化衫'],
  ['Gargantuaskin Jacket of Striking', '卡冈图亚革强袭短衣'],
  ['Gargantuaskin Trousers of Striking', '卡冈图亚革强袭软甲裤'],
  ['Thunderyards Silk Tabard of Aiming', '落雷绢精准罩衣'],
  ['Thunderyards Silk Trousers of Aiming', '落雷绢精准软甲裤'],
  ['Thunderyards Silk Tabard of Scouting', '落雷绢游击罩衣'],
  ['Thunderyards Silk Trousers of Scouting', '落雷绢游击软甲裤'],
  ['Thunderyards Silk Vest of Gathering', '落雷绢大地坎肩'],
  ['Thunderyards Silk Culottes of Gathering', '落雷绢大地宽松七分裤'],
  ['Chondrite Top of Maiming', '球粒陨石制敌上装'],
  ['Chondrite Gloves of Maiming', '球粒陨石制敌手套'],
  ['Ophiotauroskin Top of Aiming', '蛇牛革精准上装'],
  ['Ophiotauroskin Boots of Aiming', '蛇牛革精准长靴'],
  ['Ophiotauroskin Top of Scouting', '蛇牛革游击上装'],
  ['Ophiotauroskin Top of Healing', '蛇牛革治愈上装'],
  ['Ophiotauroskin Boots of Healing', '蛇牛革治愈长靴'],
  ['Ophiotauroskin Top of Casting', '蛇牛革咏咒上装'],
  ['Ophiotauroskin Boots of Casting', '蛇牛革咏咒皮靴'],
  ['Golden Tora Kabuto', '金漆猛虎武士盔'],
  ['Silver Tora Kabuto', '银漆猛虎武士盔'],
  ["Little Lady's Crown", '公主迷你王冠'],
  ['Street Jacket', '街头外套'],
  ['Street Top', '街头上装'],
  ["Virtu Aoidos' Attire", '美德叙诗套装'],
  ["Makai Harbinger's Attire", '魔戒斗师·刃装束·阳'],
  ["Makai Harrower's Attire", '魔戒斗师·刃装束·阴'],
  ["Makai Vanbreaker's Attire", '魔戒军师装束·阴'],
  ["Makai Vanguard's Attire", '魔戒军师装束·阳'],
  ["Isle Explorer's Attire (Culottes)", '海岛探险者及膝裤组合'],
  ["Isle Explorer's Attire (Trousers)", '海岛探险者软甲裤组合'],
  ["Isle Farmhand's Attire (Cutoffs)", '海岛农场磨边短裤组合'],
  ["Isle Farmhand's Attire (Widebottoms)", '海岛农场宽松裤组合'],
  ["Glossy Winner's Crown", '闪亮胜者王冠'],
  ["Matte Winner's Crown", '哑光胜者王冠'],
  ['Island Leaf Headdress', '海岛树叶头饰'],
  ['Minmisle Top Hat', '海岛迷你礼帽'],
  ['Hrothgar Vest', '硌狮坎肩'],
  ['Hrothgar Vambraces', '硌狮臂甲'],
  ['Hrothgar Tights', '硌狮紧身裤'],
  ['Hrothgar Caligae', '硌狮战靴'],
  ['Snow Cotton Bandana', '雪木棉头巾'],
  ['Snow Cotton Jacket', '雪木棉外套'],
  ['Loboskin Fingerless Gloves', '银狼革半指护手'],
  ['Snow Cotton Trousers', '雪木棉软甲裤'],
  ['Loboskin Shoes', '银狼革皮靴'],
  ['Loboskin Coat', '银狼革外套'],
  ['Loboskin Gloves', '银狼革手套'],
  ['Snow Cotton Breeches', '雪木棉马裤'],
  ['Loboskin Boots', '银狼革长靴'],
  ['Snakebite Headband', '蛇咬头带'],
  ['Snakebite Gilet', '蛇咬背心'],
  ['Snakebite Halfgloves', '蛇咬半指手套'],
  ['Snakebite Gaskins', '蛇咬束膝裤'],
  ['Snakebite Boots', '蛇咬长靴'],
  ["Painter's Beret", '画家贝雷帽'],
  ["Painter's Tabard", '画家罩衣'],
  ["Painter's Halfgloves", '画家半指手套'],
  ["Painter's Slops", '画家工作裤'],
  ["Painter's Pattens", '画家木底鞋'],
  ["Woodland Warden's Top", '林地守护者上装'],
  ["Woodland Warden's Fingerstalls", '林地守护者指套'],
  ["Woodland Warden's Breeches", '林地守护者马裤'],
  ["Woodland Warden's Longboots", '林地守护者长靴'],
  ["Woodland Warden's Skirt", '林地守护者短裙'],
  ["Woodland Warden's Attire (Breeches)", '林地守护者马裤装备套装'],
  ["Woodland Warden's Attire (Skirt)", '林地守护者短裙装备套装'],
  ["Brand-new Alisaie's Attire", '新款阿莉塞服装套装'],
  ['Leafman Head', '草人头'],
  ['Artful Afflatus Work Cap', '灵感巧匠工作帽'],
  ['Artful Afflatus Work Shirt', '灵感巧匠工作衫'],
  ['Artful Afflatus Halfgloves', '灵感巧匠半指手套'],
  ['Artful Afflatus Hose', '灵感巧匠骑兵裤'],
  ['Artful Afflatus Workboots', '灵感巧匠工作靴'],
  ["Natural Afflatus Trapper's Hat", '灵感大地狩猎帽'],
  ['Natural Afflatus Jacket', '灵感大地外套'],
  ['Natural Afflatus Halfgloves', '灵感大地半指手套'],
  ['Natural Afflatus Culottes', '灵感大地及膝裤'],
  ['Natural Afflatus Boots', '灵感大地矮靴'],
  ["Lunar Envoy's Gear of Fending Coffer (IL 630)", '月使御敌装备箱（品级630）'],
  ["Lunar Envoy's Gear of Maiming Coffer (IL 630)", '月使制敌装备箱（品级630）'],
  ["Lunar Envoy's Gear of Striking Coffer (IL 630)", '月使强袭装备箱（品级630）'],
  ["Lunar Envoy's Gear of Aiming Coffer (IL 630)", '月使精准装备箱（品级630）'],
  ["Lunar Envoy's Gear of Scouting Coffer (IL 630)", '月使游击装备箱（品级630）'],
  ["Lunar Envoy's Gear of Healing Coffer (IL 630)", '月使治愈装备箱（品级630）'],
  ["Lunar Envoy's Gear of Casting Coffer (IL 630)", '月使咏咒装备箱（品级630）'],
  ["Wake Doctor's Attire", '守夜医套装'],
  ['Fat Cat Loungewear (Halfslops)', '猫小胖五分裤套装'],
  ['Fat Cat Loungewear (Shorts)', '猫小胖短裤套装'],
  ['Prestige Attire of Light', '威望光之套装'],
  ['Prestige Shadow Fuma Attire', '威望风魔装束·阴'],
  ['Plain Pajamas', '朴素寝室套装'],
  ['Cactuar Pajamas', '仙人刺寝室套装'],
  ['Chocobo Pajamas', '陆行鸟寝室套装'],
]) {
  assert.equal(officialRows.get(en), zh, '国服物品表应支持 Gearsets 译名：' + en);
}

// Exhaustively verify the official colored Corsage category (including
// Tulip wristbands and mixed-color variants) against the actual source TSV.
const corsages = [...officialRows].filter(([en]) => /^(Red|Blue|Yellow|Green|Orange|Purple|White|Black|Rainbow) .+ Corsage$/u.test(en));
assert.ok(corsages.length >= 170, '国服彩色花饰分类完整覆盖');
for (const [en, zh] of corsages) itemIndex[en] = zh;
for (const [en, zh] of corsages) {
  assert.equal(tr(en), zh, '花饰采用单件官译：' + en);
  assert.equal(tr(en + ' Set'), zh, '花饰不得附加套装后缀：' + en);
}
assert.equal(tr('Rainbow Unverified Corsage'), null);
itemIndex['Red Unverified Corsage'] = '蓝色未知头花';
assert.equal(tr('Red Unverified Corsage'), null, '不能接受不一致颜色');
delete itemIndex['Red Unverified Corsage'];

// Full-source category audit: do not validate a tiny handpicked set while
// omitting the hundreds of official outfit packages. The English-to-Chinese
// fixtures below are copied from the actual 50k-row game dataset at runtime.
const allOutfits = [...officialRows.entries()].filter(([native, zh]) =>
  /^.+? (?:Attire|Armor)(?: (?:\([^()]{1,60}\)|\[[^\]]{1,40}\]))?$/.test(native)
  && /(?:套装|装束)$/u.test(zh));
assert.ok(allOutfits.length > 450,
  '国服物品表至少应有 450 个可作为套装搜索候选的英文衣装/防具包');
for (const [native, zh] of allOutfits) itemIndex[native] = zh;
dictRevision++;
const officialOutfitRows = api.ecGearsetOfficialOutfitRows(itemIndex);
assert.ok(officialOutfitRows.length >= allOutfits.length,
  '通用分类算法覆盖所有与国服官方数据匹配的 Attire/Armor 物品');
for (const [name, zh] of [
  ["Antecedent's Attire", '血盟女士套装'],
  ["Head Engineer's Attire", '首席机械师套装'],
  ["Scion Striker's Attire", '血盟拳手套装'],
  ["Gaia's Attire", '盖娅服装套装'],
  ['Uraeus Attire (Coat)', '圣蜥蜴革外套套装'],
  ['Wool Attire (Suspenders)', '呢绒背带衬衫套装'],
]) {
  assert.equal(officialRows.get(name), zh, '国服原始记录必须支持例证：' + name);
  const native = name.replace(/ (?:Attire|Armor)(?= |$)/, '');
  assert.ok(officialOutfitRows.some(row => row.native === native && row.zh === zh
    && row.provisional === true), '单款／单套衣装可以提供标明待确认的候选：' + native);
  assert.equal(tr(native), zh, '实际 EC 标题如果与官方包名一致应正确汉化：' + native);
}
assert.ok(!officialOutfitRows.some(row => row.native === 'Sake'),
  'Sake Set 等家具物品不能假冒可穿戴 Gearset 候选');
assert.ok(!officialOutfitRows.some(row => row.native === 'Toy Cooking'),
  '非服装类 Set 必须被排除');
assert.ok(!officialOutfitRows.some(row => row.native === 'Heavy Iron'),
  '无套装／装束中文后缀的普通防具不能进入搜索');
assert.equal(api.resolveECGearsetSearch('首席机械师'), "Head Engineer's",
  '单款国服套装名输入后可直接转换为英文系列搜索');
assert.ok(api.suggestECGearsetsByZh('血盟女士').some(row => row.native === "Antecedent's"
  && row.provisional), '宽泛官方目录标识未核验 EC 页面');
assert.equal(tr("Royal Seneschal's"), '总管套装',
  '已核验的 EC 词典译名优先于泛化的官方物品别名');
itemIndex['Uncatalogued Steward Attire'] = '测试侍从套装';
itemIndex["Far Eastern Uncatalogued Socialite's Attire"] = '测试东方式社交服套装';
assert.equal(tr("Uncatalogued Steward's"), '测试侍从套装',
  '仅已出现的 EC 标题可安全尝试官方游戏物品不含所有格的英文别名');
assert.equal(tr("Eastern Uncatalogued Socialite's"), '测试东方式社交服套装',
  'EC 标题省略 Far 时可使用官方完整 Far Eastern 物品名');
assert.equal(api.resolveECGearsetSearch('女仆'), "Loyal Housemaid's",
  '广义官方包候选不能挤掉已在 EC 实测的女仆专用别名');

// EC often elides "Attire" / "Set" before parenthesized variants.
// Audit all official Chinese outfit packages from the real TSV, not hardcoded
// one-off translations. These are runtime data fixtures, not new manual entries.
const variants = [...officialRows.entries()]
  .map(([native, zh]) => ({
    native, zh,
    hit: /^(.+?) (Attire|Armor|Set|Outfit) (\([^)]{1,60}\)|\[[^\]]{1,40}\])$/.exec(native),
  }))
  .filter(row => row.hit && /(?:套装|装束)$/u.test(row.zh));
assert.ok(variants.length >= 50, '国服 TSV 必须包含足够多的括号变体套装测试样本');
for (const { native, zh, hit } of variants) {
  itemIndex[native] = zh;
  const ec = hit[1] + ' ' + hit[3];
  assert.equal(tr(ec), zh, 'EC 省略套装物品类型后也要使用国服准确名称：' + ec);
  assert.equal(tr(ec + ' Set'), zh, '括号变体附带 Set 后缀：' + ec);
}
for (const [ec, native, expected] of [
  ['Wintertide (Culottes)', 'Wintertide Attire (Culottes)', '冬季宽松直筒裤套装'],
  ['Wintertide (Sheath Skirt)', 'Wintertide Attire (Sheath Skirt)', '冬季紧身短裙套装'],
  ['Collegiate (Slacks)', 'Collegiate Attire (Slacks)', '学院长裤套装'],
  ['Yakaku (Koshita)', 'Yakaku Attire (Koshita)', '夜鹤装束'],
  ['Rainbow (Justaucorps)', 'Rainbow Set (Justaucorps)', '虹布紧身上衣套装'],
  ['Valentione Rose (Dress)', 'Valentione Rose Attire (Dress)', '玫瑰花恋人礼服套装'],
]) {
  assert.equal(officialRows.get(native), expected, '独立官方数据检查：' + native);
  assert.equal(tr(ec), expected, '必须命中官方译名而不是机械拼接：' + ec);
  assert.equal(tr(ec + ' Crafted Glamour'), expected + ' 制作幻化',
    '套装目录卡片附带来源文本：' + ec);
}
assert.equal(tr('Wintertide (Unknown Variant)'), null,
  '没有国服套装物品的变体不应凭空生成');
assert.equal(tr('Completely New (Culottes)'), null, '不能按括号关键词猜造不存在的套装');
// Runtime V3 nameMap is replaced as one ready dataset; the test injects the
// same records in-place, so explicitly invalidate the cached test catalogue.
dictRevision++;
// Both Wintertide variants are independently verified to exist on the EC site.
// The search catalogue derives these from the two official Attire item rows;
// no manual per-series translated alias is added.
const winterRows = api.suggestECGearsetsByZh('冬季');
for (const [native, zh] of [
  ['Wintertide (Culottes)', '冬季宽松直筒裤套装'],
  ['Wintertide (Sheath Skirt)', '冬季紧身短裙套装'],
]) {
  assert.ok(winterRows.some(row => row.native === native && row.zh === zh),
    '「冬季」应包含 EC 上实际存在的 ' + native);
}
assert.equal(winterRows.filter(row => row.native.startsWith('Wintertide (')).length, 2,
  '两种冬季裙装变体应各显示一次');
assert.equal(api.resolveECGearsetSearch('冬季'), 'Wintertide',
  '两个变体的中文公共词必须解析成站点能检索两套的英文系列 Wintertide');
assert.equal(api.resolveECGearsetSearch('冬季宽松直筒裤'), 'Wintertide (Culottes)');
assert.equal(api.resolveECGearsetSearch('冬季紧身短裙'), 'Wintertide (Sheath Skirt)');
assert.equal(api.suggestECGearsetsByZh('不存在的冬季款式').length, 0,
  '不可猜测或生成国服物品库没有的冬季变体');

const variantH1 = {
  tagName: 'H1', nodes: [
    { nodeValue: 'Wintertide (Culottes)' }, { nodeValue: '套装' },
  ],
};
const variantLink = { href: '/gearset/wintertide-sheath-skirt', nodes: [{ nodeValue: 'Wintertide (Sheath Skirt)' }] };
const variantOldLocation = globalThis.location;
try {
  globalThis.location = { pathname: '/gearset/wintertide', hostname: 'ffxiv.eorzeacollection.com' };
  scope.anchors = [variantLink];
  scope.headings = [variantH1];
  api.translateECGearsetNames();
  assert.equal(variantH1.nodes.map(n => n.nodeValue).join(''), '冬季宽松直筒裤套装',
    '套装详情页独立 Set 标记不重复');
  assert.equal(variantLink.nodes[0].nodeValue, '冬季紧身短裙套装',
    'Related Sets 卡片翻译不能遗漏另一种括号变体');
  api.translateECGearsetNames();
  assert.equal(variantH1.nodes.map(n => n.nodeValue).join(''), '冬季宽松直筒裤套装',
    '反复 DOM 更新保持幂等');
} finally {
  scope.anchors = [];
  scope.headings = [];
  globalThis.location = variantOldLocation;
}

// 国服官方性别变体名的套装后缀不在最末尾（如「希望套装【女】」）。
// EC 详情页的独立 Set 标签不能再追加第二个「套装」。
const hopeOldLocation = globalThis.location;
try {
  globalThis.location = { pathname: '/gearset/hope-female', hostname: 'ffxiv.eorzeacollection.com' };
  const hopeH1 = { tagName: 'H1', nodes: [
    { nodeValue: 'Hope [F]' }, { nodeValue: 'Set' },
  ] };
  scope.headings = [hopeH1];
  api.translateECGearsetNames();
  assert.equal(hopeH1.nodes.map(n => n.nodeValue).join(''), '希望套装【女】',
    '性别变体不能变成「希望套装【女】套装」');
  api.translateECGearsetNames();
  assert.equal(hopeH1.nodes.map(n => n.nodeValue).join(''), '希望套装【女】',
    '性别变体重复扫描不能重复追加套装后缀');

  const hopeWithSource = { tagName: 'H1', nodes: [
    { nodeValue: 'Hope [M] Battle Content Gear' }, { nodeValue: '套装' },
  ] };
  scope.headings = [hopeWithSource];
  api.translateECGearsetNames();
  assert.equal(hopeWithSource.nodes.map(n => n.nodeValue).join(''),
    '希望套装【男】 ' + DICT_EC['Battle Content Gear'],
    '带来源描述的性别套装也只能保留一次后缀');
} finally {
  scope.headings = [];
  globalThis.location = hopeOldLocation;
}

// The EC /accessories catalogue is separate from Gearsets. The English
// series name appears with or without "Accessories" on cards and detail H1.
// Use multiple distinct localized jewelry item parts as automatic evidence.
Object.assign(itemIndex, {
  'Earrings of the Sea-folk': '海族耳坠',
  'Collar of the Sea-folk': '海族假领',
  'Bracelets of the Sea-folk': '海族手环',
  'Ring of the Sea-folk': '海族戒指',
  'Occult Earrings of Blood': '力之新月魔耳饰',
  'Occult Necklace of Blood': '力之新月魔项链',
  'Occult Bracelet of Blood': '力之新月魔手镯',
  'Occult Ring of Blood': '力之新月魔戒指',
  'Occult Earrings of Magic': '魔之新月魔耳饰',
  'Occult Necklace of Magic': '魔之新月魔项链',
  'Occult Bracelet of Magic': '魔之新月魔手镯',
  'Occult Ring of Magic': '魔之新月魔戒指',
  'Occult Ring of Deep Blood': '超力之新月魔戒指',
  'Occult Ring of Deep Magic': '超魔之新月魔戒指',
  "Courtly Lover's Earrings of Fending": '华美恋人御敌耳坠',
  "Courtly Lover's Choker of Fending": '华美恋人御敌项环',
  "Courtly Lover's Wristlet of Fending": '华美恋人御敌腕饰',
  "Courtly Lover's Ring of Fending": '华美恋人御敌戒指',
  'Other Earrings of Fending': '不同主题御敌耳环',
  'Other Necklace of Fending': '无关款式御敌项链',
  'Other Bracelet of Fending': '不一致御敌手镯',
  'Other Ring of Fending': '杂项御敌戒指',
  'Arena Earring of Slaying': '斗技强攻耳坠',
  'Arena Necklace of Slaying': '斗技强攻项链',
  'Arena Bracelet of Slaying': '斗技强攻手镯',
  'Arena Ring of Slaying': '斗技强攻戒指',
  'Clip-only Earring of Slaying': '孤立强攻耳坠',
  'Clip-only Ear Cuff of Slaying': '孤立强攻耳夹',
  'Clip-only Ear Clip of Slaying': '孤立强攻耳饰',
  'Unrecognized Ear Cuff of Mystery': '假想战斗耳夹',
  'Unrecognized Necklace of Mystery': '假想战斗项链',
  'Unrecognized Ring of Mystery': '假想战斗戒指',
});
dictRevision++;
const accessories = api.ecAccessoryDisplayName;
assert.equal(accessories('Praemagitek Accessories'), '前魔导饰品',
  '已确认系列通过现有词典为 /accessories 详情标题汉化');
assert.equal(accessories('Alpha Wolf Accessories'), '头狼饰品',
  '已有 Gearsets 专用「头狼套装」译名需改用饰品后缀');
assert.equal(accessories('Sea-folk Accessories'), '海族饰品',
  '新饰品系列自动由多件官方饰品中文前缀推导');
assert.equal(accessories("Courtly Lover's Accessories"), '华美恋人饰品',
  '单个职能的四类饰品可剥离职能结尾，不误当作「御敌饰品」');
assert.equal(accessories("Courtly Lover's Crafted Sets"), '华美恋人饰品 制作套装',
  '系列卡片名称与获取方式同节点也能译');
assert.equal(accessories('Other Accessories'), null,
  '不同系列装备没有中文共同前缀时不应猜造译名');
assert.equal(accessories('Arena Accessories'), '斗技饰品',
  'Slaying 强攻饰品应推导中文系列名');
assert.equal(accessories('Clip-only Accessories'), null,
  '三种耳饰形态不能冒充两个独立的饰品部位');
assert.equal(accessories('Unrecognized Accessories'), null,
  '不属于游戏装备角色的英文 of 后缀不得进入自动饰品系列推导');
assert.equal(accessories('Occult Accessories'), '新月魔饰品',
  'Blood/Magic 属性型饰品应按验证过的国服前缀推导共用系列');
assert.equal(accessories('Occult Deep Accessories'), '超新月魔饰品',
  '已观测的 Deep 变体只在两种官方属性译名的共同中文系列严格一致时标注描述性名称');
assert.equal(api.ecAccessoryDeepStatSeriesZh('Occult Deep', {
  'Occult Ring of Deep Blood': '超力之新月魔戒指',
  'Occult Ring of Deep Magic': '超魔之不同系列戒指',
}), null, '两个官方属性变体不一致时不得推导 Deep 名称');
assert.equal(accessories('Accessories'), null,
  '网站导航的 Accessories 词不能识别为套装系列');
const inferredAccessories = api.inferECAccessorySeriesFromItems(itemIndex);
assert.ok(inferredAccessories.some(x => x.native === 'Sea-folk' && x.zh === '海族'),
  '多件不同饰品支持系列中文提取');
assert.ok(!inferredAccessories.some(x => x.native === 'Other'),
  '四件互不相关的中文前缀必须拒绝');

const oldAccLocation = globalThis.location;
try {
  globalThis.location = { pathname: '/accessories/praemagitek', hostname: 'ffxiv.eorzeacollection.com' };
  const accessoryH1 = {
    tagName: 'H1',
    nodes: [{ nodeValue: 'Praemagitek' }, { nodeValue: 'Accessories' }],
  };
  const accessoryLink = {
    href: '/accessories/sea-folk',
    nodes: [{ nodeValue: 'Sea-folk Dungeon Drop' }],
  };
  scope.headings = [accessoryH1];
  scope.accessoryAnchors = [accessoryLink];
  api.translateECGearsetNames();
  assert.equal(accessoryH1.nodes.map(n => n.nodeValue).join(''), '前魔导饰品',
    'H1 分离的 Accessories 不能重复叠加「饰品饰品」');
  assert.equal(accessoryLink.nodes[0].nodeValue, '海族饰品 ' + DICT_EC['Dungeon Drop'],
    '饰品列表及相关套装卡片的链接正文汉化，不改动 href');
  assert.equal(accessoryLink.href, '/accessories/sea-folk');
  api.translateECGearsetNames();
  assert.equal(accessoryH1.nodes.map(n => n.nodeValue).join(''), '前魔导饰品',
    '饰品 H1 多次 DOM 扫描后保持幂等');
  const duplicatedSuffix = { tagName: 'H1', nodes: [
    { nodeValue: 'Mistic Memory Accessories' }, { nodeValue: 'Accessories' },
  ] };
  scope.headings = [duplicatedSuffix];
  api.translateECGearsetNames();
  assert.equal(duplicatedSuffix.nodes.map(n => n.nodeValue).join(''), '雾忆饰品',
    '内联和独立 Accessories 同时存在时不能重复后缀');
  const withSource = { tagName: 'H1', nodes: [
    { nodeValue: 'Mistic Memory Dungeon Drop' }, { nodeValue: 'Accessories' },
  ] };
  scope.headings = [withSource];
  api.translateECGearsetNames();
  assert.equal(withSource.nodes.map(n => n.nodeValue).join(''), '雾忆饰品 ' + DICT_EC['Dungeon Drop'],
    '套装来源与系列同节点时不应重复饰品后缀');
  scope.headings = [accessoryH1];
  const nested = {
    nodeType: 1,
    closest: selector => selector === 'h1' ? accessoryH1 : null,
  };
  scope.headings = [];
  api.translateECGearsetNames(nested);
  assert.equal(accessoryH1.nodes.map(n => n.nodeValue).join(''), '前魔导饰品',
    '饰品 H1 局部更新可回溯标题祖先');

  globalThis.location.pathname = '/accessories';
  const list = { href: '/accessories/courtly-lovers', nodes: [{ nodeValue: "Courtly Lover's Crafted Sets" }] };
  scope.accessoryAnchors = [list];
  api.translateECGearsetNames();
  assert.equal(list.nodes[0].nodeValue, '华美恋人饰品 制作套装',
    '饰品首页卡片自动显示国服系列中文');
  globalThis.location.pathname = '/gearsets';
  const unrelated = { nodes: [{ nodeValue: "Courtly Lover's Crafted Sets" }] };
  scope.accessoryAnchors = [];
  scope.anchors = [unrelated];
  api.translateECGearsetNames();
  assert.equal(unrelated.nodes[0].nodeValue, "Courtly Lover's Crafted Sets",
    '不可把饰品系列错译成 Gearsets 装备套装');
} finally {
  scope.anchors = [];
  scope.accessoryAnchors = [];
  scope.headings = [];
  globalThis.location = oldAccLocation;
}

// Check inference against the actual official dataset, not just synthetic rows.
// Page existence still requires a matching EC /accessories link.
const officialAccessories = Object.fromEntries(officialRows);
const realAccessories = api.inferECAccessorySeriesFromItems(officialAccessories);
for (const [native, zh] of [
  ['Sea-folk', '海族'], ['Occult', '新月魔'],
  ['Bygone Brass', '王国黄铜'], ['Heavyweight', '重量级'],
]) {
  assert.equal(realAccessories.find(row => row.native === native)?.zh, zh,
    native + ' 必须基于仓库真实国服物品表推导，不得仅用虚构数据通过测试');
}
assert.ok(realAccessories.length >= 20,
  '国服真实物品库必须支持至少二十个独立饰品系列的高置信推导');
assert.equal(api.ecAccessoryDeepStatSeriesZh('Occult Deep', officialAccessories), '超新月魔',
  'Deep 描述性名称必须由真实国服物品表中的两个属性版本共同支持');
// 2026-10 EC 饰品首页实页系列名：用完整国服数据模拟 V3 数据就绪。
// 先前的轻量 itemIndex 仅包含精心构造的单测夹具，不能用它冒充正式数据。
const accessoryFixtureIndex = itemIndex;
itemIndex = officialAccessories;
dictRevision++;
try {
  for (const [en, zh] of [
    ["Beastmaster's", '兽主'], ['Praemagitek', '前魔导'],
    ['Sea-folk', '海族'], ['Bygone Brass', '王国黄铜'],
    ["Courtly Lover's", '宫廷爱人'], ['Heavyweight', '重量级'],
    ['Mistwake', '雾迹'], ['Star Tech', '星际科技'],
    ['Occult', '新月魔'], ['Occult Deep', '超新月魔'],
    ['Alpha Wolf', '头狼'], ["En Fortune-teller's", '恩城预言师'],
    ["Realm-roamer's", '维度漫游者'], ['Mistic Memory', '雾忆'],
  ]) {
    assert.equal(api.ecAccessoryDisplayName(en + ' Accessories'), zh + '饰品',
      'EC 饰品首页已出现系列必须能在完整国服物品表加载后汉化：' + en);
  }
} finally {
  itemIndex = accessoryFixtureIndex;
  dictRevision++;
}
for (const series of realAccessories.slice(0, 100)) {
  assert.ok(series.zh.length >= 2 && !/(?:套装|装束)$/u.test(series.zh),
    '真实饰品系列使用中文基础系列名，而非既有 Gearsets 套装名');
}

// 2026-10 用户实测的生产／采集漏译。数据直接取仓库真实国服 TSV，
// 不在测试里伪造国服译名，也不手动登记套装目录来绕开自动推导。
for (const [title, names, prefix, expected] of [
  ["Everseeker's Crafting", [
    "Everseeker's Headgear of Crafting", "Everseeker's Top of Crafting",
    "Everseeker's Armguards of Crafting", "Everseeker's Slops of Crafting",
    "Everseeker's Workboots of Crafting",
  ], '探求永恒巧匠', '探求永恒巧匠套装'],
  ["Everseeker's Gathering", [
    "Everseeker's Goggles of Gathering", "Everseeker's Coat of Gathering",
    "Everseeker's Work Gloves of Gathering", "Everseeker's Kecks of Gathering",
    "Everseeker's Shoes of Gathering",
  ], '探求永恒大地', '探求永恒大地套装'],
]) {
  for (const native of names) {
    const zh = officialRows.get(native);
    assert.ok(zh?.startsWith(prefix), native + ' 必须使用已有的国服装备译名');
    itemIndex[native] = zh;
  }
  // 先建立 V3 倒排再验证新增标题：有单件装备不等于硬编码了套装。
  dictRevision++;
  assert.equal(tr(title), expected, title + ' 可以完全自动推导');
  assert.equal(tr(title + ' Set'), expected, title + ' 含 Set 后缀仍正确');
  const suggested = api.suggestECGearsetsByZh(prefix);
  assert.ok(suggested.some(r => r.native === title && r.zh === expected),
    title + ' 进入中文套装搜索候选');
  assert.equal(api.resolveECGearsetSearch(prefix), title,
    title + ' 中文检索转换为真实 EC 英文标题');
}
assert.equal(DICT_EC['Crafting'], '制作', '全站 UI「Crafting」含义不能为装备套装更改');
assert.equal(tr("Everseeker's Crafting Crafted Sets"),
  '探求永恒巧匠套装 制作套装', '目录卡片同时出现来源标签时准确转换');
const everseekerH1 = {
  tagName: 'H1',
  nodes: [{ nodeValue: "Everseeker's Crafting" }, { nodeValue: '套装' }],
};
const beforeLocation = globalThis.location;
try {
  globalThis.location = { pathname: '/gearset/everseekers-crafting', hostname: 'ffxiv.eorzeacollection.com' };
  scope.headings = [everseekerH1];
  api.translateECGearsetNames();
  assert.equal(everseekerH1.nodes.map(n => n.nodeValue).join(''), '探求永恒巧匠套装',
    '已汉化的独立 Set 标签不能导致「套装套装」');
  api.translateECGearsetNames();
  assert.equal(everseekerH1.nodes.map(n => n.nodeValue).join(''), '探求永恒巧匠套装',
    '重复 DOM 翻译必须幂等');
  const duplicatedSet = { tagName: 'H1', nodes: [
    { nodeValue: "Everseeker's Crafting Set" }, { nodeValue: 'Set' },
  ] };
  scope.headings = [duplicatedSet];
  api.translateECGearsetNames();
  assert.equal(duplicatedSet.nodes.map(n => n.nodeValue).join(''), '探求永恒巧匠套装',
    '内联和独立 Set 同时存在时不能重复后缀');
} finally {
  globalThis.location = beforeLocation;
  scope.headings = [];
}

const search = api.resolveECGearsetSearch;
assert.equal(search('幻境意象御敌套装'), 'Phantom Vision Fending');
assert.equal(search('幻境意象御敌'), 'Phantom Vision Fending');
assert.equal(search('幻境意象'), 'Phantom Vision');
assert.equal(search('幻境'), 'Phantom Vision', '中文部分词命中系列');
assert.equal(search('御敌'), 'Fending', '中文职能词能够跨系列检索');
assert.equal(search('治愈'), 'Healing');
assert.equal(search('瓦纳·迪尔咏咒'), "Vana'dielian Casting");
assert.equal(search('兽主套装'), "Beastmaster's");
// 以下均为用户实际审计输入；映射使用已确认存在的 EC Gearsets 英文标题/关键词。
assert.equal(search('女仆'), "Loyal Housemaid's", '女仆 → EC 忠诚女仆套装');
assert.equal(search('女僕'), "Loyal Housemaid's", '繁体女仆同样命中');
assert.equal(search('兽王'), "Beastmaster's", '兽王是 Beastmaster 的搜索别名');
assert.equal(search('獸王'), "Beastmaster's", '繁体兽王同样命中');
assert.equal(search('东方'), 'Eastern', '多个东方套装使用安全的英文共同关键词');
assert.equal(search('東方'), 'Eastern', '繁体东方同样命中');
assert.equal(search('涂鸦'), 'Graffiti Neotunic');
assert.equal(search('幻境意象御'), 'Phantom Vision Fending', '跨系列与职能边界的部分词');
assert.equal(search('素色'), 'Plain Hooded', '多个套装可以共享原生完整词序列');
assert.equal(search('卫衣'), 'Hooded', '跨多系列的共同英文单词');
assert.equal(search('瓦纳迪尔'), "Vana'dielian", '兼容中文间隔点省略');
assert.equal(search('雾忆'), 'Mistic Memory', '历史系列名片段');
assert.equal(search('雾迹御敌'), 'Mistwake Fending');
assert.equal(search('马雅科夫精准'), 'Mayakov Aiming');
assert.equal(search('希望套装女'), 'Hope [F]', '括号符号不影响匹配');
assert.equal(search('星际科技巧匠'), 'Star Tech Crafting');
assert.equal(search('卡冈图亚革强袭'), 'Gargantuaskin Striking');
assert.equal(search('落雷绢大地'), 'Thunderyards Gathering');
assert.equal(search('闪亮胜者王冠'), "Glossy Winner's");
assert.equal(search('哑光胜者王冠'), "Matte Winner's");
assert.equal(search('海岛树叶头饰'), 'Island Leaf');
assert.equal(search('海岛迷你礼帽'), 'Minmisle');
assert.equal(search('硌狮服装套装'), 'Hrothgar Female');
assert.equal(search('银狼革大地'), 'Loboskin Gathering');
assert.equal(search('雪木棉巧匠'), 'Snow Cotton Crafting');
assert.equal(search('画家套装'), "Painter's");
assert.equal(search('蛇咬套装'), 'Snakebite');
assert.equal(search('林地守护者马裤'), 'Woodland Warden (Breeches)');
assert.equal(search('林地守护者短裙'), 'Woodland Warden (Skirt)');
assert.equal(search('草人头'), 'Leafman Head');
assert.equal(search('灵感巧匠'), 'Artful Afflatus');
assert.equal(search('灵感大地'), 'Natural Afflatus');
assert.equal(search('新款阿莉塞'), "Brand New Alisaie's");
assert.equal(search('仙人刺寝室'), 'Cactuar Pajamas');
assert.equal(search('陆行鸟寝室'), 'Chocobo Pajamas');
assert.equal(search('猫小胖五分裤'), 'Fat Cat (Halfslops)');
assert.equal(search('猫小胖短裤'), 'Fat Cat (Shorts)');
assert.equal(search('朴素寝室'), 'Plain Pajamas');
assert.equal(search('威望光之'), 'Prestige Light');
assert.equal(search('威望风魔装束·阴'), 'Prestige Shadow Fuma');
assert.equal(search('守夜医套装'), 'Wake Doctor');
assert.equal(search('月使御敌'), 'Lunar Envoy Fending');
assert.equal(search('装束'), null, '不同套装无公共英文片段时不随意选一个');
assert.equal(search('普利修治愈'), null, '不能补出不存在的职能变体');
assert.equal(search('幻境意象御敌裤'), null, '不能吞掉额外无关关键词');
assert.equal(search('不存在的套装'), null, '未命中时交由现有搜索链处理');
assert.equal(search('Phantom Vision'), null, '英文输入不做转换');

const rows = api.suggestECGearsetsByZh('御敌');
assert.deepEqual(rows.map(r => r.native).slice(0, 3), [
  'Phantom Vision Fending', "Vana'dielian Fending", 'Praemagitek Fending',
]);
assert.ok(rows.some(r => r.native === 'Mistwake Fending'));
assert.ok(rows.some(r => r.native === "War Cloud's Fending"));
assert.ok(api.suggestECGearsetsByZh('卡冈图亚革强袭').some(r => r.native === 'Gargantuaskin Striking'));
assert.ok(api.suggestECGearsetsByZh('落雷绢大地').some(r => r.native === 'Thunderyards Gathering'));
assert.ok(!api.suggestECGearsetsByZh('治愈').some(r => r.native === "Prishe's Healing"),
  '不展示不存在的职业变体');
assert.deepEqual(api.suggestECGearsetsByZh('希望套装').map(r => r.native), ['Hope [F]', 'Hope [M]']);
assert.ok(api.suggestECGearsetsByZh('夜樱').some(r => r.native === 'Yozakura'));
assert.deepEqual(api.suggestECGearsetsByZh('女仆').map(r => r.native), ["Loyal Housemaid's"]);
assert.deepEqual(api.suggestECGearsetsByZh('兽王').map(r => r.native), ["Beastmaster's"]);
assert.deepEqual(api.suggestECGearsetsByZh('东方').map(r => r.native), ['Eastern']);
assert.equal(api.suggestECGearsetsByZh('东方')[0].zh.includes('全部'), true,
  '广义关键词不得误显示为某一套装的正式名称');
assert.equal(api.suggestECGearsetsByZh('兽主').filter(r => r.native === "Beastmaster's").length, 1,
  '别名和正式译名同英文关键词应去重');
assert.equal(api.suggestECGearsetsByZh('不存在的').length, 0);

const makeNode = text => ({ textNode: { nodeValue: text } });
const link = Object.assign(makeNode('Phantom Vision Fending'), { href: '/gearset/phantom-vision-fending' });
const unrelated = Object.assign(makeNode('A player glamour'), { href: '/glamour/23456' });
const h1 = makeNode('Praemagitek Healing Set');
scope.anchors = [link];
scope.headings = [h1];
const originalLocation = globalThis.location;
try {
  globalThis.location = { pathname: '/gearsets', hostname: 'ffxiv.eorzeacollection.com' };
  api.translateECGearsetNames();
  assert.equal(link.textNode.nodeValue, '幻境意象御敌套装');
  assert.equal(link.href, '/gearset/phantom-vision-fending', '保留原始套装链接');
  assert.equal(unrelated.textNode.nodeValue, 'A player glamour', '用户投稿绝不参与翻译');
  api.translateECGearsetNames();
  assert.equal(link.textNode.nodeValue, '幻境意象御敌套装', '重复扫描幂等');
  globalThis.location.pathname = '/gearset/praemagitek-healing';
  api.translateECGearsetNames();
  assert.equal(h1.textNode.nodeValue, '前魔导治愈套装', '详情标题也翻译');
  // 从实际 EC 审计还原：H1 的主名称 span 中嵌套一个独立 Set span。
  // TreeWalker 会产生「名称」「Set」两个文本节点；单靠 outer span.textContent
  // 的精确判定会漏掉、被泛用 PATTERNS 翻译时还可能造成重复的“套装”。
  const splitTitle = (native, suffix = 'Set') => ({
    tagName: 'H1',
    nodes: [{ nodeValue: native }, { nodeValue: suffix }],
  });
  for (const [native, expected] of [
    ['Festival Neotunic ', '欢庆新式文化衫'],
    ['Ceremonial Scouting', '仪仗游击'],
    ['Coronal', '盛花'],
    ["Lord's", '领主'],
    ['Onion', '洋葱'],
    ['Phantom Vision Fending', '幻境意象御敌'],
    ['Hempen Viera Male', '维埃拉族男性贴身衣'],
    ["Fallen's", '堕落'],
  ]) {
    const node = splitTitle(native);
    scope.headings = [node];
    api.translateECGearsetNames();
    assert.equal(node.nodes.map(x => x.nodeValue).join(''), expected + '套装',
      native + ' + 独立 Set 节点仅显示一次套装');
    api.translateECGearsetNames();
    assert.equal(node.nodes.map(x => x.nodeValue).join(''), expected + '套装',
      native + ' 再次扫描保持幂等');
  }
  for (const [native, expected] of [
    ['Cloche', '花草帽'],
    ['Goblin', '哥布林兜帽'],
    ['Pelubill', '佩鲁佩鲁突骑帽'],
    ['Spriggan Cap', '魔石精兜帽'],
  ]) {
    const node = splitTitle(native);
    scope.headings = [node];
    api.translateECGearsetNames();
    assert.equal(node.nodes.map(x => x.nodeValue).join(''), expected,
      native + ' 单件详情页不显示 Set 后缀');
    api.translateECGearsetNames();
    assert.equal(node.nodes.map(x => x.nodeValue).join(''), expected,
      native + ' 单件详情页重复扫描保持幂等');
  }
  const hoodedH1 = splitTitle('Form-fitting Plain Hooded');
  scope.headings = [hoodedH1];
  api.translateECGearsetNames();
  assert.equal(hoodedH1.nodes.map(n => n.nodeValue).join(''), '修身素色卫衣套装',
    'EC 修身卫衣 H1 不能重复套装后缀');
  api.translateECGearsetNames();
  assert.equal(hoodedH1.nodes.map(n => n.nodeValue).join(''), '修身素色卫衣套装',
    'EC 修身卫衣重复扫描保持幂等');
  const alreadyLocalized = splitTitle('Ceremonial Scouting', '套装');
  scope.headings = [alreadyLocalized];
  api.translateECGearsetNames();
  assert.equal(alreadyLocalized.nodes.map(x => x.nodeValue).join(''), '仪仗游击套装',
    '通用词典先把 Set 翻译为套装的场景也不能重复');
  const outfit = splitTitle('Yozakura');
  scope.headings = [outfit];
  api.translateECGearsetNames();
  assert.equal(outfit.nodes.map(x => x.nodeValue).join(''), '夜樱装束',
    '已有装束后缀的标题不应叠加一层套装');
  // EC 详情页也会出现 <b>Hempen Viera Male</b> Set (Set 为直接文本节点)。
  const directTextH1 = splitTitle('Hempen Viera Male');
  scope.headings = [directTextH1];
  api.translateECGearsetNames();
  assert.equal(directTextH1.nodes.map(x => x.nodeValue).join(''), '维埃拉族男性贴身衣套装');
  // 模拟局部 DOM 增量刷新：rootArg 是 H1 内的 span，应向上定位所属标题。
  const incremental = splitTitle('Phantom Vision Fending');
  const partial = { nodeType: 1, closest: selector => selector === 'h1' ? incremental : null };
  scope.headings = [];
  api.translateECGearsetNames(partial);
  assert.equal(incremental.nodes.map(x => x.nodeValue).join(''), '幻境意象御敌套装',
    'H1 内局部更新不会漏译标题或重复后缀');
} finally {
  globalThis.location = originalLocation;
}


// 验证中文搜索实际调用套装解析器，并保证离开 /gearsets 不污染其他站点。
const ecStrategy = createECSearchStrategy(search, api.suggestECGearsetsByZh);
const searchController = createChineseSearchController({
  resolveByZh: query => query === '测试物品' ? 'Native Test Item' : null,
  resolvePartialByZh: query => ({ 女仆: 'Maid', 装束: 'Wrong-Item' })[query] || null,
});
searchController.startChineseSearch('ec', ecStrategy);
try {
  globalThis.location = { hostname: 'ffxiv.eorzeacollection.com', pathname: '/gearsets' };
  assert.equal(ecStrategy.isCatalogPage(), true);
  // 取自用户审计：EC 真实表单中搜索框 name/id 为空、placeholder=搜索、
  // type=text、form 存在；不能在表单提交时误选旁边的其它筛选输入框。
  const actualSearch = {
    tagName: 'INPUT', className: 'input is-background is-rounded has-background-background',
    disabled: false, readOnly: false, isConnected: true, value: '女仆',
    getAttribute(name) {
      return ({ type: 'text', name: '', id: '', placeholder: '搜索' })[name] ?? null;
    },
  };
  const adjacentFilter = {
    tagName: 'INPUT', className: 'vs__search', disabled: false, readOnly: false,
    getAttribute(name) {
      return ({ type: 'search', name: '', placeholder: 'Search for option' })[name] ?? null;
    },
  };
  const form = { querySelectorAll: () => [adjacentFilter, actualSearch] };
  assert.equal(findSearchInput(form), actualSearch,
    '真实 EC 主搜索框在同一 form 含其它输入框时仍必须被识别');
  const destinations = [];
  globalThis.location.href = 'https://ffxiv.eorzeacollection.com/gearsets?search=%E6%97%A7&page=9&filter%5Bjob%5D=PLD';
  globalThis.location.assign = url => destinations.push(new URL(url));
  for (const [zh, native] of [['女仆', "Loyal Housemaid's"],
    ['兽王', "Beastmaster's"], ['东方', 'Eastern'],
    ['冬季', 'Wintertide'], ['冬季宽松直筒裤', 'Wintertide (Culottes)'],
    ['冬季紧身短裙', 'Wintertide (Sheath Skirt)']]) {
    actualSearch.value = zh;
    assert.equal(ecStrategy.submit(actualSearch), true, zh + ' 可以触发专用搜索提交');
    assert.equal(destinations.at(-1).searchParams.get('search'), native,
      zh + ' 应提交网站认识的英文标题/公共关键词');
    assert.equal(destinations.at(-1).searchParams.has('page'), false, '搜索重置旧分页');
    assert.equal(destinations.at(-1).searchParams.get('filter[job]'), 'PLD',
      '搜索保留原有筛选条件');
  }
  actualSearch.value = '尚未收录';
  assert.equal(ecStrategy.submit(actualSearch), false, '未知中文不能臆造英文关键词');
  assert.equal(destinations.length, 6, '未知查询不得额外触发提交');
  assert.equal(searchController.resolveSearchNative('御敌', true), 'Fending');
  assert.equal(searchController.resolveSearchNative('幻境', true), 'Phantom Vision');
  assert.equal(searchController.resolveSearchNative('女仆', true), "Loyal Housemaid's",
    '套装实际标题优先于单件物品的 Maid 模糊回退');
  assert.equal(searchController.resolveSearchNative('装束', true), null,
    '已命中多个套装却无共同搜索词时，不回退到无关物品');
  assert.equal(searchController.resolveSearchNative('装束', false), 'Wrong-Item',
    '其它页面继续使用原物品搜索回退');
  globalThis.location.pathname = '/glamours';
  assert.equal(ecStrategy.isCatalogPage(), false);
  assert.equal(searchController.resolveSearchNative('测试物品', false), 'Native Test Item');
  assert.equal(searchController.resolveSearchNative('御敌', false), null, '非套装页不套用职能搜索映射');
} finally {
  globalThis.location = originalLocation;
}

console.log('✅ EC Gearsets 套装标题、部分词检索及 DOM 安全性回归通过');
