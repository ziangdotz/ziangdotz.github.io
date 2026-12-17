#!/usr/bin/env node
/**
 * Refresh the committed snapshot of public GitHub repositories.
 *
 *   node scripts/repos.cjs                    # fetch from api.github.com
 *   HTTPS_PROXY=http://127.0.0.1:7890 node scripts/repos.cjs
 *   node scripts/repos.cjs --file repos.json  # parse a saved API response
 *
 * The homepage never calls GitHub at runtime: this script writes the committed
 * snapshot `assets/data/repos.json`, and `scripts/sync.cjs` renders the project
 * cards from it during `npm run build`. Generated HTML is build output and is
 * not committed; CI stays offline.
 *
 * Only fields the cards actually use are kept, so the snapshot stays small and
 * a schema change upstream shows up here rather than in the markup.
 */
const fs = require('node:fs');
const path = require('node:path');
const { get, getStatus } = require('./lib/http.cjs');

const USER = 'ziangdotz';
const SOURCE = `https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`;
const OUTPUT = 'assets/data/repos.json';
const root = path.join(__dirname, '..');
/* Sparkline window: 26 weeks reads as a trend without crowding the row. */
const WEEKS = 26;

const argv = process.argv.slice(2);
const fileFlag = argv.indexOf('--file');
const localFile = fileFlag === -1 ? null : argv[fileFlag + 1];

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function pick(repo) {
  return {
    name: repo.name,
    description: repo.description || '',
    language: repo.language || '',
    topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 6) : [],
    stars: repo.stargazers_count || 0,
    forks: repo.forks_count || 0,
    archived: Boolean(repo.archived),
    fork: Boolean(repo.fork),
    homepage: repo.homepage || '',
    license: repo.license && repo.license.spdx_id ? repo.license.spdx_id : '',
    pushed: String(repo.pushed_at || '').slice(0, 10),
    url: repo.html_url,
  };
}

function parse(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data)) throw new Error('expected an array of repositories');

  const repos = data
    .filter((repo) => repo && typeof repo.name === 'string')
    /* Forks stay out: they are other people's work. Archived repositories do
       appear — they are still worth reading — but sort to the end. */
    .filter((repo) => !repo.fork)
    .map(pick)
    .sort((a, b) => {
      if (a.archived !== b.archived) return a.archived ? 1 : -1;
      return b.pushed.localeCompare(a.pushed) || a.name.localeCompare(b.name);
    });

  if (!repos.length) throw new Error('no public repositories found');
  return repos;
}

async function main() {
  const text = localFile ? fs.readFileSync(localFile, 'utf8') : await get(SOURCE, {
    headers: { Accept: 'application/vnd.github+json' },
  });

  const repos = parse(text);

  /* Commit activity per repo, 52 weekly buckets. GitHub computes these stats
     lazily, so a fresh repo answers 202 and needs a retry; a repo with no
     history can stay 202 forever, in which case the sparkline is simply
     omitted rather than faked. */
  if (!localFile) {
    for (const repo of repos) {
      repo.weekly = await weeklyCommits(repo.name);
    }
  }

  const target = path.join(root, OUTPUT);
  const json = `{\n  "source": ${JSON.stringify(SOURCE)},\n  "fetched": ${JSON.stringify(
    today()
  )},\n  "repos": [\n${repos.map((repo) => `    ${JSON.stringify(repo)}`).join(',\n')}\n  ]\n}\n`;

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, json, 'utf8');
  const withStats = repos.filter((repo) => repo.weekly).length;
  console.log(
    `Wrote ${OUTPUT}: ${repos.length} repositories (${withStats} with commit history): ` +
      repos.map((r) => r.name).join(', ') + '.'
  );
}

/**
 * 52 weekly commit counts, or null when GitHub has not computed them yet.
 * Returns the trailing 26 weeks: enough to read a trend, small enough to embed.
 */
async function weeklyCommits(name) {
  const url = `https://api.github.com/repos/${USER}/${name}/stats/participation`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { status, body } = await getStatus(url, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (status === 200) {
      const data = JSON.parse(body);
      if (!Array.isArray(data.all)) return null;
      return data.all.slice(-WEEKS);
    }
    if (status !== 202) return null;
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  return null;
}

main().catch((error) => {
  console.error(`Could not refresh ${OUTPUT}: ${error.message}`);
  console.error(
    'Fetch https://api.github.com/users/ziangdotz/repos?per_page=100 and run ' +
      '`node scripts/repos.cjs --file <path>` instead.'
  );
  process.exit(1);
});
