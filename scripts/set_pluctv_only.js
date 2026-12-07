const fs = require('fs');

const data = JSON.parse(fs.readFileSync('/home/udbhav/pluc-insta/data/instagram.json', 'utf8'));
const pluc = data.accounts.pluctv;

if (!pluc) {
  console.error('pluctv not found!');
  process.exit(1);
}

const cleanStore = {
  version: 3,
  meta: {
    target: 'pluctv',
    lastUpdated: new Date().toISOString(),
    totalPostsTracked: (pluc.posts || []).length,
    accountsTracked: 1,
    platform: 'Instagram Dedicated Creator Intelligence'
  },
  accounts: {
    pluctv: pluc
  }
};

fs.writeFileSync('/home/udbhav/pluc-insta/data/instagram.json', JSON.stringify(cleanStore, null, 2), 'utf8');
console.log(`Updated data/instagram.json: Pluc.TV only with ${pluc.posts.length} posts.`);
