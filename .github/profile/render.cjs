const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
require("tsx/cjs");
const { TrophyList } = require("./trophy/src/trophy_list.ts");
const { planRoute } = require("./route.cjs");
// Outlines of the two headings in Pinyon Script (see OFL.txt), so that they need no installed font.
const titles = require("./titles.json");

const { stats, languages, calendar } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const output = process.argv[3];

const TEXT = "#6b3a55", STRONG = "#b03f77", SOFT = "#a8557f";
const ROWS = ["#f38db5", "#b79cec", "#ffb48f", "#86d3ba", "#f3cf66"];
const LEVELS = ["#f8e6ef", "#fbcadd", "#f6a3c5", "#ec76aa", "#cf4687"]; // Index: contribution level.
const TIARAS = { // Metal and gem, by the first letter of the rank.
  S: ["#e7b95a", "#f0679f"], A: ["#e77faa", "#ea5590"], B: ["#74c7ab", "#3fb491"],
  C: ["#a98be0", "#9a78e8"], "?": ["#c9b3c3", "#d3c6d2"],
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FONT = "'Hiragino Maru Gothic ProN','Hiragino Sans',sans-serif";

const n = value => String(Math.round(value * 100) / 100);
const escape = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const sum = values => values.reduce((total, value) => total + value, 0);
const group = (x, y, scale, body) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})">${body}</g>`;
const heart = (x, y, scale, fill) =>
  `<use href="#heart" transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})" fill="${fill}"/>`;
const circle = (x, y, r, fill, stroke, width) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d, stroke, width) =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const rect = (x, y, width, height, radius, attributes) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" rx="${radius}" ${attributes}/>`;
const text = (x, y, value, size, fill, weight = 400, anchor = "start", attributes = "") =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}" ${attributes}>${escape(value)}</text>`;
const title = (x, y, name) =>
  `<path d="${titles[name]}" transform="translate(${x} ${y})" fill="${STRONG}" stroke="${STRONG}" stroke-width=".5"/>`;
const panel = (x, y, width, height) =>
  rect(x + 1, y + 1, width - 2, height - 2, 18, 'fill="#fff6fb" stroke="#f7c6dc" stroke-width="2"') +
  rect(x + 6, y + 6, width - 12, height - 12, 13,
    'fill="none" stroke="#f7c6dc" stroke-width="1.2" stroke-dasharray="1 6" stroke-linecap="round"');

function tiara(x, y, scale, rank) {
  const [metal, gem] = TIARAS[rank[0]] ?? TIARAS["?"];
  const mirrored = body => `${body}<g transform="scale(-1 1)">${body}</g>`;
  const sides = (points, draw) => points.map(([px, py, r]) => draw(px, py, r) + draw(-px, py, r)).join("");
  const jewel = (px, py, r) => circle(px, py, r, gem, metal, 1.3) +
    `<circle cx="${n(px - r * 0.3)}" cy="${n(py - r * 0.35)}" r="${n(r * 0.28)}" fill="#fff" opacity=".85"/>`;
  const star = (size, fill) => `<use href="#star" transform="translate(0 -30) scale(${size})" fill="${fill}"/>`;
  return group(x, y, scale,
    mirrored(line("M1 1C4-6 10-19 18-15C24-11.5 20-3.5 15.5-5.5C12.5-7.2 14.8-11 17-9.4" +
      "M13 4C19 3 21-9 28-6.5C33.5-4 30.5 3 26.5 1.4C24 0 26-3.2 28-1.9" +
      "M25 6.5C30 6 30.5-.6 35-.2C39 1 37 6.6 34 5.4", metal, 2.3)) +
    line("M0-1C-10-8-13-20-6-23.5C-2.5-25-.4-22 0-20C.4-22 2.5-25 6-23.5C13-20 10-8 0-1Z", metal, 2.4) +
    heart(0, -13.5, 6.4, gem) + line("M-4-15.9C-3.8-17.3-2.9-17.9-1.9-17.7", "#fff", 1.3) +
    sides([[18.4, -19, 2], [28.6, -10.4, 1.8], [35.6, -3.8, 1.5]], (px, py, r) => circle(px, py, r, "#fff", metal, 1.5)) +
    sides([[8.6, 0.6, 2.1], [21.6, 3.6, 1.8]], jewel) +
    line("M-36 14Q0-4 36 14", metal, 7.4) +
    // Slightly more than 16 dashes, so that the bead at the far end is drawn too.
    '<path d="M-36 14Q0-4 36 14" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" pathLength="16.03" stroke-dasharray="0 1"/>' +
    star(6.5, metal) + star(3.6, "#fff"));
}

