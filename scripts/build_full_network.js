const fs = require('fs');
const path = require('path');
const https = require('https');

const dataraData = JSON.parse(fs.readFileSync('/home/udbhav/Datara/data/instagram.json', 'utf8'));
const currentPlucData = JSON.parse(fs.readFileSync('/home/udbhav/pluc-insta/data/instagram.json', 'utf8'));

// Retain pluctv from our 58-day authentic harvest
const pluc = currentPlucData.accounts.pluctv;

// Select top authentic media publishers from Datara (exclude test accounts)
const validAccounts = {};
validAccounts['pluctv'] = pluc;

for (const [handle, acc] of Object.entries(dataraData.accounts)) {
  if (handle.startsWith('test_') || handle === 'pluctv') continue;
  if (Array.isArray(acc.posts) && acc.posts.length > 0) {
    validAccounts[handle] = acc;
  }
}

const totalNetworkPosts = Object.values(validAccounts).reduce((s, a) => s + (a.posts?.length || 0), 0);
console.log(`Aggregated ${Object.keys(validAccounts).length} authentic accounts with ${totalNetworkPosts} total posts.`);

const newStore = {
  version: 2,
  meta: {
    target: 'pluctv',
    lastUpdated: new Date().toISOString(),
    totalPostsTracked: totalNetworkPosts,
    accountsTracked: Object.keys(validAccounts).length
  },
  accounts: validAccounts
};

fs.writeFileSync('/home/udbhav/pluc-insta/data/instagram.json', JSON.stringify(newStore, null, 2), 'utf8');
console.log('Saved data/instagram.json successfully.');

// Now assemble data/trends.json from Reddit + Daily Pulse + Live Headlines
const redditData = JSON.parse(fs.readFileSync('/home/udbhav/Datara/data/reddit.json', 'utf8'));
const pulseData = JSON.parse(fs.readFileSync('/home/udbhav/Datara/data/daily_pulse.json', 'utf8'));

const redditPosts = (redditData.trending?.today?.posts || []).slice(0, 30).map(p => ({
  title: p.title,
  source: 'Reddit',
  category: p.category || p.subreddit,
  score: p.upvotes,
  engagement: p.engagementRate,
  url: p.postUrl || p.permalink
}));

const editorialTopics = (pulseData.editorialAngles || []).map(e => ({
  title: e.title || e.angle || e.topic,
  source: 'Google News & Trends',
  category: 'Editorial',
  summary: e.summary || e.description || ''
}));

const trendsStore = {
  lastUpdated: new Date().toISOString(),
  trends: [
    ...editorialTopics,
    ...redditPosts
  ]
};

fs.writeFileSync('/home/udbhav/pluc-insta/data/trends.json', JSON.stringify(trendsStore, null, 2), 'utf8');
console.log(`Saved data/trends.json with ${trendsStore.trends.length} authentic trend items.`);
