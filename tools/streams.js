// node streams.js list  -> writes streams.tsv and list.json;  node streams.js report -> prints which channels answer
const fs = require('fs');
require('../app/src/main/assets/catalog.js');
const B = 'https://iptv-org.github.io/iptv/', F = Catalog.CATALOG;
const get = async u => Catalog.parse(await (await fetch(u)).text());
(async () => {
  if (process.argv[2] === 'list') {
    const s = {};
    for (const k of Object.keys(F)) s[k] = await get(B + F[k]);
    s.free = await get('https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8');
    const l = Catalog.build(s);
    fs.writeFileSync('list.json', JSON.stringify(l));
    fs.writeFileSync('streams.tsv', l.flatMap(c => c.streams).map(x => [x.u, x.r, x.a].join('\t')).join('\n'));
  } else {
    const l = JSON.parse(fs.readFileSync('list.json')), ok = {};
    fs.readFileSync('alive.txt', 'utf8').split('\n').forEach(x => { const [i, y] = x.split(' '); ok[i] = y; });
    let i = 0, live = 0;
    const rows = l.map(c => { const m = c.streams.map(s => `${ok[i++] === '1' ? '+' : '-'} ${s.u.split('/')[2]}`); const y = m.some(x => x[0] === '+'); if (y) live++; return `${y ? 'OK  ' : 'DEAD'} ${c.group} | ${c.name} | ${m.join(', ')}`; });
    console.log(`${live} of ${l.length} channels answer\n` + rows.join('\n'));
  }
})();
