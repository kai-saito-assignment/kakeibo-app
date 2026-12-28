// 【charts.js】グラフと先月比を描く
// 円グラフは CSS、日ごとのグラフは SVG（線や四角で図を描く仕組み）で作っている。
// 金額の計算は logic.js が行い、ここは「見せ方」だけを担当する。

// カテゴリごとの色。順位が変わっても、同じカテゴリはいつも同じ色にする。
// #b94e08 のような書き方は「カラーコード」で、色を表す。
const COLORS = {
  住居: '#b94e08',
  食費: '#f28c28',
  水道光熱: '#f6c250',
  娯楽: '#d4483b',
  交通費: '#e98ba0',
  日用品: '#8a9a3b',
  通信: '#7a5c9e',
  医療: '#3e8e8a',
  その他: '#8c7b6f',
  残り: '#dccabb',
  ほかの支出: '#dccabb',
};

// 凡例（色の見本・カテゴリ名・金額と割合）の1行を作る
function createLegendRow(item) {
  const swatch = createText('span', 'swatch', '');
  swatch.style.background = COLORS[item.category];

  const row = document.createElement('li');
  row.append(
    swatch,
    createText('span', 'legend-name', item.category),
    createText('span', 'legend-value', `${formatYen(item.amount)}（${formatShare(item.share)}）`),
  );
  return row;
}

// 円グラフと凡例を表示する。
// items は [{ category: '食費', amount: 750, share: 75 }, ...] の形の一覧。
function showPie(items) {
  $('chart-empty').textContent = items.length ? '' : 'この月の支出はありません。';
  $('pie').hidden = items.length === 0;
  // 丸い部品の背景を、色の扇形で塗り分けて円グラフにする
  $('pie').style.background = items.length ? pieGradient(items, COLORS) : '';
  const summary = items.map((item) => `${item.category} ${formatShare(item.share)}`).join('、');
  $('pie').setAttribute('aria-label', `支出の割合: ${summary}`);
  // map は「一覧の1件ずつを、別のものに作り変える」命令。
  // ... は、一覧の中身をばらして渡す書き方。
  $('chart').replaceChildren(...items.map(createLegendRow));
}

