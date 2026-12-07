/**
 * Self-checking assertions for analytics primitives & leaderboard rankings
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { computePrimitives, computeMetaSEOPrimitives, median, standardDeviation } = require('../lib/primitives');

console.log('[*] Running Pluc-Insta primitive calculations unit tests...');

// 1. Math unit assertions
assert.strictEqual(median([1, 2, 3, 4, 5]), 3, 'Median odd failed');
assert.strictEqual(median([1, 2, 3, 4]), 2.5, 'Median even failed');
assert.strictEqual(median([]), 0, 'Median empty failed');

const sd = standardDeviation([10, 10, 10, 10]);
assert.strictEqual(sd, 0, 'Standard deviation of identical values must be 0');

// 2. Integration assertion with real pluctv dataset
const dataPath = path.join(__dirname, '..', 'data', 'instagram.json');
assert.ok(fs.existsSync(dataPath), 'data/instagram.json must exist');

const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
assert.ok(data.accounts && data.accounts.pluctv, 'pluctv account must be present');

const pluc = data.accounts.pluctv;
assert.ok(Array.isArray(pluc.posts) && pluc.posts.length > 0, 'pluctv must have harvested posts');

const primitives = computePrimitives(pluc, data.accounts);

// Check summary primitives
assert.strictEqual(primitives.handle, 'pluctv');
assert.strictEqual(primitives.summary.totalPosts, pluc.posts.length);
assert.ok(primitives.summary.totalViews > 0, 'Total views must be positive');
assert.ok(primitives.summary.avgER > 0, 'Average engagement rate must be positive');
assert.ok(primitives.summary.postsPerDay > 0, 'Posts per day must be calculated');

// Check format primitives
assert.ok(primitives.formats.reel, 'Reels format must be analyzed');
assert.strictEqual(primitives.formats.reel.count + (primitives.formats.image?.count || 0), pluc.posts.length);

// Check temporal primitives
assert.strictEqual(primitives.temporal.hourly.length, 24, 'Must have 24 hourly buckets');
assert.strictEqual(primitives.temporal.daily.length, 7, 'Must have 7 day buckets');
assert.ok(typeof primitives.temporal.bestHour === 'number');

// Check leaderboards
assert.ok(primitives.leaderboards.topByViews.length <= 15, 'Top views leaderboard capped at 15');
assert.ok(primitives.leaderboards.topByViews[0].views >= primitives.leaderboards.topByViews[1].views, 'Top views must be sorted descending');
assert.ok(primitives.leaderboards.benchmarks.length >= 1, 'Benchmark leaderboard must contain at least target account');

// Assert target is flagged in benchmarks
const targetRow = primitives.leaderboards.benchmarks.find(b => b.isTarget);
assert.ok(targetRow, 'Target account must be present and flagged in benchmarks');
assert.strictEqual(targetRow.handle, 'pluctv');

// 3. Meta SEO Primitives assertions
const seoMetrics = computeMetaSEOPrimitives(pluc.posts);
assert.ok(seoMetrics.overallScore > 0, 'Overall SEO score must be calculated');
assert.strictEqual(seoMetrics.postAudits.length, pluc.posts.length, 'Every post must receive an SEO audit');
assert.ok(typeof seoMetrics.compliantTagPercent === 'number');
assert.ok(typeof seoMetrics.keywordHookPercent === 'number');

console.log(`[✓] All ${14} primitive & Meta SEO assertions passed successfully!`);
console.log(`[✓] Pluc.TV analyzed: ${primitives.summary.totalPosts} posts | ${primitives.summary.totalViews.toLocaleString()} views | ${primitives.summary.avgER}% avg ER | ${primitives.summary.postsPerDay} posts/day`);
