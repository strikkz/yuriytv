/* Which channels the app shows, and how the open catalogues are turned into that list. */
(function (root) {
'use strict';

const CATALOG = { ruLang: 'languages/rus.m3u', ru: 'countries/ru.m3u', by: 'countries/by.m3u', lt: 'countries/lt.m3u', ltLang: 'languages/lit.m3u', all: 'index.m3u' };

// [name, section, ids]. Channels are recognised by their catalogue id: names change there from time to time, ids do not.
const MAIN = [
  ['Первый канал', 'Основные', 'ChannelOne'],
  ['Россия 1', 'Основные', 'Russia1'],
  ['НТВ', 'Основные', 'NTV'],
  ['Пятый канал', 'Основные', 'Channel5 5Kanal Channel5International'],
  ['Россия К (Культура)', 'Основные', 'RussiaK'],
  ['ОТР', 'Основные', 'OTR'],
  ['ТВ Центр', 'Основные', 'TVCentr TVCI'],
  ['РЕН ТВ', 'Основные', 'RENTV'],
  ['СТС', 'Основные', 'STS'],
  ['ТНТ', 'Основные', 'TNT'],
  ['Домашний', 'Основные', 'Domashniy'],
  ['ТВ-3', 'Основные', 'TV3'],
  ['Пятница!', 'Основные', 'Friday Pyatnitsa'],
  ['Звезда', 'Основные', 'Zvezda TelekanalZvezda'],
  ['Мир', 'Основные', 'Mir'],
  ['Спас', 'Основные', 'Spas TelekanalSpas'],
  ['ТНТ4', 'Основные', 'TNT4'],
  ['Че', 'Основные', 'Che PeretzInternational'],
  ['Суббота!', 'Основные', 'Subbota'],
  ['Ю', 'Основные', 'U'],
  ['СТС Love', 'Основные', 'STSLove'],
  ['2x2', 'Основные', '2x2'],
  ['РТР-Планета', 'Основные', 'RTRPlaneta RTRBelarus'],
  ['Первый Балтийский', 'Основные', 'PBK FirstBalticChannel'],
  ['Беларусь 1', 'Основные', 'Belarus1'],
  ['Беларусь 2', 'Основные', 'Belarus2'],
  ['Беларусь 3', 'Основные', 'Belarus3'],
  ['Беларусь 24', 'Основные', 'Belarus24'],
  ['ОНТ', 'Основные', 'ONT'],
  ['СТВ (Беларусь)', 'Основные', 'STV'],
  ['9 канал (Израиль)', 'Основные', 'Channel9 Israelplus'],
  ['Ost-West', 'Основные', 'OstWest'],
  ['Россия 24', 'Новости', 'Russia24'],
  ['Мир 24', 'Новости', 'Mir24'],
  ['РБК', 'Новости', 'RBKTV RBK'],
  ['Известия', 'Новости', 'Izvestia'],
  ['Euronews', 'Новости', 'EuronewsRussian'],
  ['RTVI', 'Новости', 'RTVi RTViUS'],
  ['Настоящее время', 'Новости', 'CurrentTimeTV'],
  ['Дождь', 'Новости', 'TVRain'],
  ['FreeДом', 'Новости', 'FREEDOM'],
  ['360 Новости', 'Новости', '360News'],
  ['CGTN на русском', 'Новости', 'CGTNRussian'],
  ['DW на русском', 'Новости', 'DWRussian'],
  ['Карусель', 'Детям', 'Carousel Karusel'],
  ['Мульт', 'Детям', 'Mult'],
  ['СТС Kids', 'Детям', 'STSkids'],
  ['О!', 'Детям', 'O'],
  ['Солнце', 'Детям', 'Solnce'],
  ['Мультиландия', 'Детям', 'Multilandia'],
  ['Мульт и музыка', 'Детям', 'Multimuzyka'],
  ['Рыжий', 'Детям', 'Ryzhiy'],
  ['TiJi', 'Детям', 'TiJi'],
  ['Gulli Girl', 'Детям', 'GulliGirl'],
  ['Муз-ТВ', 'Музыка', 'MuzTV'],
  ['RU.TV', 'Музыка', 'RUTV'],
  ['Европа Плюс ТВ', 'Музыка', 'EuropaPlusTV'],
  ['Музыка Первого', 'Музыка', 'MuzykaPervogo'],
  ['Шансон ТВ', 'Музыка', 'ShansonTV'],
  ['BRIDGE', 'Музыка', 'BRIDGE BridgeTV'],
];
// Sports and knowledge channels are all shown; these only get a proper name and go first.
const NAMED = [
  ['Матч ТВ', 'Спорт', 'Match MatchTV'], ['Матч! Премьер', 'Спорт', 'MatchPremier'],
  ['Матч! Футбол 1', 'Спорт', 'MatchFutbol1'], ['Матч! Футбол 2', 'Спорт', 'MatchFutbol2'], ['Матч! Футбол 3', 'Спорт', 'MatchFutbol3'],
  ['Матч! Арена', 'Спорт', 'MatchArena'], ['Матч! Игра', 'Спорт', 'MatchIgra'], ['Матч! Боец', 'Спорт', 'MatchBoets'],
  ['Матч! Страна', 'Спорт', 'MatchStrana'], ['Матч! Планета', 'Спорт', 'MatchPlaneta'], ['Матч! Ultra', 'Спорт', 'MatchUltra'],
  ['Бокс ТВ', 'Спорт', 'BoksTV'], ['КХЛ', 'Спорт', 'KHL'], ['Беларусь 5', 'Спорт', 'Belarus5 Belarus5Internet'],
  ['Русский Экстрим', 'Спорт', 'RussianExtreme'], ['Старт Триумф', 'Спорт', 'StartTriumf'], ['Спортивный', 'Спорт', 'Sportivnyy'],
  ['Волейбол', 'Спорт', 'Volleyball'], ['Авто Плюс', 'Спорт', 'AutoPlus'],
  ['Discovery Channel', 'Познавательные', 'DiscoveryChannel'], ['National Geographic', 'Познавательные', 'NationalGeographic'],
  ['Nat Geo Wild', 'Познавательные', 'NationalGeographicWild'], ['Animal Planet', 'Познавательные', 'AnimalPlanet'],
  ['Моя Планета', 'Познавательные', 'MoyaPlaneta'], ['Живая Планета', 'Познавательные', 'ZhivayaPlaneta'], ['Наука', 'Познавательные', 'Nauka'],
  ['История', 'Познавательные', 'Istoriya'], ['365 дней ТВ', 'Познавательные', '365daysTV'], ['Доктор', 'Познавательные', 'Doctor'],
  ['Время', 'Познавательные', 'Vremya'], ['Ностальгия', 'Познавательные', 'Nostalgia Nostalgiya'], ['Zoo TV', 'Познавательные', 'ZooTV'],
  ['Кто есть кто', 'Познавательные', 'Ktoestkto'], ['Охота и рыбалка', 'Познавательные', 'Okhotairybalka'], ['Поехали!', 'Познавательные', 'Poehali'],
  ['Телепутешествия', 'Познавательные', 'Teleputeshestviya'], ['Смотрим. Факты', 'Познавательные', 'Smotrim100Fakty'],
  ['RT Док', 'Познавательные', 'RTDocumentary RTD'], ['Вкус', 'Познавательные', 'Vkus'], ['Travel+Adventure', 'Познавательные', 'TravelPlusAdventure'],
];
const SECTIONS = ['Основные', 'Новости', 'Познавательные', 'Спорт', 'Детям', 'Музыка'];
const LT = 'Литва';

// Other sports / knowledge channels in Russian, by what the catalogue says about them
const SPORT = /sport/i, DOCS = /documentary|education|science|outdoor|travel/i;
const SPORT_NAME = /match!|матч|setanta|eurosport|viasat ?sport|viju\+? ?sport|\bkhl\b|okko (sport|futbol)|\bufc\b|fight ?box|\bmma\b/i;
const DOCS_NAME = /discovery|nat(ional)? ?geo|animal planet|viasat (history|explore|nature)|viju\+? ?(history|explore|nature|planet)|\btlc\b|da ?vinci|history channel|investigation discovery|\bbbc earth/i;
const LOCAL = /astra[k]?han|tatar|kazan|bashk|dagest|chechn|grozn|vaina|krym|crimea|donbas|donetsk|lugansk|gomel|vitebsk|kyrgyz|kazakhstan|maykop|maikop|ukrain|украин/i;
const SKIP = /^(LoveNature|CityEdenKinoDok|EbS|EbSPlus|SkifTV)$/;
const NOT_STREAM = /^https?:\/\/([^/]*\.)?(youtube\.com|youtu\.be|twitch\.tv|ok\.ru|vk\.com|vkvideo\.ru|dailymotion\.com|rutube\.ru\/play)/i;

const LT_NAMES = [
  ['LRT televizija', 'LRTTV LRTTelevizija'], ['LRT Plius', 'LRTPlius'], ['LRT Lituanica', 'LRTLituanica'], ['LNK', 'LNK'], ['TV3', 'TV3Lithuania TV3'],
  ['BTV', 'BTV'], ['TV6', 'TV6Lithuania TV6'], ['TV8', 'TV8Lithuania TV8'], ['TV1', 'TV1'], ['Info TV', 'InfoTV'], ['2TV', '2TV'],
  ['Lietuvos rytas TV', 'LietuvosRytasTV'], ['Delfi TV', 'DelfiTV'], ['Sport1', 'Sport1Lithuania Sport1'], ['Balticum TV', 'BalticumTV'],
  ['KidZone Max', 'KidZoneMax'],
];

const index = (rows, at) => { const m = {}; rows.forEach((r, i) => r[at].split(' ').forEach(id => { m[id] = i; })); return m; };
const mainById = index(MAIN, 2), namedById = index(NAMED, 2), ltById = index(LT_NAMES, 1);

function parse(text) {
  const out = []; let m = null;
  for (const raw of String(text).split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      const a = k => (l.match(new RegExp(k + '="([^"]*)"')) || [])[1] || '';
      const id = a('tvg-id').split('@');
      m = { name: l.slice(l.lastIndexOf('",') + 2 || l.lastIndexOf(',') + 1).trim(), id: id[0], feed: id[1] || '', logo: a('tvg-logo'), group: a('group-title'), ref: a('http-referrer'), ua: a('http-user-agent') };
    } else if (m && l.startsWith('#EXTVLCOPT:')) {
      const r = l.match(/http-referr?er=(.+)/i), u = l.match(/http-user-agent=(.+)/i);
      if (r) m.ref = r[1].trim();
      if (u) m.ua = u[1].trim();
    } else if (m && !l.startsWith('#')) {
      if (/^https?:/i.test(l) && !NOT_STREAM.test(l)) out.push(Object.assign(m, { url: l }));
      m = null;
    }
  }
  return out;
}

const clean = n => n.replace(/[ⓈⒼⓎⓄⓋ]/g, '').replace(/\((\d+[pi]|[^)]*24\/7[^)]*|geo-blocked|russia|россия)\)|\[[^\]]*\]/gi, ' ')
  .replace(/\s+(hd|sd|fhd|uhd|4k)\b/gi, '').replace(/\s+russian\s*$/i, '').replace(/\s+/g, ' ').trim();

