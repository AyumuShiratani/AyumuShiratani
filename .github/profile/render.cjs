const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
require("tsx/cjs");
const { Card } = require("./trophy/src/card.ts");
const { COLORS } = require("./trophy/src/theme.ts");
const { TrophyList } = require("./trophy/src/trophy_list.ts");
const { calculateRank } = require("./node_modules/@stats-organization/github-readme-stats-core/build/calculateRank.js");
const { renderStatsCard } = require("./node_modules/@stats-organization/github-readme-stats-core/build/cards/stats.js");
const { renderTopLanguages } = require("./node_modules/@stats-organization/github-readme-stats-core/build/cards/top-languages.js");
const { getLanguageColor } = require("./node_modules/@stats-organization/github-readme-stats-core/build/common/languageColors.js");

const { stats, languages } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const output = process.argv[3];
mkdirSync(output, { recursive: true });
function save(file, svg) {
  if (!svg.trimStart().startsWith("<svg") || /NaN|undefined|Something went wrong/.test(svg)) {
    throw new Error(`Invalid ${file}`);
  }
  writeFileSync(join(output, file), svg);
}

const style = {
  theme_dark: "dracula", title_color_light: "a33571", text_color_light: "402e41",
  bg_color_light: "fff0fa", hide_border: true, border_radius: 12, disable_animations: true,
};
const rank = calculateRank({
  all_commits: false, commits: stats.totalCommits, prs: stats.totalPRs,
  issues: stats.totalIssues, reviews: stats.totalReviews, stars: stats.totalStars,
  followers: stats.totalFollowers, repos: stats.totalRepositories,
});
save("stats.svg", renderStatsCard({ ...stats, name: process.env.GITHUB_REPOSITORY_OWNER, rank }, {
  ...style, custom_title: "GitHub Activity", show_icons: true, icon_color_light: "c45a24",
  hide_rank: true, hide: ["commits", "contribs", "stars"], show: ["contributions", "prs_merged"],
  number_format: "long", card_width: 350, line_height: 34,
}));
const byLines = Object.entries(languages).map(([name, size]) => ({
  name, size, color: getLanguageColor(name),
}));
save("top-langs.svg", renderTopLanguages(byLines, {
  ...style, layout: "donut", langs_count: 5, custom_title: "Top 5 Languages by Line Count",
}));

const created = new Date(stats.createdAt);
const age = Date.now() - created.getTime();
const trophies = {
  ...stats,
  totalPullRequests: stats.totalPRs,
  totalStargazers: stats.totalStars,
  languageCount: Object.keys(languages).length,
  durationYear: new Date(age).getUTCFullYear() - 1970,
  durationDays: Math.floor(age / (100 * 86400000)), // Experience awards one point per 100 days.
  ancientAccount: Number(created.getUTCFullYear() <= 2010),
  ogAccount: Number(created.getUTCFullYear() <= 2008),
  joined2020: Number(created.getUTCFullYear() === 2020),
};
const visible = new TrophyList(trophies);
visible.filterByHidden();
const compactColumns = visible.length % 4 === 1 ? 3 : 4;
for (const [filename, columns] of [["trophies.svg", -1], ["trophies-compact.svg", compactColumns]]) {
  const card = new Card([], [], columns, 10, 115, 10, 10, false, false);
  save(filename, card.render(trophies, COLORS.dark_lover));
}