const rabbit = '<g fill="#fff" stroke="#dd86ab" stroke-width="2.4">' +
  '<ellipse cx="-9" cy="-19" rx="6.5" ry="15" transform="rotate(-8 -9 -19)"/>' +
  '<ellipse cx="9" cy="-19" rx="6.5" ry="15" transform="rotate(8 9 -19)"/><ellipse cy="6" rx="21" ry="17.5"/></g>' +
  '<g fill="#fbb6cf"><ellipse cx="-9" cy="-20" rx="2.6" ry="9" transform="rotate(-8 -9 -20)"/>' +
  '<ellipse cx="9" cy="-20" rx="2.6" ry="9" transform="rotate(8 9 -20)"/></g>' +
  '<g fill="#6b3a55"><circle cx="-8" cy="5" r="2.9"/><circle cx="8" cy="5" r="2.9"/></g>' +
  '<ellipse cy="10.5" rx="2.6" ry="1.9" fill="#ec76aa"/>';

// Every section returns its markup and height, so that build() can stack them.
function divider(width) {
  const middle = width / 2;
  const length = Math.min(222, middle - 60);
  const dots = start => `<path d="M${start} 16h${length}" stroke="#f7c6dc" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 7"/>`;
  return dots(middle - 51 - length) + dots(middle + 51) +
    heart(middle - 25, 16, 7, LEVELS[1]) + heart(middle, 16, 10, ROWS[0]) + heart(middle + 25, 16, 7, LEVELS[1]);
}

function records(x, y, width) {
  const rows = [["Contributions", stats.totalContributions], ["Pull Requests", stats.totalPRs],
    ["Merged PRs", stats.totalPRsMerged], ["Issues", stats.totalIssues]];
  return panel(x, y, width, 236) + title(x + 30, y + 44, "Royal Records") + rows.map(([label, value], i) => {
    const row = y + 80 + i * 39;
    return heart(x + 40, row - 5, 9, ROWS[i]) + text(x + 62, row, label, 16, TEXT) +
      text(x + width - 30, row, value.toLocaleString("en-US"), 20, STRONG, 700, "end") +
      (i < rows.length - 1 ? `<path d="M${x + 62} ${row + 13}H${x + width - 30}" stroke="#f9dbe8" stroke-width="1.5"/>` : "");
  }).join("");
}

function topLanguages(x, y, width) {
  const top = Object.entries(languages).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const total = sum(top.map(([, lines]) => lines));
  const middle = x + width - 94;
  const circumference = 2 * Math.PI * 50;
  const room = middle - 100 - 58 - (x + 57); // Leaves a gap before the percentage column.
  let turned = 0;
  return panel(x, y, width, 236) + title(x + 30, y + 44, "Magic Languages") +
    text(x + width - 28, y + 42, "Top 5 by line count", 12, SOFT, 400, "end") +
    top.map(([name, lines], i) => {
      const row = y + 81 + i * 32;
      const arc = lines / total * circumference;
      const slice = `<circle cx="${middle}" cy="${y + 138}" r="50" fill="none" stroke="${ROWS[i]}" stroke-width="22" ` +
        `stroke-dasharray="${n(top.length > 1 ? Math.max(arc - 2.5, 1) : arc)} ${n(circumference)}" ` +
        `stroke-dashoffset="${n(-turned)}" transform="rotate(-90 ${middle} ${y + 138})"/>`;
      turned += arc;
      const squeeze = name.length * 8.5 > room ? `textLength="${n(room)}" lengthAdjust="spacingAndGlyphs"` : "";
      return heart(x + 39, row - 5, 8, ROWS[i]) + text(x + 57, row, name, 15, TEXT, 400, "start", squeeze) +
        text(middle - 100, row, `${(lines / total * 100).toFixed(1)}%`, 15, STRONG, 700, "end") + slice;
    }).join("") + tiara(middle, y + 136, 0.72, "S");
}