/** Hours by which a feed is shifted (channels have copies for other time zones). */
function shift(e) {
  const m = e.feed.match(/^Plus(\d+)/i) || e.name.match(/\s\+(\d{1,2})\b/);
  return m ? +m[1] : 0;
}

function add(map, key, base, e) {
  let c = map.get(key);
  if (!c) { c = Object.assign({ key, logo: '', alt: '', streams: [] }, base); map.set(key, c); }
  if (e.logo) { if (!c.logo) c.logo = e.logo; else if (!c.alt && e.logo !== c.logo) c.alt = e.logo; }
  if (c.streams.some(s => s.u === e.url)) return;
  const h = shift(e), local = LOCAL.test(e.url) || LOCAL.test(e.feed) || LOCAL.test(e.name);
  if (local && base.strict && /kazakhstan|kyrgyz|gomel|vitebsk/i.test(e.name + e.feed)) return;
  c.streams.push({ u: e.url, r: e.ref || '', a: e.ua || '', h, rank: h * 10 + (local ? 5 : 0) + (/asia/i.test(e.feed) ? 40 : 0) + (/hd/i.test(e.feed) || /\bHD\b|1080/.test(e.name) ? 0 : 1) });
}

function tidy(list) {
  return list.filter(c => c.streams.length).map(c => { c.streams.sort((a, b) => a.rank - b.rank); delete c.strict; return c; });
}

