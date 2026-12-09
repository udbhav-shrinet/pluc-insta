/**
 * Pluc-Insta Analytical Primitives Engine
 * Computes statistical, temporal, lexical, and virality primitives for Instagram creators.
 */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Calculates median of an array of numbers
 */
function median(values) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Calculates standard deviation
 */
function standardDeviation(values, meanVal) {
  if (!values || values.length <= 1) return 0;
  const mean = meanVal !== undefined ? meanVal : (values.reduce((s, v) => s + v, 0) / values.length);
  const variance = values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Computes deep analytical primitives and leaderboards for an account
 */
function computePrimitives(accountData, allAccounts = {}) {
  if (!accountData || !Array.isArray(accountData.posts) || accountData.posts.length === 0) {
    return {
      error: 'No posts found for account',
      summary: {},
      formats: {},
      temporal: {},
      content: {},
      velocity: {},
      leaderboards: {}
    };
  }

  const posts = [...accountData.posts];
  const profile = accountData.profile || {};
  const followers = profile.followers_count || 1;
  const totalPosts = posts.length;

  // 1. Overall Aggregates
  const totalViews = posts.reduce((s, p) => s + (p.views || 0), 0);
  const totalLikes = posts.reduce((s, p) => s + (p.likes || 0), 0);
  const totalComments = posts.reduce((s, p) => s + (p.comments || 0), 0);
  const totalShares = posts.reduce((s, p) => s + (p.shares || 0), 0);

  const avgViews = Math.round(totalViews / totalPosts);
  const avgLikes = Math.round(totalLikes / totalPosts);
  const avgComments = Math.round(totalComments / totalPosts);
  const avgShares = Math.round(totalShares / totalPosts);

  const erList = posts.map(p => {
    if (typeof p.engagementRate === 'number' && p.engagementRate > 0) return p.engagementRate;
    return followers > 0 ? parseFloat((((p.likes + p.comments) / followers) * 100).toFixed(2)) : 0;
  });

  const avgER = parseFloat((erList.reduce((s, v) => s + v, 0) / totalPosts).toFixed(2));
  const medianER = parseFloat(median(erList).toFixed(2));

  // 2. Format Primitives (Reels vs Images vs Carousels)
  const formatMap = {};
  posts.forEach(p => {
    const fmt = (p.mediaType || 'image').toLowerCase();
    if (!formatMap[fmt]) {
      formatMap[fmt] = { count: 0, views: 0, likes: 0, comments: 0, shares: 0 };
    }
    formatMap[fmt].count++;
    formatMap[fmt].views += (p.views || 0);
    formatMap[fmt].likes += (p.likes || 0);
    formatMap[fmt].comments += (p.comments || 0);
    formatMap[fmt].shares += (p.shares || 0);
  });

  const formats = {};
  Object.keys(formatMap).forEach(fmt => {
    const d = formatMap[fmt];
    formats[fmt] = {
      count: d.count,
      sharePercent: parseFloat(((d.count / totalPosts) * 100).toFixed(1)),
      avgViews: Math.round(d.views / d.count),
      avgLikes: Math.round(d.likes / d.count),
      avgComments: Math.round(d.comments / d.count),
      avgShares: Math.round(d.shares / d.count),
      avgER: followers > 0 ? parseFloat(((((d.likes + d.comments) / d.count) / followers) * 100).toFixed(2)) : 0
    };
  });

  // 3. Temporal Primitives & Cadence
  const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, views: 0, likes: 0, comments: 0 }));
  const daily = DAY_NAMES.map((name, idx) => ({ dayIndex: idx, dayName: name, count: 0, views: 0, likes: 0, comments: 0 }));
  const matrix = Array.from({ length: 7 }, () => Array(24).fill(0));

  posts.forEach(p => {
    let ts = p.timestamp;
    if (!ts && p.publishedAt) ts = new Date(p.publishedAt).getTime();
    if (typeof ts === 'string') ts = parseInt(ts, 10);
    if (ts && ts < 10000000000) ts = ts * 1000;
    const d = new Date(ts || Date.now());
    const hour = d.getHours();
    const day = d.getDay();

    hourly[hour].count++;
    hourly[hour].views += (p.views || 0);
    hourly[hour].likes += (p.likes || 0);
    hourly[hour].comments += (p.comments || 0);

    daily[day].count++;
    daily[day].views += (p.views || 0);
    daily[day].likes += (p.likes || 0);
    daily[day].comments += (p.comments || 0);

    matrix[day][hour]++;
  });

  hourly.forEach(h => {
    h.avgViews = h.count > 0 ? Math.round(h.views / h.count) : 0;
    h.avgER = h.count > 0 && followers > 0 ? parseFloat(((((h.likes + h.comments) / h.count) / followers) * 100).toFixed(2)) : 0;
  });

  daily.forEach(d => {
    d.avgViews = d.count > 0 ? Math.round(d.views / d.count) : 0;
    d.avgER = d.count > 0 && followers > 0 ? parseFloat(((((d.likes + d.comments) / d.count) / followers) * 100).toFixed(2)) : 0;
  });

  const bestHour = [...hourly].sort((a, b) => b.avgViews - a.avgViews)[0] || hourly[0];
  const bestDay = [...daily].sort((a, b) => b.avgViews - a.avgViews)[0] || daily[0];

  // Posting Interval Cadence
  const sortedByTime = [...posts].sort((a, b) => {
    let tsA = a.timestamp || 0;
    let tsB = b.timestamp || 0;
    if (tsA < 10000000000 && tsA > 0) tsA *= 1000;
    if (tsB < 10000000000 && tsB > 0) tsB *= 1000;
    return tsA - tsB;
  });
  let intervalsHours = [];
  for (let i = 1; i < sortedByTime.length; i++) {
    const diffHours = (sortedByTime[i].timestamp - sortedByTime[i - 1].timestamp) / (3600 * 1000);
    if (diffHours >= 0 && diffHours < 168) { // within a week
      intervalsHours.push(diffHours);
    }
  }
  const avgHoursBetweenPosts = intervalsHours.length > 0
    ? parseFloat((intervalsHours.reduce((s, v) => s + v, 0) / intervalsHours.length).toFixed(1))
    : 0;

  const firstDate = new Date(sortedByTime[0]?.timestamp || Date.now());
  const lastDate = new Date(sortedByTime[sortedByTime.length - 1]?.timestamp || Date.now());
  const spanDays = Math.max(1, Math.round((lastDate - firstDate) / (86400 * 1000)));
  const postsPerDay = parseFloat((totalPosts / spanDays).toFixed(2));

  // 4. Virality & Velocity Primitives
  // Virality index: (views / followers) * (likes / views) * 10
  posts.forEach(p => {
    if (!p.viralityScore) {
      p.viralityScore = p.views > 0
        ? parseFloat(((p.views / followers) * (p.likes / p.views) * 10).toFixed(2))
        : 0;
    }
  });

  const viewsList = posts.map(p => p.views || 0);
  const viewsMean = avgViews;
  const viewsStd = standardDeviation(viewsList, viewsMean);
  const viralityOutlierThreshold = Math.round(viewsMean + 1.8 * viewsStd);

  const conversationDensity = totalLikes > 0 ? parseFloat(((totalComments / totalLikes) * 100).toFixed(2)) : 0;
  const amplificationRate = totalViews > 0 ? parseFloat(((totalShares / totalViews) * 100).toFixed(2)) : 0;

  // 5. Lexical & Content Primitives
  const hashtagMap = {};
  const mentionMap = {};
  const captionLengthBrackets = {
    short: { name: 'Short (<150 chars)', count: 0, views: 0, erSum: 0 },
    medium: { name: 'Medium (150-400 chars)', count: 0, views: 0, erSum: 0 },
    long: { name: 'Long (>400 chars)', count: 0, views: 0, erSum: 0 }
  };

  posts.forEach(p => {
    const tags = Array.isArray(p.tags) ? p.tags : [];
    tags.forEach(t => {
      const clean = t.toLowerCase();
      if (!hashtagMap[clean]) hashtagMap[clean] = { tag: clean, count: 0, views: 0, likes: 0, comments: 0 };
      hashtagMap[clean].count++;
      hashtagMap[clean].views += (p.views || 0);
      hashtagMap[clean].likes += (p.likes || 0);
      hashtagMap[clean].comments += (p.comments || 0);
    });

    const mentions = Array.isArray(p.mentions) ? p.mentions : [];
    mentions.forEach(m => {
      const clean = m.toLowerCase();
      if (!mentionMap[clean]) mentionMap[clean] = { mention: clean, count: 0, views: 0 };
      mentionMap[clean].count++;
      mentionMap[clean].views += (p.views || 0);
    });

    const capLen = (p.caption || '').length;
    let bracket = 'medium';
    if (capLen < 150) bracket = 'short';
    else if (capLen > 400) bracket = 'long';

    captionLengthBrackets[bracket].count++;
    captionLengthBrackets[bracket].views += (p.views || 0);
    captionLengthBrackets[bracket].erSum += (p.engagementRate || 0);
  });

  const topHashtags = Object.values(hashtagMap)
    .map(h => ({
      ...h,
      avgViews: Math.round(h.views / h.count),
      avgER: followers > 0 ? parseFloat(((((h.likes + h.comments) / h.count) / followers) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.count - a.count || b.views - a.views)
    .slice(0, 15);

  const topMentions = Object.values(mentionMap)
    .map(m => ({ ...m, avgViews: Math.round(m.views / m.count) }))
    .sort((a, b) => b.count - a.count || b.views - a.views)
    .slice(0, 12);

  Object.keys(captionLengthBrackets).forEach(k => {
    const b = captionLengthBrackets[k];
    b.avgViews = b.count > 0 ? Math.round(b.views / b.count) : 0;
    b.avgER = b.count > 0 ? parseFloat((b.erSum / b.count).toFixed(2)) : 0;
  });

  // 6. Leaderboards
  const topByViews = [...posts].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 15);
  const topByER = [...posts].sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0)).slice(0, 15);
  const topByVirality = [...posts].sort((a, b) => (b.viralityScore || 0) - (a.viralityScore || 0)).slice(0, 15);
  const topByComments = [...posts].sort((a, b) => (b.comments || 0) - (a.comments || 0)).slice(0, 15);
  const topByShares = [...posts].sort((a, b) => (b.shares || 0) - (a.shares || 0)).slice(0, 15);
  const viralOutliers = posts.filter(p => (p.views || 0) >= viralityOutlierThreshold).sort((a, b) => b.views - a.views);

  // 7. Cross-Publisher Benchmark Leaderboard
  // shortcut: in-memory benchmark calculation from available store accounts, upgrade to database query for 100+ publishers
  const benchmarkLeaderboard = [];
  const accountsToScore = { ...allAccounts, [accountData.handle || 'pluctv']: accountData };

  Object.keys(accountsToScore).forEach(h => {
    const acc = accountsToScore[h];
    const accPosts = acc.posts || [];
    if (accPosts.length === 0) return;
    const accFollowers = acc.profile?.followers_count || 1;
    const accViews = accPosts.reduce((s, p) => s + (p.views || 0), 0);
    const accLikes = accPosts.reduce((s, p) => s + (p.likes || 0), 0);
    const accComments = accPosts.reduce((s, p) => s + (p.comments || 0), 0);
    const accReels = accPosts.filter(p => (p.mediaType || '').toLowerCase() === 'reel').length;

    const accER = accFollowers > 0
      ? parseFloat(((((accLikes + accComments) / accPosts.length) / accFollowers) * 100).toFixed(2))
      : 0;

    const reelRatio = parseFloat(((accReels / accPosts.length) * 100).toFixed(1));

    benchmarkLeaderboard.push({
      handle: h,
      name: acc.name || acc.profile?.full_name || h,
      followers: accFollowers,
      totalPosts: accPosts.length,
      totalViews: accViews,
      avgViews: Math.round(accViews / accPosts.length),
      avgER: accER,
      reelRatio,
      isTarget: h === (accountData.handle || 'pluctv')
    });
  });

  benchmarkLeaderboard.sort((a, b) => b.avgER - a.avgER || b.avgViews - a.avgViews);

  return {
    handle: accountData.handle || 'pluctv',
    name: accountData.name || profile.full_name || 'Pluc.TV',
    profile,
    summary: {
      totalPosts,
      totalViews,
      totalLikes,
      totalComments,
      totalShares,
      avgViews,
      avgLikes,
      avgComments,
      avgShares,
      avgER,
      medianER,
      spanDays,
      postsPerDay,
      avgHoursBetweenPosts
    },
    formats,
    temporal: {
      hourly,
      daily,
      matrix,
      bestHour: bestHour.hour,
      bestDay: bestDay.dayName,
      avgHoursBetweenPosts,
      postsPerDay
    },
    velocity: {
      conversationDensity,
      amplificationRate,
      viralityOutlierThreshold,
      outlierCount: viralOutliers.length,
      percentiles: {
        p25: parseFloat(median(erList.slice(0, Math.floor(erList.length / 2))).toFixed(2)),
        p50: medianER,
        p75: parseFloat(median(erList.slice(Math.ceil(erList.length / 2))).toFixed(2)),
        max: parseFloat(Math.max(...erList).toFixed(2))
      }
    },
    content: {
      topHashtags,
      topMentions,
      captionLengthBrackets
    },
    leaderboards: {
      topByViews,
      topByER,
      topByVirality,
      topByComments,
      topByShares,
      viralOutliers,
      benchmarks: benchmarkLeaderboard
    }
  };
}