function listTrophies() {
  const created = new Date(stats.createdAt);
  const age = Date.now() - created.getTime();
  const list = new TrophyList({
    ...stats,
    totalPullRequests: stats.totalPRs,
    totalStargazers: stats.totalStars,
    languageCount: Object.keys(languages).length,
    durationYear: new Date(age).getUTCFullYear() - 1970,
    durationDays: Math.floor(age / (100 * 86400000)), // Experience awards one point per 100 days.
    ancientAccount: Number(created.getUTCFullYear() <= 2010),
    ogAccount: Number(created.getUTCFullYear() <= 2008),
    joined2020: Number(created.getUTCFullYear() === 2020),
  });
  list.filterByHidden();
  list.sortByRank();
  const units = { MultiLanguage: " langs", Experience: "pt" };
  return list.getArray.map(({ title: name, rank, bottomMessage }) => ({
    name,
    rank: rank === "SECRET" ? "S" : rank,
    score: bottomMessage.replace(/pt$/, "") + (units[name] ?? ""),
  }));
}

function trophies(y, width, compact) {
  const list = listTrophies();
  // Avoid a single trophy in the last row.
  const columns = compact ? (list.length % 3 === 1 ? 4 : 3) : (list.length > 9 ? Math.ceil(list.length / 2) : list.length);
  const cell = (width - 12) / columns;
  const height = Math.ceil(list.length / columns) * 122 + 18;
  const [nameSize, scoreSize] = compact ? [columns > 3 ? 13 : 14, 13] : [11.5, 11];
  return { height, svg: panel(0, y, width, height) + list.map(({ name, rank, score }, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, list.length - row * columns);
    const x = width / 2 + cell * (i % columns - (inRow - 1) / 2);
    const top = y + row * 122;
    return tiara(x, top + 50, 1.02, rank) + text(x, top + 88, rank, 17, STRONG, 800, "middle") +
      text(x, top + 106, name, nameSize, TEXT, 600, "middle") + text(x, top + 123, score, scoreSize, SOFT, 400, "middle");
  }).join("") };
}

// Seconds. The rabbit rests at the start, collects, returns, and the hearts go back to their days.
const STEP = 0.1, REST = 0.6, DROP = 0.75, ENDING = 1.9;

