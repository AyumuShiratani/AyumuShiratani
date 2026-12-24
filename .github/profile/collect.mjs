// Keep repository metadata and source within the collection step.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";

const { GH_TOKEN, GITHUB_REPOSITORY_OWNER } = process.env;
if (!GH_TOKEN) throw new Error("GH_TOKEN is required for private statistics.");

async function query(fields, variables) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    redirect: "error",
    headers: { Authorization: `Bearer ${GH_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: fields, variables }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`GitHub API returned HTTP ${response.status}.`);
  const { data, errors } = await response.json();
  if (errors?.length || !data) throw new Error("Incomplete GitHub statistics.");
  return data;
}

const { viewer: user } = await query(`{
  viewer {
    id login createdAt
    followers { totalCount }
    organizations(first: 1) { totalCount }
    issues(first: 1) { totalCount }
    pullRequests(first: 1) { totalCount }
    merged: pullRequests(first: 1, states: MERGED) { totalCount }
    contributionsCollection {
      contributionYears
      totalCommitContributions
      totalPullRequestReviewContributions
      contributionCalendar { weeks { contributionDays { date weekday contributionLevel } } }
    }
  }
}`);
if (user.login.toLowerCase() !== GITHUB_REPOSITORY_OWNER.toLowerCase()) {
  throw new Error("GH_TOKEN must belong to the profile owner.");
}

// GitHub limits each contribution calendar to one year.
const years = user.contributionsCollection.contributionYears.map(year => `
  y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") {
    contributionCalendar { totalContributions }
  }`);
const { viewer: calendars } = await query(`{ viewer { ${years.join("\n")} } }`);
const totalContributions = Object.values(calendars).reduce(
  (sum, year) => sum + year.contributionCalendar.totalContributions, 0
);

// Pass on the level that GitHub shows for each day, not the count behind it.
const levels = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
const calendar = user.contributionsCollection.contributionCalendar.weeks.map(week =>
  week.contributionDays.map(({ date, weekday, contributionLevel }) => {
    const level = levels.indexOf(contributionLevel);
    if (level < 0) throw new Error("Unknown contribution level.");
    return { date, weekday, level };
  }));

// Pin both the paginated author lookup and blame to the same default-branch revision.
async function authoredCommits(commit) {
  const ids = [];
  let after = null;
  do {
    const { node } = await query(`query($commit: ID!, $author: ID!, $after: String) {
      node(id: $commit) {
        ... on Commit {
          history(first: 100, after: $after, author: {id: $author}) {
            nodes { oid author { user { id } } }
            pageInfo { hasNextPage endCursor }
          }
        }
      }
    }`, { commit: commit.id, author: user.id, after });
    for (const item of node.history.nodes) {
      if (item.author?.user?.id === user.id) ids.push(item.oid);
    }
    const page = node.history.pageInfo;
    after = page.hasNextPage ? page.endCursor : null;
  } while (after);
  return ids;
}

const blameScript = fileURLToPath(new URL("./blame.py", import.meta.url));
const languages = Object.create(null);
async function countLanguages(repo) {
  const head = repo.defaultBranchRef?.target;
  if (repo.isFork || !head?.oid) return;
  const commits = await authoredCommits(head);
  if (!commits.length) return;

  // Send private metadata to the worker through stdin, keeping it out of Actions logs.
  const input = JSON.stringify({ repository: repo.nameWithOwner, revision: head.oid, commits });
  let counts;
  try {
    counts = JSON.parse(execFileSync("python3", ["-B", blameScript], {
      input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
    }));
  } catch {
    throw new Error("Source attribution failed. Keeping the previous profile images.");
  }
  for (const [name, lines] of Object.entries(counts)) {
    languages[name] = (languages[name] ?? 0) + lines;
  }
}

let totalRepositories = 0;
let totalStars = 0;
let hasPrivate = false;
let after = null;
do {
  const { viewer: { repositories } } = await query(`query($after: String) {
    viewer {
      repositories(first: 50, after: $after, ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]) {
        pageInfo { hasNextPage endCursor }
        nodes {
          owner { id }
          visibility isFork stargazerCount nameWithOwner
          defaultBranchRef { target { ... on Commit { id oid } } }
        }
      }
    }
  }`, { after });
  for (const repo of repositories.nodes) {
    if (repo.visibility !== "PUBLIC") hasPrivate = true;
    // Stars and repository trophies measure ownership, not authorship.
    if (repo.owner.id === user.id) {
      totalRepositories++;
      totalStars += repo.stargazerCount;
    }
    await countLanguages(repo);
  }
  after = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null;
} while (after);

if (!hasPrivate) throw new Error("No private repositories visible. Check GH_TOKEN access.");
if (!Object.keys(languages).length) throw new Error("No attributed source lines found.");
const stats = {
  totalContributions, totalRepositories, totalStars,
  totalCommits: user.contributionsCollection.totalCommitContributions,
  totalReviews: user.contributionsCollection.totalPullRequestReviewContributions,
  totalPRs: user.pullRequests.totalCount,
  totalPRsMerged: user.merged.totalCount,
  totalIssues: user.issues.totalCount,
  totalFollowers: user.followers.totalCount,
  totalOrganizations: user.organizations.totalCount,
  createdAt: user.createdAt,
};
await writeFile(process.argv[2], JSON.stringify({ stats, languages, calendar }), { mode: 0o600 });
