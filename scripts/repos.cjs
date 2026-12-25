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
 *
 * Each repository also carries its latest commit SHA (`commit`, full 40 hex),
 * fetched from the commits endpoint. Cards show the conventional 7-character
 * short id; a transient fetch failure keeps the previous snapshot's id rather
 * than blanking the line.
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
const SHA = /^[0-9a-f]{40}$/;

/* Actions injects a read-only token; use it only to lift the API rate limit.
   Local runs keep working unauthenticated. The token is never written out. */
const token = String(process.env.GITHUB_TOKEN || '').trim();
const API_HEADERS = {
  Accept: 'application/vnd.github+json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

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
    commit: '',
  };
}

/** Pull the latest commit SHA out of a `commits?per_page=1` response. */
function parseCommit(text) {
  try {
    const data = JSON.parse(text);
    const sha = Array.isArray(data) && data[0] && data[0].sha;
    return typeof sha === 'string' && SHA.test(sha) ? sha : '';
  } catch {
    return '';
  }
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
  const target = path.join(root, OUTPUT);
  /* Keep the previous commit ids so a single failed API call does not erase
     the line the card was already showing. */
  const previous = {};
  try {
    const old = JSON.parse(fs.readFileSync(target, 'utf8'));
    for (const repo of old.repos || []) {
      if (repo && repo.name && typeof repo.commit === 'string' && SHA.test(repo.commit)) {
        previous[repo.name] = repo.commit;
      }
    }
  } catch {
    /* No usable snapshot yet; the commits endpoint will fill it in. */
  }

  const text = localFile ? fs.readFileSync(localFile, 'utf8') : await get(SOURCE, {
    headers: API_HEADERS,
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

  /* Latest commit per repo. Offline parses (`--file`) keep the committed id. */
  for (const repo of repos) {
    repo.commit = localFile
      ? previous[repo.name] || ''
      : (await latestCommit(repo.name)) || previous[repo.name] || '';
  }

  const json = `{\n  "source": ${JSON.stringify(SOURCE)},\n  "fetched": ${JSON.stringify(
    today()
  )},\n  "repos": [\n${repos.map((repo) => `    ${JSON.stringify(repo)}`).join(',\n')}\n  ]\n}\n`;

  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
  const withStats = repos.filter((repo) => repo.weekly).length;
  const withCommits = repos.filter((repo) => repo.commit).length;
  const summary =
    `${repos.length} repositories (${withStats} with commit history, ` +
    `${withCommits} with latest commit): ${repos.map((r) => r.name).join(', ')}.`;
  if (current === json) {
    console.log(`Unchanged ${OUTPUT}: ${summary}`);
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, json, 'utf8');
  console.log(`Wrote ${OUTPUT}: ${summary}`);
}

/** Full SHA of the latest commit on the repository's default branch. */
async function latestCommit(name) {
  const url = `https://api.github.com/repos/${USER}/${name}/commits?per_page=1`;
  try {
    const { status, body } = await getStatus(url, {
      headers: API_HEADERS,
    });
    return status === 200 ? parseCommit(body) : '';
  } catch {
    return '';
  }
}

/**
 * 52 weekly commit counts, or null when GitHub has not computed them yet.
 * Returns the trailing 26 weeks: enough to read a trend, small enough to embed.
 */
async function weeklyCommits(name) {
  const url = `https://api.github.com/repos/${USER}/${name}/stats/participation`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { status, body } = await getStatus(url, {
      headers: API_HEADERS,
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

if (require.main === module) {
  main().catch((error) => {
    console.error(`Could not refresh ${OUTPUT}: ${error.message}`);
    console.error(
      'Fetch https://api.github.com/users/ziangdotz/repos?per_page=100 and run ' +
        '`node scripts/repos.cjs --file <path>` instead.'
    );
    process.exit(1);
  });
}

module.exports = { USER, SOURCE, OUTPUT, parse, parseCommit };
