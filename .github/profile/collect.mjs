// This step alone has GH_TOKEN. Never log API responses or pass repository data to renderers.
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
  if (errors?.length || !data?.viewer) throw new Error("Incomplete GitHub statistics.");
  return data.viewer;
}

const user = await query(`{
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
const calendars = await query(`{ viewer { ${years.join("\n")} } }`);
const totalContributions = Object.values(calendars).reduce(
  (sum, year) => sum + year.contributionCalendar.totalContributions, 0
);

const languages = Object.create(null);
let totalRepositories = 0;
let totalStars = 0;
let hasPrivate = false;
let after = null;
do {
  const { repositories } = await query(`query($after: String) {
    viewer {
      repositories(first: 50, after: $after, ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]) {
        pageInfo { hasNextPage endCursor }
        nodes {
          owner { id }
          visibility isFork stargazerCount
          languages(first: 100, orderBy: {field: SIZE, direction: DESC}) {
            edges { size node { name color } }
          }
        }
      }
    }
  }`, { after });
  for (const repo of repositories.nodes) {
    if (repo.visibility !== "PUBLIC") hasPrivate = true;
    // Stars and repository trophies measure ownership. Languages include shared projects.
    if (repo.owner.id === user.id) {
      totalRepositories++;
      totalStars += repo.stargazerCount;
    }
    if (repo.isFork) continue;
    for (const { size, node: { name, color } } of repo.languages.edges) {
      languages[name] ??= { name, color, size: 0 };
      languages[name].size += size;
    }
  }
  after = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null;
} while (after);

if (!hasPrivate) throw new Error("No private repositories visible. Check GH_TOKEN access.");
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
await writeFile(process.argv[2], JSON.stringify({ stats, languages }), { mode: 0o600 });