// SVG の部品を作る。tag は形の種類（line=線、rect=四角、text=文字）、
// attributes は位置や大きさ。
function createSvg(tag, attributes, text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

// 日ごとの支出のグラフ。今月は棒、先月は線で描く。
// now と previous は、1日から順に並んだ金額の一覧。
// SVG は左上が (0, 0) で、下に行くほど y が大きくなる。
function showDays(now, previous) {
  // 画面の幅に合わせて描く。狭い画面では720pxにして、横にスワイプして見る
  // 1. 大きさを決める
  const width = Math.max(720, $('day-chart').clientWidth || 0);
  const left = 52;
  // 横に広い画面では低くして、スクロールせずに見えるようにする
  const chartHeight = width >= 900 ? 126 : 162;
  const bottom = chartHeight - 22;
  const height = bottom - 10;
  const days = now.length; // 表示中の月の日数
  const slot = (width - left - 4) / days; // 1日分の横幅
  const before = previous.slice(0, days);
  const top = axisTop([...now, ...previous]);
  // 2. 「何日目か」「いくらか」を、画面の位置に変える計算
  // (i) => ... は「アロー関数」という、短い関数の書き方
  const x = (i) => left + slot * i + slot / 2;
  const y = (value) => bottom - (Math.min(value, top) / top) * height;
  const parts = [];

  // 3. 横の目盛り線と金額
  for (const value of [0, top / 2, top]) {
    parts.push(createSvg('line', { x1: left, x2: width - 4, y1: y(value), y2: y(value), class: 'grid' }));
    parts.push(createSvg('text', { x: left - 4, y: y(value) + 4, 'text-anchor': 'end' }, value.toLocaleString('ja-JP')));
  }
  // 4. 下の日付（1日から月末まで）
  for (let i = 0; i < days; i += 1) {
    parts.push(createSvg('text', { x: x(i), y: bottom + 16, 'text-anchor': 'middle', class: 'day-label' }, String(i + 1)));
  }

  // 5. 今月の棒
  now.forEach((value, i) => {
    if (value === 0) return;
    parts.push(createSvg('rect', { x: x(i) - slot * 0.35, y: y(value), width: slot * 0.7, height: bottom - y(value), class: 'day-bar' }));
  });
  // 6. 先月の線
  const hasPrevious = previous.some((v) => v > 0);
  if (hasPrevious) {
    const points = before.map((value, i) => `${x(i)},${y(value)}`).join(' ');
    parts.push(createSvg('polyline', { points, class: 'day-line' }));
  }

  // 7. 押したときに金額が出るように、透明な四角を重ねる
  // 日付の列を押すと、その日の金額を下に表示する
  for (let i = 0; i < days; i += 1) {
    const hit = createSvg('rect', { x: left + slot * i, y: 0, width: slot, height: bottom, class: 'day-hit' });
    const show = () => {
      const last = i < previous.length ? formatYen(previous[i]) : 'なし';
      $('day-detail').textContent = `${i + 1}日: 今月 ${formatYen(now[i])} ／ 先月 ${last}`;
    };
    hit.addEventListener('click', show);
    hit.addEventListener('pointerenter', show);
    parts.push(hit);
  }

  // 8. 作った部品をまとめて、画面に置く
  const svg = createSvg('svg', { viewBox: `0 0 ${width} ${chartHeight}`, width, height: chartHeight, role: 'img', 'aria-label': '日ごとの支出のグラフ' });
  svg.append(...parts);
  $('day-chart').replaceChildren(svg);

  // 目盛りを超えた日は、金額を文字で示す
  const over = [];
  now.forEach((v, i) => v > top && over.push(`${i + 1}日の今月 ${formatYen(v)}`));
  before.forEach((v, i) => v > top && over.push(`${i + 1}日の先月 ${formatYen(v)}`));
  const notes = over.length ? [`目盛りを超えた分: ${over.join('、')}`] : [];
  // 先月のほうが日数が多いとき、はみ出した日は文字で示す
  previous.slice(days).forEach((v, i) => v > 0 && notes.push(`先月${days + i + 1}日の支出は${formatYen(v)}です。`));
  if (!hasPrevious) {
    const name = $('filter').value;
    notes.push(name ? `先月の${name}の支出はありません。` : '先月の支出の記録はありません。');
  }
  $('day-note').textContent = notes.join(' ');
  $('day-detail').textContent = 'グラフを押すと、その日の金額が出ます。';
}

// カテゴリ別の先月比。今月と先月を横棒で並べる。
// 一番大きい金額を横幅100%として、ほかの棒の長さを割合で決める。
function showCompare(items, hasPrevious) {
  const max = Math.max(1, ...items.flatMap((item) => [item.now, item.previous]));
  $('compare-note').textContent = !items.length ? '比べる支出がありません。' : hasPrevious ? '' : '先月の記録はありません。';
  $('compare').replaceChildren(
    ...items.map((item) => {
      const bars = createText('div', 'bars', '');
      for (const [className, value] of [['bar now', item.now], ['bar before', item.previous]]) {
        const bar = createText('span', className, '');
        bar.style.width = `${(value / max) * 100}%`;
        bars.append(bar);
      }
      const diff = hasPrevious ? formatDiff(item.now, item.previous) : null;
      const color = !diff || diff.direction === 'same' ? '' : diff.direction === 'down' ? 'good' : 'bad';
      const change = diff ? diff.text.replace(/（.*）/, '') : ''; // 狭いので割合は省く

      const row = document.createElement('li');
      row.title = `${item.category}: 今月 ${formatYen(item.now)} ／ 先月 ${formatYen(item.previous)}`;
      row.append(
        createText('span', 'compare-name', item.category),
        bars,
        createText('span', 'compare-now', formatYen(item.now)),
        createText('span', `compare-diff ${color}`, change),
      );
      return row;
    }),
  );
}

// KPI（大事な数字）の先月比を表示する。
// 支出は増えると悪い（赤）、収入と残高は増えると良い（緑）。
function showDiff(key, now, previous, hasPrevious) {
  const element = $(`diff-${key}`);
  if (!hasPrevious) {
    element.textContent = '先月の記録なし';
    element.className = '';
    return;
  }
  const { text, direction } = formatDiff(now, previous);
  const good = key === 'expense' ? 'down' : 'up';
  element.textContent = text;
  element.className = direction === 'same' ? '' : direction === good ? 'good' : 'bad';
}
