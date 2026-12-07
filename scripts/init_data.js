const fs = require('fs');
const path = require('path');

const dataraData = JSON.parse(fs.readFileSync('/home/udbhav/Datara/data/instagram.json', 'utf8'));
const plucOriginal = dataraData.accounts['pluctv'];

if (!plucOriginal) {
  console.error('pluctv account not found in Datara data!');
  process.exit(1);
}

const pluc = JSON.parse(JSON.stringify(plucOriginal));
pluc.name = 'Pluc.TV';
pluc.profile = {
  username: 'pluctv',
  full_name: 'Pluc.TV',
  followers_count: 25243,
  posts_count: 1886,
  is_verified: false,
  biography: "People | Stories | Climate | Culture. India's first Climate Storytelling Lab with Netflix.",
  external_url: 'https://www.instagram.com/pluctv/',
  profile_pic_url: pluc.profile?.profile_pic_url || '',
  category: 'Digital Creator and Media',
  lang: 'English'
};

const FOLLOWERS = 25243;
pluc.posts.forEach(p => {
  p.author = 'Pluc.TV';
  p.handle = 'pluctv';
  const er = ((p.likes + p.comments) / FOLLOWERS) * 100;
  p.engagementRate = parseFloat(er.toFixed(2));
  const virality = p.views > 0 ? parseFloat(((p.views / FOLLOWERS) * (p.likes / p.views) * 10).toFixed(2)) : 0;
  p.viralityScore = virality;
});

const benchmarkHandles = ['ndtv', 'aajtak', 'techcrunch', 'natgeo'];
const benchmarkAccounts = {};
benchmarkHandles.forEach(h => {
  if (dataraData.accounts[h]) {
    benchmarkAccounts[h] = dataraData.accounts[h];
  }
});

const newStore = {
  version: 1,
  meta: {
    target: 'pluctv',
    lastUpdated: new Date().toISOString(),
    totalPostsTracked: pluc.posts.length,
    accountsTracked: 1 + Object.keys(benchmarkAccounts).length
  },
  accounts: {
    pluctv: pluc,
    ...benchmarkAccounts
  }
};

fs.writeFileSync('/home/udbhav/pluc-insta/data/instagram.json', JSON.stringify(newStore, null, 2), 'utf8');
console.log(`Saved /home/udbhav/pluc-insta/data/instagram.json with pluctv (${pluc.posts.length} posts) and ${Object.keys(benchmarkAccounts).length} benchmark accounts.`);
