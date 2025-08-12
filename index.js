// This script fetches a user's last commit from GitHub using GraphQL
// Usage: node index.js <github_username> <user_email>


import fetch from 'node-fetch';
import fs from 'fs';

// Simple .env loader for Node.js ESM
const envPath = new URL('.env', import.meta.url).pathname;
if (fs.existsSync(envPath)) {
  const env = fs.readFileSync(envPath, 'utf-8');
  env.split('\n').forEach(line => {
    const [key, value] = line.split('=');
    if (key && value) process.env[key] = value.trim();
  });
}

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
if (!GITHUB_TOKEN) {
  console.error('Error: Please set your GITHUB_TOKEN in a .env file or environment variable.');
  process.exit(1);
}


const usernames = process.argv.slice(2);
if (usernames.length === 0) {
  console.error('Usage: node index.js <github_username1> <github_username2> ...');
  process.exit(1);
}

function buildQuery(usernames) {
  return `query {
    ${usernames.map(u => {
      // Sanitize alias: only letters, digits, underscores, and prefix with 'u_' to avoid starting with a digit
      const alias = 'u_' + u.replace(/[^a-zA-Z0-9_]/g, '');
      return `
        ${alias}: user(login: "${u}") {
          contributionsCollection {
            commitContributionsByRepository(maxRepositories: 1) {
              repository { nameWithOwner }
              contributions(first: 1) {
                nodes { commitCount occurredAt }
              }
            }
          }
        }
      `;
    }).join('')}
  }`;
}

// ...existing code...

async function getLastCommits(usernames) {
  const query = buildQuery(usernames);
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${GITHUB_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
  });

  const data = await response.json();
  if (data.errors) {
    console.error('GraphQL errors:', data.errors);
    process.exit(1);
  }

  for (const username of usernames) {
    const alias = 'u_' + username.replace(/[^a-zA-Z0-9_]/g, '');
    const userData = data.data[alias];
    if (!userData) {
      console.log(`No data for user: ${username}`);
      continue;
    }
    const repos = userData.contributionsCollection.commitContributionsByRepository;
    let last = null;
    for (const repo of repos) {
      for (const contrib of repo.contributions.nodes) {
        if (!last || new Date(contrib.occurredAt) > new Date(last.occurredAt)) {
          last = { repo: repo.repository.nameWithOwner, occurredAt: contrib.occurredAt, commitCount: contrib.commitCount };
        }
      }
    }
    if (last) {
      console.log(`User: ${username}`);
      console.log('Last commit:');
      console.log(`Repo: ${last.repo}`);
      console.log(`Date: ${last.occurredAt}`);
      console.log(`Commit count that day: ${last.commitCount}`);
      console.log('---');
    } else {
      console.log(`No commits found for user: ${username}`);
    }
  }
}

getLastCommits(usernames);
