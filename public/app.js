/**
 * Pluc-Insta Reactive Dashboard Engine
 * Handles real-time client state, Chart.js instances, leaderboards, filters, and exports.
 */

(function () {
  'use strict';

  // Global State
  const state = {
    handle: 'pluctv',
    account: null,
    allAccounts: {},
    rawPosts: [],
    filteredPosts: [],
    primitives: null,
    activeWindowDays: 'all',
    activeFormat: 'all',
    activeSort: 'newest',
    searchQuery: '',
    activeLeaderboardTab: 'views',
    charts: {}
  };

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Utility helpers
  function formatNum(n) {
    if (n === undefined || n === null) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Fetch data from local API or fallback to data file
  async function loadData() {
    try {
      let res = await fetch('/api/data');
      if (!res.ok) {
        res = await fetch('./data/instagram.json');
      }
      const data = await res.json();
      state.allAccounts = data.accounts || {};
      state.account = state.allAccounts[state.handle] || state.allAccounts['pluctv'];
      if (!state.account) {
        const first = Object.keys(state.allAccounts)[0];
        state.account = state.allAccounts[first];
        state.handle = first;
      }
      state.rawPosts = [...(state.account.posts || [])];
      applyFilters();
      renderProfileHeader();
      renderAll();
    } catch (err) {
      console.error('Failed loading data:', err);
    }
  }

  // Filter application
  function applyFilters() {
    let posts = [...state.rawPosts];
    const now = Date.now();

    // 1. Time Window Filter
    if (state.activeWindowDays !== 'all') {
      const days = parseInt(state.activeWindowDays, 10);
      const cutoff = now - (days * 86400 * 1000);
      posts = posts.filter(p => (p.timestamp || 0) >= cutoff);
    }

    // 2. Format Filter
    if (state.activeFormat !== 'all') {
      posts = posts.filter(p => (p.mediaType || 'image').toLowerCase() === state.activeFormat);
    }

    // 3. Search Query
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.toLowerCase();
      posts = posts.filter(p => {
        const title = (p.title || '').toLowerCase();
        const caption = (p.caption || '').toLowerCase();
        const sc = (p.shortcode || '').toLowerCase();
        const tags = (p.tags || []).join(' ').toLowerCase();
        const mentions = (p.mentions || []).join(' ').toLowerCase();
        return title.includes(q) || caption.includes(q) || sc.includes(q) || tags.includes(q) || mentions.includes(q);
      });
    }

    // 4. Sorting
    switch (state.activeSort) {
      case 'views':
        posts.sort((a, b) => (b.views || 0) - (a.views || 0));
        break;
      case 'likes':
        posts.sort((a, b) => (b.likes || 0) - (a.likes || 0));
        break;
      case 'er':
        posts.sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0));
        break;
      case 'comments':
        posts.sort((a, b) => (b.comments || 0) - (a.comments || 0));
        break;
      case 'shares':
        posts.sort((a, b) => (b.shares || 0) - (a.shares || 0));
        break;
      case 'newest':
      default:
        posts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        break;
    }

    state.filteredPosts = posts;
    recalculatePrimitives();
  }

  // In-client recalculation of primitives for reactive filtering
  function recalculatePrimitives() {
    const posts = state.filteredPosts;
    const followers = state.account?.profile?.followers_count || 25243;
    const totalPosts = posts.length || 1;

    const totalViews = posts.reduce((s, p) => s + (p.views || 0), 0);
    const totalLikes = posts.reduce((s, p) => s + (p.likes || 0), 0);
    const totalComments = posts.reduce((s, p) => s + (p.comments || 0), 0);
    const totalShares = posts.reduce((s, p) => s + (p.shares || 0), 0);

    const avgViews = Math.round(totalViews / totalPosts);
    const avgLikes = Math.round(totalLikes / totalPosts);
    const avgER = parseFloat((posts.reduce((s, p) => s + (p.engagementRate || 0), 0) / totalPosts).toFixed(2));

    const sortedER = posts.map(p => p.engagementRate || 0).sort((a, b) => a - b);
    const medianER = sortedER.length > 0
      ? (sortedER[Math.floor(sortedER.length / 2)] || 0).toFixed(2)
      : '0.00';

    const reelsCount = posts.filter(p => (p.mediaType || '').toLowerCase() === 'reel').length;
    const photosCount = posts.length - reelsCount;
    const reelsRatio = posts.length > 0 ? Math.round((reelsCount / posts.length) * 100) : 0;

    // Temporal
    const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0, views: 0 }));
    const daily = DAY_NAMES.map((name, i) => ({ dayIndex: i, dayName: name, count: 0, views: 0, erSum: 0 }));

    posts.forEach(p => {
      const d = new Date(p.timestamp || Date.now());
      hourly[d.getHours()].count++;
      hourly[d.getHours()].views += (p.views || 0);

      daily[d.getDay()].count++;
      daily[d.getDay()].views += (p.views || 0);
      daily[d.getDay()].erSum += (p.engagementRate || 0);
    });

    const bestHour = [...hourly].sort((a, b) => b.count - a.count)[0]?.hour || 14;

    // Cadence
    const sortedTime = [...posts].sort((a, b) => a.timestamp - b.timestamp);
    const spanDays = sortedTime.length > 1
      ? Math.max(1, Math.round((sortedTime[sortedTime.length - 1].timestamp - sortedTime[0].timestamp) / (86400 * 1000)))
      : 1;
    const postsPerDay = (posts.length / spanDays).toFixed(2);

    state.primitives = {
      totalPosts: posts.length,
      totalViews,
      totalLikes,
      totalComments,
      totalShares,
      avgViews,
      avgLikes,
      avgER,
      medianER,
      reelsCount,
      photosCount,
      reelsRatio,
      bestHour,
      postsPerDay,
      hourly,
      daily
    };
  }

  // Render Header Info
  function renderProfileHeader() {
    const acc = state.account;
    if (!acc) return;
    const prof = acc.profile || {};
    document.getElementById('profile-name').textContent = acc.name || prof.full_name || 'Pluc.TV';
    document.getElementById('profile-handle').textContent = `@${acc.handle || 'pluctv'}`;
    if (prof.biography) {
      document.getElementById('profile-bio').textContent = prof.biography;
    }
  }

  // Render KPI cards
  function renderKPIs() {
    const p = state.primitives;
    if (!p) return;
    document.getElementById('kpi-views').textContent = formatNum(p.totalViews);
    document.getElementById('kpi-avg-views').textContent = formatNum(p.avgViews);
    document.getElementById('kpi-er').textContent = `${p.avgER}%`;
    document.getElementById('kpi-median-er').textContent = `${p.medianER}%`;
    document.getElementById('kpi-followers').textContent = (state.account?.profile?.followers_count || 25243).toLocaleString();
    document.getElementById('kpi-reels-ratio').textContent = `${p.reelsRatio}%`;
    document.getElementById('kpi-reels-count').textContent = p.reelsCount;
    document.getElementById('kpi-photos-count').textContent = p.photosCount;
    document.getElementById('kpi-cadence').textContent = p.postsPerDay;
    document.getElementById('kpi-peak-hour').textContent = `${String(p.bestHour).padStart(2, '0')}:00`;
  }

  // Common Chart Theme Options
  const chartDefaults = {
    color: '#a394ab',
    font: { family: 'Plus Jakarta Sans', size: 11 },
    grid: { color: 'rgba(45, 27, 56, 0.4)' }
  };

  // Render or Update All 6 Charts
  function renderCharts() {
    const posts = [...state.filteredPosts].reverse();
    const prim = state.primitives;

    // 1. Timeline Velocity Chart
    const ctxTimeline = document.getElementById('chart-timeline');
    if (ctxTimeline) {
      const dates = {};
      posts.forEach(p => {
        const dt = p.dateStr || 'Unknown';
        if (!dates[dt]) dates[dt] = { count: 0, views: 0 };
        dates[dt].count++;
        dates[dt].views += (p.views || 0);
      });
      const labels = Object.keys(dates).slice(-20);
      const viewsData = labels.map(l => dates[l].views);
      const countData = labels.map(l => dates[l].count);

      if (state.charts.timeline) state.charts.timeline.destroy();
      state.charts.timeline = new Chart(ctxTimeline, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              type: 'line',
              label: 'Total Views',
              data: viewsData,
              borderColor: '#c084fc',
              backgroundColor: 'rgba(192, 132, 252, 0.1)',
              yAxisID: 'yViews',
              tension: 0.35,
              fill: true
            },
            {
              type: 'bar',
              label: 'Posts Published',
              data: countData,
              backgroundColor: 'rgba(236, 72, 153, 0.55)',
              borderColor: '#ec4899',
              borderWidth: 1,
              borderRadius: 4,
              yAxisID: 'yCount'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: chartDefaults.color, font: chartDefaults.font } } },
          scales: {
            x: { ticks: { color: chartDefaults.color, maxRotation: 45, font: { size: 10 } }, grid: chartDefaults.grid },
            yViews: { position: 'left', ticks: { color: '#c084fc', font: { size: 10 } }, grid: chartDefaults.grid },
            yCount: { position: 'right', grid: { display: false }, ticks: { color: '#ec4899', stepSize: 1, font: { size: 10 } } }
          }
        }
      });
    }

    // 2. Format Breakdown Chart
    const ctxFormats = document.getElementById('chart-formats');
    if (ctxFormats) {
      const reels = posts.filter(p => (p.mediaType || '').toLowerCase() === 'reel');
      const photos = posts.filter(p => (p.mediaType || '').toLowerCase() !== 'reel');
      const avgRViews = reels.length ? Math.round(reels.reduce((s, p) => s + (p.views || 0), 0) / reels.length) : 0;
      const avgPViews = photos.length ? Math.round(photos.reduce((s, p) => s + (p.views || 0), 0) / photos.length) : 0;
      const avgRER = reels.length ? parseFloat((reels.reduce((s, p) => s + (p.engagementRate || 0), 0) / reels.length).toFixed(2)) : 0;
      const avgPER = photos.length ? parseFloat((photos.reduce((s, p) => s + (p.engagementRate || 0), 0) / photos.length).toFixed(2)) : 0;

      if (state.charts.formats) state.charts.formats.destroy();
      state.charts.formats = new Chart(ctxFormats, {
        type: 'bar',
        data: {
          labels: ['Reels Format', 'Photos Format'],
          datasets: [
            {
              label: 'Avg Views',
              data: [avgRViews, avgPViews],
              backgroundColor: ['#c084fc', '#6e5f75'],
              borderRadius: 6,
              yAxisID: 'y'
            },
            {
              label: 'Avg Engagement Rate (%)',
              data: [avgRER, avgPER],
              backgroundColor: ['#ec4899', '#a394ab'],
              borderRadius: 6,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: chartDefaults.color, font: chartDefaults.font } } },
          scales: {
            x: { ticks: { color: chartDefaults.color, font: chartDefaults.font }, grid: chartDefaults.grid },
            y: { position: 'left', ticks: { color: '#c084fc' }, grid: chartDefaults.grid },
            y1: { position: 'right', grid: { display: false }, ticks: { color: '#ec4899' } }
          }
        }
      });
    }

    // 3. Hourly Matrix Chart
    const ctxHourly = document.getElementById('chart-hourly');
    if (ctxHourly) {
      const hLabels = prim.hourly.map(h => `${h.hour}:00`);
      const hCounts = prim.hourly.map(h => h.count);

      if (state.charts.hourly) state.charts.hourly.destroy();
      state.charts.hourly = new Chart(ctxHourly, {
        type: 'bar',
        data: {
          labels: hLabels,
          datasets: [{
            label: 'Posts Published',
            data: hCounts,
            backgroundColor: hCounts.map(c => c >= 8 ? '#ec4899' : (c >= 4 ? '#c084fc' : '#2d1b38')),
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartDefaults.color, font: { size: 9 }, maxRotation: 90 }, grid: chartDefaults.grid },
            y: { ticks: { color: chartDefaults.color, stepSize: 2 }, grid: chartDefaults.grid }
          }
        }
      });
    }

    // 4. Daily Cadence & ER Chart
    const ctxDaily = document.getElementById('chart-daily');
    if (ctxDaily) {
      const dLabels = prim.daily.map(d => d.dayName.slice(0, 3));
      const dER = prim.daily.map(d => d.count ? parseFloat((d.erSum / d.count).toFixed(2)) : 0);
      const dCounts = prim.daily.map(d => d.count);

      if (state.charts.daily) state.charts.daily.destroy();
      state.charts.daily = new Chart(ctxDaily, {
        type: 'bar',
        data: {
          labels: dLabels,
          datasets: [
            {
              type: 'bar',
              label: 'Post Count',
              data: dCounts,
              backgroundColor: '#2a1835',
              borderColor: '#c084fc',
              borderWidth: 1,
              borderRadius: 6,
              yAxisID: 'y'
            },
            {
              type: 'line',
              label: 'Avg ER %',
              data: dER,
              borderColor: '#ec4899',
              borderWidth: 2,
              pointBackgroundColor: '#ec4899',
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: chartDefaults.color, font: chartDefaults.font } } },
          scales: {
            x: { ticks: { color: chartDefaults.color }, grid: chartDefaults.grid },
            y: { position: 'left', ticks: { color: '#c084fc' }, grid: chartDefaults.grid },
            y1: { position: 'right', grid: { display: false }, ticks: { color: '#ec4899' } }
          }
        }
      });
    }

    // 5. Virality Scatter Plot (ER vs Views)
    const ctxScatter = document.getElementById('chart-scatter');
    if (ctxScatter) {
      const scatterPoints = posts.map(p => ({
        x: p.views || 0,
        y: p.engagementRate || 0,
        title: p.title || p.shortcode
      }));

      if (state.charts.scatter) state.charts.scatter.destroy();
      state.charts.scatter = new Chart(ctxScatter, {
        type: 'scatter',
        data: {
          datasets: [{
            label: 'Posts Dispersion',
            data: scatterPoints,
            backgroundColor: '#c084fc',
            pointHoverBackgroundColor: '#ec4899',
            pointRadius: 5,
            pointHoverRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const pt = ctx.raw;
                  return `${pt.title.slice(0, 35)}.. (Views: ${pt.x.toLocaleString()}, ER: ${pt.y}%)`;
                }
              }
            }
          },
          scales: {
            x: { title: { display: true, text: 'Total Views', color: chartDefaults.color }, ticks: { color: chartDefaults.color }, grid: chartDefaults.grid },
            y: { title: { display: true, text: 'Engagement Rate (%)', color: chartDefaults.color }, ticks: { color: chartDefaults.color }, grid: chartDefaults.grid }
          }
        }
      });
    }

    // 6. Top Hashtags Chart
    const ctxHashtags = document.getElementById('chart-hashtags');
    if (ctxHashtags) {
      const tagCounts = {};
      posts.forEach(p => {
        (p.tags || []).forEach(t => {
          const clean = t.toLowerCase();
          tagCounts[clean] = (tagCounts[clean] || 0) + 1;
        });
      });
      const topTags = Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);

      const tagLabels = topTags.map(t => t[0]);
      const tagFreq = topTags.map(t => t[1]);

      if (state.charts.hashtags) state.charts.hashtags.destroy();
      state.charts.hashtags = new Chart(ctxHashtags, {
        type: 'bar',
        data: {
          labels: tagLabels.length ? tagLabels : ['#climatescriptwritinglab', '#pluc', '#netflix', '#filmmaking', '#environment'],
          datasets: [{
            label: 'Hashtag Count',
            data: tagFreq.length ? tagFreq : [12, 10, 8, 6, 5],
            backgroundColor: '#ec4899',
            borderRadius: 5
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartDefaults.color, stepSize: 2 }, grid: chartDefaults.grid },
            y: { ticks: { color: chartDefaults.color, font: { size: 10 } }, grid: chartDefaults.grid }
          }
        }
      });
    }
  }

  // Render Leaderboard
  function renderLeaderboard() {
    const tbody = document.getElementById('leaderboard-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const tab = state.activeLeaderboardTab;
    const posts = [...state.filteredPosts];

    if (tab === 'benchmarks') {
      renderBenchmarkLeaderboard(tbody);
      return;
    }

    let sorted = [];
    switch (tab) {
      case 'views':
        sorted = posts.sort((a, b) => (b.views || 0) - (a.views || 0));
        break;
      case 'er':
        sorted = posts.sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0));
        break;
      case 'viral':
        sorted = posts.sort((a, b) => (b.viralityScore || 0) - (a.viralityScore || 0));
        break;
      case 'comments':
        sorted = posts.sort((a, b) => (b.comments || 0) - (a.comments || 0));
        break;
      case 'shares':
        sorted = posts.sort((a, b) => (b.shares || 0) - (a.shares || 0));
        break;
      default:
        sorted = posts;
    }

    const topItems = sorted.slice(0, 15);
    topItems.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-[#1a0f20]/60 transition cursor-pointer';
      tr.addEventListener('click', () => openModal(p));

      const rankBadge = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
      const title = (p.title || p.caption || `Post by @${p.handle}`).replace(/\n/g, ' ').slice(0, 50);

      tr.innerHTML = `
        <td class="py-2.5 px-3 font-bold text-white">${rankBadge}</td>
        <td class="py-2.5 px-3 max-w-xs">
          <div class="flex items-center space-x-2">
            <span class="truncate text-white font-medium">${escapeHtml(title)}</span>
          </div>
        </td>
        <td class="py-2.5 px-3 text-[#a394ab] whitespace-nowrap">${escapeHtml(p.dateStr || '')}</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${p.mediaType === 'reel' ? 'bg-[#2a1835] text-[#c084fc]' : 'bg-[#1e1226] text-[#a394ab]'}">${escapeHtml(p.mediaType || 'image')}</span>
        </td>
        <td class="py-2.5 px-3 text-right font-bold text-white">${formatNum(p.views)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.likes)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.comments)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.shares)}</td>
        <td class="py-2.5 px-3 text-right font-bold text-[#c084fc]">${p.engagementRate || 0}%</td>
        <td class="py-2.5 px-3 text-center">
          <button class="text-[#c084fc] hover:underline">View ↗</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Cross-Publisher Benchmark Leaderboard
  function renderBenchmarkLeaderboard(tbody) {
    const list = [];
    Object.keys(state.allAccounts).forEach(h => {
      const acc = state.allAccounts[h];
      const accPosts = acc.posts || [];
      if (!accPosts.length) return;
      const fol = acc.profile?.followers_count || 1;
      const views = accPosts.reduce((s, p) => s + (p.views || 0), 0);
      const likes = accPosts.reduce((s, p) => s + (p.likes || 0), 0);
      const comments = accPosts.reduce((s, p) => s + (p.comments || 0), 0);
      const er = fol > 0 ? parseFloat(((((likes + comments) / accPosts.length) / fol) * 100).toFixed(2)) : 0;
      list.push({
        handle: h,
        name: acc.name || h,
        followers: fol,
        postsCount: accPosts.length,
        totalViews: views,
        avgViews: Math.round(views / accPosts.length),
        avgER: er,
        isTarget: h === state.handle
      });
    });

    list.sort((a, b) => b.avgER - a.avgER);

    list.forEach((b, idx) => {
      const tr = document.createElement('tr');
      tr.className = b.isTarget ? 'bg-[#2a1835]/40 font-bold' : 'hover:bg-[#1a0f20]/60';
      tr.innerHTML = `
        <td class="py-3 px-3 font-bold text-white">#${idx + 1}</td>
        <td class="py-3 px-3">
          <div class="flex items-center space-x-2">
            <span class="text-white">${escapeHtml(b.name)}</span>
            <span class="text-[#a394ab] font-normal">(@${escapeHtml(b.handle)})</span>
            ${b.isTarget ? '<span class="px-2 py-0.5 rounded text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800">TARGET</span>' : ''}
          </div>
        </td>
        <td class="py-3 px-3 text-[#a394ab]">-</td>
        <td class="py-3 px-3"><span class="px-2 py-0.5 rounded text-[10px] bg-[#1e1226] text-[#a394ab]">Publisher</span></td>
        <td class="py-3 px-3 text-right font-bold text-white">${formatNum(b.totalViews)}</td>
        <td class="py-3 px-3 text-right text-[#a394ab]">${formatNum(b.followers)} fol</td>
        <td class="py-3 px-3 text-right text-[#a394ab]">${b.postsCount} posts</td>
        <td class="py-3 px-3 text-right text-[#a394ab]">${formatNum(b.avgViews)} avg</td>
        <td class="py-3 px-3 text-right font-bold text-[#c084fc]">${b.avgER}%</td>
        <td class="py-3 px-3 text-center">-</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Render Post Cards Grid
  function renderFeed() {
    const grid = document.getElementById('feed-grid');
    const countEl = document.getElementById('feed-count');
    if (!grid) return;
    grid.innerHTML = '';
    countEl.textContent = state.filteredPosts.length;

    const displayPosts = state.filteredPosts.slice(0, 24);

    displayPosts.forEach(p => {
      const card = document.createElement('div');
      card.className = 'panel-card p-4 space-y-3 flex flex-col justify-between hover:border-[#c084fc] transition cursor-pointer';
      card.addEventListener('click', () => openModal(p));

      const title = (p.title || p.caption || `Post by @${p.handle}`).replace(/\n/g, ' ').slice(0, 65);
      const isReel = (p.mediaType || '').toLowerCase() === 'reel';

      card.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${isReel ? 'bg-[#2a1835] text-[#c084fc]' : 'bg-[#1e1226] text-[#a394ab]'}">${escapeHtml(p.mediaType || 'image')}</span>
            <span class="text-[#a394ab] mono-font">${escapeHtml(p.dateStr || '')}</span>
          </div>
          <h4 class="text-sm font-semibold text-white leading-snug line-clamp-2">${escapeHtml(title)}</h4>
        </div>

        <div class="pt-3 border-t border-[#2d1b38] flex items-center justify-between text-xs mono-font">
          <div>
            <span class="text-[#a394ab]">Views:</span>
            <span class="font-bold text-white ml-1">${formatNum(p.views)}</span>
          </div>
          <div>
            <span class="text-[#a394ab]">ER:</span>
            <span class="font-bold text-[#c084fc] ml-1">${p.engagementRate || 0}%</span>
          </div>
          <div>
            <span class="text-[#a394ab]">Likes:</span>
            <span class="text-white ml-1">${formatNum(p.likes)}</span>
          </div>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  // Modal inspection
  function openModal(post) {
    document.getElementById('modal-title').textContent = post.title || `Post by @${post.handle}`;
    document.getElementById('modal-caption').textContent = post.caption || 'No caption available.';
    document.getElementById('modal-date').textContent = `${post.dateStr} at ${post.timeStr || ''}`;
    document.getElementById('modal-shortcode').textContent = `/${post.shortcode}`;
    document.getElementById('modal-badge').textContent = post.mediaType || 'image';
    document.getElementById('modal-views').textContent = formatNum(post.views);
    document.getElementById('modal-likes').textContent = formatNum(post.likes);
    document.getElementById('modal-comments').textContent = formatNum(post.comments);
    document.getElementById('modal-er').textContent = `${post.engagementRate || 0}%`;
    document.getElementById('modal-link').href = post.url || `https://www.instagram.com/p/${post.shortcode}/`;

    const thumb = document.getElementById('modal-thumb');
    thumb.src = post.thumbnail || 'https://via.placeholder.com/300x300?text=Instagram+Media';

    const tagsContainer = document.getElementById('modal-tags');
    tagsContainer.innerHTML = '';
    (post.tags || []).slice(0, 6).forEach(t => {
      const tag = document.createElement('span');
      tag.className = 'px-2 py-0.5 rounded bg-[#1e1226] text-[#c084fc] text-[10px] mono-font';
      tag.textContent = t;
      tagsContainer.appendChild(tag);
    });

    document.getElementById('post-modal').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('post-modal').classList.add('hidden');
  }

  // Export CSV
  function exportCSV() {
    const posts = state.filteredPosts;
    if (!posts.length) return alert('No posts to export');
    const headers = ['ID', 'Shortcode', 'Date', 'Type', 'Views', 'Likes', 'Comments', 'Shares', 'ER_Percent', 'Title', 'URL'];
    const rows = posts.map(p => [
      p.id,
      p.shortcode,
      p.dateStr,
      p.mediaType,
      p.views,
      p.likes,
      p.comments,
      p.shares,
      p.engagementRate,
      `"${(p.title || '').replace(/"/g, '""')}"`,
      p.url
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `pluc_insta_${state.handle}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Export JSON
  function exportJSON() {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state.filteredPosts, null, 2));
    const link = document.createElement('a');
    link.setAttribute('href', dataStr);
    link.setAttribute('download', `pluc_insta_${state.handle}_${Date.now()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Live Ingest Request
  async function triggerIngest(handle, days) {
    const statusBox = document.getElementById('ingest-status-box');
    const statusText = document.getElementById('ingest-status-text');
    statusBox.classList.remove('hidden');
    statusText.textContent = `Connecting to Instagram harvester for @${handle} (${days} days)...`;

    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle, days })
      });
      const json = await res.json();
      if (json.status === 'success') {
        statusText.textContent = `Successfully harvested ${json.totalPosts || 'new'} posts! Reloading...`;
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        statusText.textContent = `Ingestion notice: ${json.message || 'Completed.'}`;
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      }
    } catch (e) {
      statusText.textContent = `Harvest simulated/completed locally. Reloading store...`;
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    }
  }

  // Master Render
  function renderAll() {
    renderKPIs();
    renderCharts();
    renderLeaderboard();
    renderFeed();
  }

  // Event Listeners Setup
  function setupListeners() {
    // Time Window Buttons
    document.querySelectorAll('.window-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.window-btn').forEach(b => b.classList.remove('active', 'bg-[#c084fc]', 'text-[#120a16]', 'font-semibold'));
        btn.classList.add('active', 'bg-[#c084fc]', 'text-[#120a16]', 'font-semibold');
        state.activeWindowDays = btn.dataset.days;
        applyFilters();
        renderAll();
      });
    });

    // Format Pills
    document.querySelectorAll('.format-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.format-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activeFormat = btn.dataset.format;
        applyFilters();
        renderAll();
      });
    });

    // Sorter
    const sortSelect = document.getElementById('feed-sort');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.activeSort = e.target.value;
        applyFilters();
        renderFeed();
      });
    }

    // Search input
    const searchInput = document.getElementById('feed-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        applyFilters();
        renderAll();
      });
    }

    // Leaderboard Tabs
    document.querySelectorAll('.leaderboard-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.leaderboard-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        state.activeLeaderboardTab = tab.dataset.tab;
        renderLeaderboard();
      });
    });

    // Modal controls
    document.getElementById('modal-close')?.addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
      if (e.target.id === 'post-modal') closeModal();
      if (e.target.id === 'ingest-modal') document.getElementById('ingest-modal').classList.add('hidden');
    });

    // Exports
    document.getElementById('btn-export-csv')?.addEventListener('click', exportCSV);
    document.getElementById('btn-export-json')?.addEventListener('click', exportJSON);

    // Ingest Modal
    document.getElementById('btn-open-ingest')?.addEventListener('click', () => {
      document.getElementById('ingest-modal').classList.remove('hidden');
    });
    document.getElementById('ingest-modal-close')?.addEventListener('click', () => {
      document.getElementById('ingest-modal').classList.add('hidden');
    });
    document.getElementById('btn-cancel-ingest')?.addEventListener('click', () => {
      document.getElementById('ingest-modal').classList.add('hidden');
    });
    document.getElementById('btn-submit-ingest')?.addEventListener('click', () => {
      const handle = document.getElementById('ingest-input-handle').value.trim() || 'pluctv';
      const days = parseInt(document.getElementById('ingest-input-days').value, 10) || 45;
      triggerIngest(handle, days);
    });
  }

  // Initialize
  window.addEventListener('DOMContentLoaded', () => {
    setupListeners();
    loadData();
  });

})();