/** src: parsed lists { ruLang, ru, by, lt, ltLang, all, free }; any of them may be empty. */
function build(src) {
  const get = k => src[k] || [];
  const isLt = e => /\.lt$/i.test(e.id) || /^lithuania$/i.test(e.group);
  // --- Lithuania: only in its own section
  const lt = new Map(), ltUrls = new Set();
  const ltSource = (src.official || []).concat(get('ltLang'), get('lt').filter(isLt), get('all').filter(isLt), get('free').filter(isLt));
  for (const e of ltSource) {
    const id = e.id.replace(/\.[a-z]{2}$/i, '');
    if (SKIP.test(id)) continue;
    const i = ltById[id], name = i === undefined ? clean(e.name).replace(/\s*\(?(lithuania|lietuva)\)?$/i, '') : LT_NAMES[i][0];
    ltUrls.add(e.url);
    add(lt, 'lt:' + name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), { name, group: LT, order: i === undefined ? 99 : i }, e);
  }
  // --- Russian-language channels
  const ru = new Map();
  const take = (e, inRussian) => {
    if (ltUrls.has(e.url) || isLt(e)) return;
    const id = e.id.replace(/\.[a-z]{2}$/i, '');
    if (!id || SKIP.test(id) || /^english$/i.test(e.feed)) return;
    const known = mainById[id];
    if (known !== undefined) {
      if (!inRussian && !/\.(ru|by)$/.test(e.id)) return;
      const [name, group] = MAIN[known];
      add(ru, 'm:' + MAIN[known][2].split(' ')[0], { name, group, order: known, strict: true }, e);
      return;
    }
    const named = namedById[id];
    const label = clean(e.name) + ' ' + id;
    let row;
    if (named !== undefined) row = { name: NAMED[named][0], group: NAMED[named][1], order: named };
    else if (LOCAL.test(label)) return;
    else if (SPORT.test(e.group) || SPORT_NAME.test(label)) row = { name: clean(e.name), group: 'Спорт', order: 99 };
    else if (DOCS.test(e.group) || DOCS_NAME.test(label)) row = { name: clean(e.name), group: 'Познавательные', order: 99 };
    if (row && (inRussian || /\.ru$/.test(e.id))) add(ru, (row.group === 'Спорт' ? 's:' : 'd:') + (named === undefined ? id : NAMED[named][2].split(' ')[0]), row, e);
  };
  get('ruLang').forEach(e => take(e, true));
  get('ru').forEach(e => take(e, false));
  get('by').forEach(e => take(e, false));
  get('all').filter(e => /\.(ru|by)$/.test(e.id) || /^(russia|russian|cis|ru)$/i.test(e.feed)).forEach(e => take(e, /^(russia|russian|cis|ru)$/i.test(e.feed)));
  get('free').filter(e => /^(russia|belarus)$/i.test(e.group)).forEach(e => take(e, true));

  const ruList = tidy([...ru.values()]).sort((a, b) => SECTIONS.indexOf(a.group) - SECTIONS.indexOf(b.group) || a.order - b.order || a.name.localeCompare(b.name, 'ru'));
  const ltList = tidy([...lt.values()]).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'lt'));
  return ruList.concat(ltList);
}

root.Catalog = { CATALOG, SECTIONS, LT, parse, build };
})(typeof window === 'undefined' ? globalThis : window);