function contributions(y, width, parts) {
  const perPart = Math.ceil(calendar.length / parts);
  const PART_ROWS = 9; // Seven days and two empty rows between the parts.
  const step = (width - 74) / (perPart - 1);
  const rows = 7 + (parts - 1) * PART_ROWS;
  const at = ([column, row]) => [37 + column * step, y + 46 + row * step];
  const size = step * 0.46;

  const hearts = [];
  let days = "", months = "";
  calendar.forEach((week, index) => {
    const part = Math.floor(index / perPart);
    const column = index % perPart;
    const month = week[0].date.slice(5, 7);
    // Labels at either end would leave the card.
    if (index > 1 && index < calendar.length - 2 && month !== calendar[index - 1][0].date.slice(5, 7)) {
      const [x, top] = at([column, part * PART_ROWS]);
      months += text(x, top - 12, MONTHS[Number(month) - 1], parts > 1 ? 13 : 10.5, SOFT, 400, "middle");
    }
    for (const { weekday, level } of week) {
      const row = part * PART_ROWS + weekday;
      days += heart(...at([column, row]), size, LEVELS[0]);
      if (level) hearts.push({ x: column, y: row, level });
    }
  });

  const { path, picked } = planRoute(hearts, perPart, rows);
  const lap = REST + (path.length - 1) * STEP + ENDING;
  const percent = seconds => `${n(seconds / lap * 100)}%`;
  const place = ([x, top], scale) => `transform:translate(${n(x)}px,${n(top)}px)${scale ? ` scale(${n(scale)})` : ""}`;

  const trayTop = at([0, rows - 1])[1] + 27;
  const perRow = Math.floor((width - 90) / 9.8);
  const trayHeight = Math.max(1, Math.ceil(picked.length / perRow)) * 13 + 11;
  const tray = rect(29, trayTop, width - 58, trayHeight, 12, 'fill="#fff" stroke="#f7c6dc" stroke-width="1.5"');

  let css = "", moving = "";
  picked.forEach(({ step: index, heart: { x, y: row, level } }, i) => {
    const day = at([x, row]);
    const slot = [45 + i % perRow * (width - 90) / (perRow - 1), trayTop + 12 + Math.floor(i / perRow) * 13];
    const time = REST + index * STEP;
    css += `@keyframes h${i}{0%,${percent(time - 0.05)}{${place(day, size)}}${percent(time + 0.12)}{${place(day, size * 1.7)}}` +
      `${percent(time + DROP)},${percent(lap - 1.3)}{${place(slot, 4.9)}}${percent(lap - 0.2)},100%{${place(day, size)}}}`;
    moving += `<use href="#heart" class="a" fill="${LEVELS[level]}" style="animation-name:h${i};${place(day, size)}"/>`;
  });

  // Only the corners of the route need a keyframe.
  const corners = path.map((cell, i) => ({ cell, i })).filter(({ cell, i }) => i > 0 && (i === path.length - 1 ||
    path[i + 1][0] - cell[0] !== cell[0] - path[i - 1][0] || path[i + 1][1] - cell[1] !== cell[1] - path[i - 1][1]));
  css += `@keyframes run{0%,${percent(REST)}{${place(at(path[0]))}}` +
    corners.map(({ cell, i }) => `${percent(REST + i * STEP)}{${place(at(cell))}}`).join("") +
    `100%{${place(at(path.at(-1)))}}}`;
  css += `.a,.r{animation:${n(lap)}s linear infinite}.r{animation-name:run}` +
    "@media (prefers-reduced-motion:reduce){.a{animation:none!important}.r{display:none}}";
  // Negative delays keep the followers in place from the first frame.
  const followers = [[2.9, 0.3, "#d9c9f8"], [2, 0.38, "#c3aaf2"], [1.1, 0.46, "#a78be8"]].map(([behind, scale, fill]) =>
    `<g class="r" style="animation-delay:${n(behind * STEP - lap)}s">${heart(0, 0, step * scale, fill)}</g>`).join("");

  const height = trayTop + trayHeight + 20 - y;
  return { height, svg: `<style>${css}</style>` + panel(0, y, width, height) + days + months + tray + followers + moving +
    `<g class="r">${group(0, -1, step * 0.032, rabbit)}</g>` };
}

function build(width, compact) {
  let body = divider(width);
  let y = 46;
  if (compact) {
    body += records(0, y, width) + topLanguages(0, y + 252, width);
    y += 504;
  } else {
    body += records(0, y, 415) + topLanguages(431, y, 415);
    y += 254;
  }
  const cards = trophies(y, width, compact);
  y += cards.height + 18;
  const activity = contributions(y, width, compact ? 2 : 1);
  const height = Math.ceil(y + activity.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}">` +
    '<defs><path id="heart" d="M0 .9C-1.35 0-1.05-.9-.48-.9C-.18-.9 0-.68 0-.5C0-.68 .18-.9 .48-.9C1.05-.9 1.35 0 0 .9Z"/>' +
    '<path id="star" d="M0-1C.12-.25.25-.12 1 0C.25.12.12.25 0 1C-.12.25-.25.12-1 0C-.25-.12-.12-.25 0-1Z"/></defs>' +
    `${body}${cards.svg}${activity.svg}</svg>`;
}

mkdirSync(output, { recursive: true });
for (const [file, svg] of [["profile.svg", build(846, false)], ["profile-compact.svg", build(480, true)]]) {
  if (/NaN|undefined|Infinity/.test(svg)) throw new Error(`Invalid ${file}`);
  writeFileSync(join(output, file), svg);
}