/**
 * Evaluates posts against official Meta / Instagram Search & Explore guidelines
 * Sources:
 * - Meta Transparency Center (Instagram Search AI System)
 * - Adam Mosseri: Breaking Down How Instagram Search Works
 * - Instagram for Creators: Recommendations Guidelines & 3-5 Hashtag standard
 */
function computeMetaSEOPrimitives(posts = []) {
  if (!posts || !posts.length) return { overallScore: 0, postAudits: [] };

  const genericBlacklist = ['#reels', '#explore', '#viral', '#fyp', '#trending', '#love', '#instagood', '#followme', '#like4like'];
  const spamTriggers = ['share with 5', 'dm for credit', 'click link in bio to win', 'free giveaway comment below'];

  const postAudits = posts.map(p => {
    const title = p.title || '';
    const caption = p.caption || '';
    const tags = (p.tags || []).map(t => (t.startsWith('#') ? t : `#${t}`).toLowerCase());
    const firstLine = caption.split('\n')[0] || title;
    const hookSnippet = firstLine.slice(0, 125).trim();

    // 1. Keyword Hook (Meta Signal: First 125 chars text match) - max 25 pts
    const hookWords = hookSnippet.toLowerCase().replace(/[^a-z0-9]/g, ' ').split(/\s+/).filter(w => w.length > 3);
    const hasFrontKeyword = hookWords.length >= 3;
    const keywordScore = hasFrontKeyword ? 25 : (hookWords.length > 0 ? 15 : 5);

    // 2. Hashtag Count Compliance (Meta Creators 3-5 rule) - max 25 pts
    let tagScore = 0;
    if (tags.length >= 3 && tags.length <= 5) {
      tagScore = 25; // Perfect 3-5 Meta standard
    } else if (tags.length >= 1 && tags.length <= 2) {
      tagScore = 18; // Under-tagged
    } else if (tags.length > 5 && tags.length <= 10) {
      tagScore = 12; // Mild stuffing penalty
    } else if (tags.length > 10) {
      tagScore = 5; // Heavy stuffing penalty
    } else {
      tagScore = 0; // Zero discovery tags
    }

    // 3. Generic Spam Tag Penalty - max 15 pts
    const genericMatches = tags.filter(t => genericBlacklist.includes(t));
    const genericPenaltyScore = Math.max(0, 15 - (genericMatches.length * 5));

    // 4. Caption Context & Readability (100-350 chars) - max 15 pts
    const capLen = caption.length;
    let lengthScore = 0;
    if (capLen >= 100 && capLen <= 450) {
      lengthScore = 15;
    } else if (capLen > 450) {
      lengthScore = 10;
    } else if (capLen >= 40) {
      lengthScore = 8;
    } else {
      lengthScore = 3;
    }

    // 5. Audio Metadata Tagged - max 10 pts
    const hasAudioMeta = Boolean(p.audio?.title && !p.audio.title.includes('None'));
    const audioScore = hasAudioMeta ? 10 : (p.mediaType === 'reel' ? 3 : 10);

    // 6. Recommendation Cleanliness / Spam check - max 10 pts
    const fullText = (title + ' ' + caption).toLowerCase();
    const hasSpam = spamTriggers.some(t => fullText.includes(t));
    const safetyScore = hasSpam ? 0 : 10;

    const totalScore = keywordScore + tagScore + genericPenaltyScore + lengthScore + audioScore + safetyScore;

    return {
      shortcode: p.shortcode,
      title: title || caption.slice(0, 40),
      hookSnippet,
      tagCount: tags.length,
      tags,
      hasFrontKeyword,
      genericMatches,
      capLen,
      totalScore,
      grade: totalScore >= 85 ? 'A+' : (totalScore >= 70 ? 'A' : (totalScore >= 55 ? 'B' : 'C')),
      checks: {
        keywordHook: { score: keywordScore, max: 25, pass: hasFrontKeyword },
        hashtagCount: { score: tagScore, max: 25, pass: tags.length >= 3 && tags.length <= 5 },
        noGenericTags: { score: genericPenaltyScore, max: 15, pass: genericMatches.length === 0 },
        captionContext: { score: lengthScore, max: 15, pass: capLen >= 100 && capLen <= 450 },
        audioIndexing: { score: audioScore, max: 10, pass: audioScore >= 8 },
        recommendationSafety: { score: safetyScore, max: 10, pass: !hasSpam }
      }
    };
  });

  const overallScore = Math.round(postAudits.reduce((s, a) => s + a.totalScore, 0) / postAudits.length);
  const compliantTagPercent = Math.round((postAudits.filter(a => a.tagCount >= 3 && a.tagCount <= 5).length / postAudits.length) * 100);
  const keywordHookPercent = Math.round((postAudits.filter(a => a.hasFrontKeyword).length / postAudits.length) * 100);
  const cleanGenericPercent = Math.round((postAudits.filter(a => a.genericMatches.length === 0).length / postAudits.length) * 100);

  return {
    overallScore,
    compliantTagPercent,
    keywordHookPercent,
    cleanGenericPercent,
    postAudits
  };
}

module.exports = {
  computePrimitives,
  computeMetaSEOPrimitives,
  median,
  standardDeviation
};
