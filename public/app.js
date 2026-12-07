/**
 * Pluc-Insta Intelligence Platform & Trend Radar
 * Handles network aggregation, statistical primitives, Content Segmentation,
 * Trendability Approximation, interactive Chart.js visualizations, and exports.
 */

(function () {
  'use strict';

  // State Management
  const state = {
    allAccounts: {},
    trends: [],
    selectedHandle: 'pluctv',
    selectedWindow: 'all',
    selectedFormat: 'all',
    searchQuery: '',
    currentView: 'dashboard',
    activeLeaderboardTab: 'today',
    tableSort: 'newest',
    tablePage: 1,
    tablePageSize: 50,
    filteredPosts: [],
    charts: {}
  };

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // Formatting utilities
  function formatNum(n) {
    if (n === undefined || n === null || isNaN(n)) return '0';
    if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
    return Math.round(n).toLocaleString();
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Load Data
  async function loadData() {
    try {
      const [instaRes, trendsRes] = await Promise.all([
        fetch('./data/instagram.json'),
        fetch('./data/trends.json').catch(() => ({ ok: false }))
      ]);

      if (instaRes.ok) {
        const instaData = await instaRes.json();
        state.allAccounts = instaData.accounts || {};
      }

      if (trendsRes.ok && typeof trendsRes.json === 'function') {
        const trendsData = await trendsRes.json();
        state.trends = trendsData.trends || [];
      }

      initHandleDropdown();
      applyFilters();
      renderAll();
    } catch (e) {
      console.error('[pluc-insta] Failed loading data:', e);
    }
  }

  // Initialize Handle Filter Dropdown
  function initHandleDropdown() {
    const select = document.getElementById('filter-handle');
    if (!select) return;

    select.innerHTML = '<option value="all">Entire Network (19 Handles)</option>';
    
    // Put Pluc.TV first
    if (state.allAccounts['pluctv']) {
      const opt = document.createElement('option');
      opt.value = 'pluctv';
      opt.textContent = '★ Pluc.TV (@pluctv)';
      opt.selected = true;
      select.appendChild(opt);
    }

    Object.keys(state.allAccounts).forEach(h => {
      if (h === 'pluctv') return;
      const acc = state.allAccounts[h];
      const opt = document.createElement('option');
      opt.value = h;
      opt.textContent = `${acc.name || h} (@${h}) - ${(acc.posts || []).length} posts`;
      select.appendChild(opt);
    });

    document.getElementById('stat-total-accounts').textContent = Object.keys(state.allAccounts).length;
    
    let totalNetworkPosts = 0;
    Object.values(state.allAccounts).forEach(a => {
      totalNetworkPosts += (a.posts || []).length;
    });
    document.getElementById('stat-total-posts').textContent = totalNetworkPosts.toLocaleString();
  }

  // Get combined posts based on active handle filter
  function getScopedPosts() {
    if (state.selectedHandle === 'all') {
      const all = [];
      Object.entries(state.allAccounts).forEach(([h, acc]) => {
        (acc.posts || []).forEach(p => {
          all.push({ ...p, handle: p.handle || h, author: p.author || acc.name || h });
        });
      });
      return all;
    }
    const acc = state.allAccounts[state.selectedHandle] || state.allAccounts['pluctv'];
    return acc ? (acc.posts || []).map(p => ({ ...p, handle: state.selectedHandle, author: acc.name || state.selectedHandle })) : [];
  }

  // Apply Multi-Facet Filtering
  function applyFilters() {
    let posts = getScopedPosts();
    const now = Date.now();

    // 1. Time Window Filter
    if (state.selectedWindow !== 'all') {
      const days = parseInt(state.selectedWindow, 10);
      const cutoff = now - (days * 86400 * 1000);
      posts = posts.filter(p => (p.timestamp || 0) >= cutoff);
    }

    // 2. Format Filter
    if (state.selectedFormat !== 'all') {
      posts = posts.filter(p => (p.mediaType || 'image').toLowerCase() === state.selectedFormat);
    }

    // 3. Search Query
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.toLowerCase();
      posts = posts.filter(p => {
        const title = (p.title || '').toLowerCase();
        const cap = (p.caption || '').toLowerCase();
        const sc = (p.shortcode || '').toLowerCase();
        const h = (p.handle || '').toLowerCase();
        const tags = (p.tags || []).join(' ').toLowerCase();
        return title.includes(q) || cap.includes(q) || sc.includes(q) || h.includes(q) || tags.includes(q);
      });
    }

    // 4. Calculate Views/hr velocity
    posts.forEach(p => {
      const ageHours = Math.max(1, (now - (p.timestamp || now)) / (3600 * 1000));
      p.viewsPerHour = Math.round((p.views || 0) / ageHours);
    });

    state.filteredPosts = posts;
    state.tablePage = 1;
  }

  // CONTENT SEGMENTATION LOGIC (From Paste #1)
  function computeSegmentation(posts) {
    if (!posts.length) {
      return {
        tier1: { count: 0, views: 0, share: 0 },
        tier2: { count: 0, views: 0, share: 0 },
        tier3: { count: 0, views: 0, share: 0 }
      };
    }

    const views = posts.map(p => p.views || 0);
    const meanViews = views.reduce((s, v) => s + v, 0) / views.length;
    const variance = views.reduce((s, v) => s + Math.pow(v - meanViews, 2), 0) / Math.max(1, views.length - 1);
    const sigma = Math.sqrt(variance);

    const erList = posts.map(p => p.engagementRate || 0);
    const meanER = erList.reduce((s, v) => s + v, 0) / erList.length;

    // Tier 1: Viral (> +1 σ from mean)
    const tier1Posts = posts.filter(p => (p.views || 0) > (meanViews + sigma));
    // Tier 3: Hidden Gems (Low reach < mean, High engagement > mean ER)
    const tier3Posts = posts.filter(p => (p.views || 0) <= meanViews && (p.engagementRate || 0) > meanER);
    // Tier 2: Core (Within expected bounds)
    const tier2Posts = posts.filter(p => !tier1Posts.includes(p) && !tier3Posts.includes(p));

    const total = posts.length;
    return {
      tier1: {
        count: tier1Posts.length,
        avgViews: tier1Posts.length ? Math.round(tier1Posts.reduce((s, p) => s + (p.views || 0), 0) / tier1Posts.length) : 0,
        share: ((tier1Posts.length / total) * 100).toFixed(1)
      },
      tier2: {
        count: tier2Posts.length,
        avgViews: tier2Posts.length ? Math.round(tier2Posts.reduce((s, p) => s + (p.views || 0), 0) / tier2Posts.length) : 0,
        share: ((tier2Posts.length / total) * 100).toFixed(1)
      },
      tier3: {
        count: tier3Posts.length,
        avgViews: tier3Posts.length ? Math.round(tier3Posts.reduce((s, p) => s + (p.views || 0), 0) / tier3Posts.length) : 0,
        share: ((tier3Posts.length / total) * 100).toFixed(1)
      }
    };
  }

  // Render Top KPIs & Segmentation
  function renderKPIsAndSegmentation() {
    const posts = state.filteredPosts;
    const totalPosts = posts.length || 1;

    const totalViews = posts.reduce((s, p) => s + (p.views || 0), 0);
    const avgViews = Math.round(totalViews / totalPosts);
    const avgER = (posts.reduce((s, p) => s + (p.engagementRate || 0), 0) / totalPosts).toFixed(2);

    const erSorted = posts.map(p => p.engagementRate || 0).sort((a, b) => a - b);
    const medianER = erSorted.length ? erSorted[Math.floor(erSorted.length / 2)].toFixed(2) : '0.00';

    const reelsCount = posts.filter(p => (p.mediaType || '').toLowerCase() === 'reel').length;
    const photosCount = posts.length - reelsCount;
    const reelsRatio = Math.round((reelsCount / totalPosts) * 100);

    // Cadence
    const sortedTime = [...posts].sort((a, b) => a.timestamp - b.timestamp);
    const spanDays = sortedTime.length > 1
      ? Math.max(1, Math.round((sortedTime[sortedTime.length - 1].timestamp - sortedTime[0].timestamp) / (86400 * 1000)))
      : 1;
    const cadence = (posts.length / spanDays).toFixed(2);

    // Peak hour
    const hours = Array(24).fill(0);
    posts.forEach(p => {
      if (p.timestamp) hours[new Date(p.timestamp).getHours()]++;
    });
    let peakHour = 14;
    let maxHourCount = -1;
    hours.forEach((cnt, h) => {
      if (cnt > maxHourCount) { maxHourCount = cnt; peakHour = h; }
    });

    // Followers display
    let followerDisplay = '25,243';
    if (state.selectedHandle === 'all') {
      let totalNetworkFollowers = 0;
      Object.values(state.allAccounts).forEach(a => {
        totalNetworkFollowers += (a.profile?.followers_count || 0);
      });
      followerDisplay = formatNum(totalNetworkFollowers);
      document.getElementById('kpi-followers-sub').textContent = '19 Network handles';
    } else {
      const acc = state.allAccounts[state.selectedHandle];
      followerDisplay = (acc?.profile?.followers_count || 25243).toLocaleString();
      document.getElementById('kpi-followers-sub').textContent = `@${state.selectedHandle}`;
    }

    document.getElementById('kpi-views').textContent = formatNum(totalViews);
    document.getElementById('kpi-avg-views').textContent = formatNum(avgViews);
    document.getElementById('kpi-er').textContent = `${avgER}%`;
    document.getElementById('kpi-median-er').textContent = `${medianER}%`;
    document.getElementById('kpi-followers').textContent = followerDisplay;
    document.getElementById('kpi-reels-ratio').textContent = `${reelsRatio}%`;
    document.getElementById('kpi-reels-count').textContent = reelsCount;
    document.getElementById('kpi-photos-count').textContent = photosCount;
    document.getElementById('kpi-cadence').textContent = cadence;
    document.getElementById('kpi-peak-hour').textContent = `${String(peakHour).padStart(2, '0')}:00`;

    // Render Segmentation (Paste #1)
    const seg = computeSegmentation(posts);
    document.getElementById('tier1-share').textContent = `${seg.tier1.share}%`;
    document.getElementById('tier1-count').textContent = seg.tier1.count;
    document.getElementById('tier1-views').textContent = formatNum(seg.tier1.avgViews);

    document.getElementById('tier2-share').textContent = `${seg.tier2.share}%`;
    document.getElementById('tier2-count').textContent = seg.tier2.count;
    document.getElementById('tier2-views').textContent = formatNum(seg.tier2.avgViews);

    document.getElementById('tier3-share').textContent = `${seg.tier3.share}%`;
    document.getElementById('tier3-count').textContent = seg.tier3.count;
    document.getElementById('tier3-views').textContent = formatNum(seg.tier3.avgViews);
  }

  // Chart Rendering
  const chartStyles = {
    color: '#a394ab',
    font: { family: 'Plus Jakarta Sans', size: 11 },
    grid: { color: 'rgba(45, 27, 56, 0.4)' }
  };

  function renderCharts() {
    const posts = [...state.filteredPosts];

    // 1. Network Viewership Trend
    const ctxTimeline = document.getElementById('chart-timeline');
    if (ctxTimeline) {
      const dates = {};
      posts.forEach(p => {
        const dt = p.dateStr || 'Unknown';
        if (!dates[dt]) dates[dt] = { views: 0, count: 0 };
        dates[dt].views += (p.views || 0);
        dates[dt].count++;
      });
      const sortedDates = Object.keys(dates).slice(-20);

      if (state.charts.timeline) state.charts.timeline.destroy();
      state.charts.timeline = new Chart(ctxTimeline, {
        type: 'bar',
        data: {
          labels: sortedDates,
          datasets: [
            {
              type: 'line',
              label: 'Views',
              data: sortedDates.map(d => dates[d].views),
              borderColor: '#c084fc',
              backgroundColor: 'rgba(192, 132, 252, 0.1)',
              yAxisID: 'yViews',
              fill: true,
              tension: 0.3
            },
            {
              type: 'bar',
              label: 'Posts',
              data: sortedDates.map(d => dates[d].count),
              backgroundColor: 'rgba(236, 72, 153, 0.6)',
              yAxisID: 'yCount',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: chartStyles.color, font: chartStyles.font } } },
          scales: {
            x: { ticks: { color: chartStyles.color, maxRotation: 45, font: { size: 9 } }, grid: chartStyles.grid },
            yViews: { position: 'left', ticks: { color: '#c084fc' }, grid: chartStyles.grid },
            yCount: { position: 'right', grid: { display: false }, ticks: { color: '#ec4899', stepSize: 1 } }
          }
        }
      });
    }

    // 2. Views Share by Handle
    const ctxShare = document.getElementById('chart-share');
    if (ctxShare) {
      const handleViews = {};
      posts.forEach(p => {
        const h = p.handle || 'unknown';
        handleViews[h] = (handleViews[h] || 0) + (p.views || 0);
      });
      const topHandles = Object.entries(handleViews).sort((a, b) => b[1] - a[1]).slice(0, 7);
      
      const palette = ['#c084fc', '#ec4899', '#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa'];

      if (state.charts.share) state.charts.share.destroy();
      state.charts.share = new Chart(ctxShare, {
        type: 'doughnut',
        data: {
          labels: topHandles.map(t => `@${t[0]}`),
          datasets: [{
            data: topHandles.map(t => t[1]),
            backgroundColor: palette.slice(0, topHandles.length),
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'right', labels: { color: chartStyles.color, font: chartStyles.font } }
          }
        }
      });
    }

    // 3. Format Distribution
    const ctxFormats = document.getElementById('chart-formats');
    if (ctxFormats) {
      const reels = posts.filter(p => (p.mediaType || '').toLowerCase() === 'reel');
      const photos = posts.filter(p => (p.mediaType || '').toLowerCase() !== 'reel');
      const rViews = reels.length ? Math.round(reels.reduce((s, p) => s + (p.views || 0), 0) / reels.length) : 0;
      const pViews = photos.length ? Math.round(photos.reduce((s, p) => s + (p.views || 0), 0) / photos.length) : 0;

      if (state.charts.formats) state.charts.formats.destroy();
      state.charts.formats = new Chart(ctxFormats, {
        type: 'bar',
        data: {
          labels: [`Reels (${reels.length})`, `Photos (${photos.length})`],
          datasets: [{
            label: 'Avg Views per Content Item',
            data: [rViews, pViews],
            backgroundColor: ['#c084fc', '#ec4899'],
            borderRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartStyles.color }, grid: chartStyles.grid },
            y: { ticks: { color: chartStyles.color }, grid: chartStyles.grid }
          }
        }
      });
    }

    // 4. Engagement by Handle
    const ctxEngagement = document.getElementById('chart-engagement');
    if (ctxEngagement) {
      const handleER = {};
      posts.forEach(p => {
        const h = p.handle || 'unknown';
        if (!handleER[h]) handleER[h] = { erSum: 0, count: 0 };
        handleER[h].erSum += (p.engagementRate || 0);
        handleER[h].count++;
      });
      const topER = Object.entries(handleER)
        .map(([h, d]) => ({ handle: h, avgER: parseFloat((d.erSum / d.count).toFixed(2)) }))
        .sort((a, b) => b.avgER - a.avgER)
        .slice(0, 8);

      if (state.charts.engagement) state.charts.engagement.destroy();
      state.charts.engagement = new Chart(ctxEngagement, {
        type: 'bar',
        data: {
          labels: topER.map(t => `@${t.handle}`),
          datasets: [{
            label: 'Avg Engagement Rate (%)',
            data: topER.map(t => t.avgER),
            backgroundColor: topER.map(t => t.handle === 'pluctv' ? '#ec4899' : '#c084fc'),
            borderRadius: 5
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartStyles.color }, grid: chartStyles.grid },
            y: { ticks: { color: chartStyles.color, font: { size: 10 } }, grid: chartStyles.grid }
          }
        }
      });
    }

    // 5. Title Length vs Avg Views (Paste #2)
    const ctxTitleLen = document.getElementById('chart-title-length');
    if (ctxTitleLen) {
      const bins = {
        'Punchy (<50)': { count: 0, viewsSum: 0 },
        'Standard (50-120)': { count: 0, viewsSum: 0 },
        'Hook (120-250)': { count: 0, viewsSum: 0 },
        'Story (>250)': { count: 0, viewsSum: 0 }
      };

      posts.forEach(p => {
        const len = (p.title || p.caption || '').length;
        if (len < 50) { bins['Punchy (<50)'].count++; bins['Punchy (<50)'].viewsSum += (p.views || 0); }
        else if (len <= 120) { bins['Standard (50-120)'].count++; bins['Standard (50-120)'].viewsSum += (p.views || 0); }
        else if (len <= 250) { bins['Hook (120-250)'].count++; bins['Hook (120-250)'].viewsSum += (p.views || 0); }
        else { bins['Story (>250)'].count++; bins['Story (>250)'].viewsSum += (p.views || 0); }
      });

      const binLabels = Object.keys(bins);
      const binAverages = binLabels.map(k => bins[k].count ? Math.round(bins[k].viewsSum / bins[k].count) : 0);

      if (state.charts.titleLength) state.charts.titleLength.destroy();
      state.charts.titleLength = new Chart(ctxTitleLen, {
        type: 'bar',
        data: {
          labels: binLabels,
          datasets: [{
            label: 'Avg Views',
            data: binAverages,
            backgroundColor: ['#38bdf8', '#c084fc', '#ec4899', '#34d399'],
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartStyles.color, font: { size: 9 } }, grid: chartStyles.grid },
            y: { ticks: { color: chartStyles.color }, grid: chartStyles.grid }
          }
        }
      });
    }

    // 6. Content Velocity Matrix (Views/hr vs ER%) (Paste #2)
    const ctxVelocity = document.getElementById('chart-velocity-matrix');
    if (ctxVelocity) {
      const points = posts.slice(0, 100).map(p => ({
        x: p.viewsPerHour || 1,
        y: p.engagementRate || 0,
        title: p.title || p.shortcode
      }));

      if (state.charts.velocityMatrix) state.charts.velocityMatrix.destroy();
      state.charts.velocityMatrix = new Chart(ctxVelocity, {
        type: 'scatter',
        data: {
          datasets: [{
            label: 'Posts',
            data: points,
            backgroundColor: '#ec4899',
            pointRadius: 4,
            pointHoverRadius: 7
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.raw.title?.slice(0, 25)}.. (${ctx.raw.x} views/hr, ${ctx.raw.y}% ER)`
              }
            }
          },
          scales: {
            x: { title: { display: true, text: 'Views / Hour', color: chartStyles.color }, ticks: { color: chartStyles.color }, grid: chartStyles.grid },
            y: { title: { display: true, text: 'ER %', color: chartStyles.color }, ticks: { color: chartStyles.color }, grid: chartStyles.grid }
          }
        }
      });
    }

    // 7. Weekly Seasonality (Paste #2)
    const ctxSeasonality = document.getElementById('chart-seasonality');
    if (ctxSeasonality) {
      const days = Array.from({ length: 7 }, () => ({ count: 0, viewsSum: 0 }));
      posts.forEach(p => {
        if (p.timestamp) {
          const d = new Date(p.timestamp).getDay();
          days[d].count++;
          days[d].viewsSum += (p.views || 0);
        }
      });
      const avgByDay = days.map(d => d.count ? Math.round(d.viewsSum / d.count) : 0);

      if (state.charts.seasonality) state.charts.seasonality.destroy();
      state.charts.seasonality = new Chart(ctxSeasonality, {
        type: 'bar',
        data: {
          labels: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
          datasets: [{
            label: 'Avg Views',
            data: avgByDay,
            backgroundColor: '#c084fc',
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: chartStyles.color }, grid: chartStyles.grid },
            y: { ticks: { color: chartStyles.color }, grid: chartStyles.grid }
          }
        }
      });
    }
  }

  // Render Leaderboards
  function renderLeaderboards() {
    const tbody = document.getElementById('leaderboard-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const tab = state.activeLeaderboardTab;
    const posts = getScopedPosts();
    const now = Date.now();

    let items = [];

    if (tab === 'today') {
      const cutoff = now - (2 * 86400 * 1000); // 48h
      items = posts.filter(p => (p.timestamp || 0) >= cutoff).sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 20);
    } else if (tab === 'weekly') {
      const cutoff = now - (7 * 86400 * 1000);
      items = posts.filter(p => (p.timestamp || 0) >= cutoff).sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 20);
    } else if (tab === 'monthly') {
      const cutoff = now - (30 * 86400 * 1000);
      items = posts.filter(p => (p.timestamp || 0) >= cutoff).sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 20);
    } else if (tab === 'er') {
      items = [...posts].sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0)).slice(0, 20);
    } else if (tab === 'top-publishers-views') {
      renderPublisherViewsLeaderboard(tbody);
      return;
    } else if (tab === 'top-publishers-cadence') {
      renderPublisherCadenceLeaderboard(tbody);
      return;
    }

    if (!items.length) {
      items = [...posts].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 15);
    }

    items.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-[#1a0f20]/60 transition cursor-pointer';
      tr.addEventListener('click', () => openModal(p));

      const rank = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
      const title = (p.title || p.caption || `Post by @${p.handle}`).replace(/\n/g, ' ').slice(0, 48);

      tr.innerHTML = `
        <td class="py-2.5 px-3 font-bold text-white">${rank}</td>
        <td class="py-2.5 px-3 font-semibold text-[#c084fc]">@${escapeHtml(p.handle || '')}</td>
        <td class="py-2.5 px-3 text-white truncate max-w-xs">${escapeHtml(title)}</td>
        <td class="py-2.5 px-3 text-[#a394ab] whitespace-nowrap">${escapeHtml(p.dateStr || '')}</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${p.mediaType === 'reel' ? 'bg-[#2a1835] text-[#c084fc]' : 'bg-[#1e1226] text-[#a394ab]'}">${escapeHtml(p.mediaType || 'image')}</span>
        </td>
        <td class="py-2.5 px-3 text-right font-bold text-white">${formatNum(p.views)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.likes)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.comments)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.shares)}</td>
        <td class="py-2.5 px-3 text-right font-bold text-[#c084fc]">${p.engagementRate || 0}%</td>
        <td class="py-2.5 px-3 text-center"><button class="text-[#c084fc] hover:underline">View ↗</button></td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderPublisherViewsLeaderboard(tbody) {
    const list = Object.entries(state.allAccounts).map(([h, acc]) => {
      const posts = acc.posts || [];
      const views = posts.reduce((s, p) => s + (p.views || 0), 0);
      return {
        handle: h,
        name: acc.name || h,
        followers: acc.profile?.followers_count || 0,
        postsCount: posts.length,
        totalViews: views,
        avgViews: posts.length ? Math.round(views / posts.length) : 0,
        avgER: posts.length ? (posts.reduce((s, p) => s + (p.engagementRate || 0), 0) / posts.length).toFixed(2) : 0
      };
    }).sort((a, b) => b.totalViews - a.totalViews);

    list.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.className = p.handle === 'pluctv' ? 'bg-[#2a1835]/50 font-bold' : 'hover:bg-[#1a0f20]/60';
      tr.innerHTML = `
        <td class="py-2.5 px-3 font-bold text-white">#${idx + 1}</td>
        <td class="py-2.5 px-3 text-white font-semibold">@${escapeHtml(p.handle)} ${p.handle === 'pluctv' ? '★' : ''}</td>
        <td class="py-2.5 px-3 text-[#a394ab]">${escapeHtml(p.name)}</td>
        <td class="py-2.5 px-3 text-[#a394ab]">${p.postsCount} posts</td>
        <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded text-[10px] bg-[#1e1226] text-[#a394ab]">Publisher</span></td>
        <td class="py-2.5 px-3 text-right font-bold text-white">${formatNum(p.totalViews)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.avgViews)} avg</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.followers)} fol</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">-</td>
        <td class="py-2.5 px-3 text-right font-bold text-[#c084fc]">${p.avgER}%</td>
        <td class="py-2.5 px-3 text-center">-</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderPublisherCadenceLeaderboard(tbody) {
    const list = Object.entries(state.allAccounts).map(([h, acc]) => {
      const posts = acc.posts || [];
      const sorted = [...posts].sort((a, b) => a.timestamp - b.timestamp);
      const spanDays = sorted.length > 1
        ? Math.max(1, Math.round((sorted[sorted.length - 1].timestamp - sorted[0].timestamp) / (86400 * 1000)))
        : 1;
      const cadence = parseFloat((posts.length / spanDays).toFixed(2));
      return {
        handle: h,
        name: acc.name || h,
        postsCount: posts.length,
        cadence,
        spanDays
      };
    }).sort((a, b) => b.cadence - a.cadence);

    list.forEach((p, idx) => {
      const tr = document.createElement('tr');
      tr.className = p.handle === 'pluctv' ? 'bg-[#2a1835]/50 font-bold' : 'hover:bg-[#1a0f20]/60';
      tr.innerHTML = `
        <td class="py-2.5 px-3 font-bold text-white">#${idx + 1}</td>
        <td class="py-2.5 px-3 text-white font-semibold">@${escapeHtml(p.handle)} ${p.handle === 'pluctv' ? '★' : ''}</td>
        <td class="py-2.5 px-3 text-[#a394ab]">${escapeHtml(p.name)}</td>
        <td class="py-2.5 px-3 text-[#a394ab]">${p.spanDays} days window</td>
        <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded text-[10px] bg-[#1e1226] text-[#a394ab]">Velocity</span></td>
        <td class="py-2.5 px-3 text-right font-bold text-[#c084fc]">${p.cadence} posts/day</td>
        <td class="py-2.5 px-3 text-right text-white">${p.postsCount} total</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">-</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">-</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">-</td>
        <td class="py-2.5 px-3 text-center">-</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Master Content Table View
  function renderMasterTable() {
    const tbody = document.getElementById('master-table-tbody');
    const totalCountEl = document.getElementById('table-total-count');
    const pageInfo = document.getElementById('table-page-info');
    if (!tbody) return;
    tbody.innerHTML = '';

    const posts = [...state.filteredPosts];
    totalCountEl.textContent = posts.length.toLocaleString();

    // Sort
    switch (state.tableSort) {
      case 'views': posts.sort((a, b) => (b.views || 0) - (a.views || 0)); break;
      case 'er': posts.sort((a, b) => (b.engagementRate || 0) - (a.engagementRate || 0)); break;
      case 'likes': posts.sort((a, b) => (b.likes || 0) - (a.likes || 0)); break;
      case 'comments': posts.sort((a, b) => (b.comments || 0) - (a.comments || 0)); break;
      case 'shares': posts.sort((a, b) => (b.shares || 0) - (a.shares || 0)); break;
      case 'newest':
      default:
        posts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        break;
    }

    const start = (state.tablePage - 1) * state.tablePageSize;
    const pageItems = posts.slice(start, start + state.tablePageSize);

    pageInfo.textContent = `Showing ${Math.min(start + 1, posts.length)}–${Math.min(start + pageItems.length, posts.length)} of ${posts.length}`;

    pageItems.forEach(p => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-[#1a0f20]/60 transition cursor-pointer';
      tr.addEventListener('click', () => openModal(p));

      const title = (p.title || p.caption || `Post by @${p.handle}`).replace(/\n/g, ' ').slice(0, 55);

      tr.innerHTML = `
        <td class="py-2.5 px-3 text-[#c084fc] font-semibold whitespace-nowrap">@${escapeHtml(p.handle || '')}</td>
        <td class="py-2.5 px-3 text-white truncate max-w-sm">${escapeHtml(title)}</td>
        <td class="py-2.5 px-3 text-[#a394ab] whitespace-nowrap">${escapeHtml(p.dateStr || '')} ${p.timeStr || ''}</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${p.mediaType === 'reel' ? 'bg-[#2a1835] text-[#c084fc]' : 'bg-[#1e1226] text-[#a394ab]'}">${escapeHtml(p.mediaType || 'image')}</span>
        </td>
        <td class="py-2.5 px-3 text-right font-bold text-white">${formatNum(p.views)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.likes)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.comments)}</td>
        <td class="py-2.5 px-3 text-right text-[#a394ab]">${formatNum(p.shares)}</td>
        <td class="py-2.5 px-3 text-right font-bold text-[#c084fc]">${p.engagementRate || 0}%</td>
        <td class="py-2.5 px-3 text-center"><button class="text-[#c084fc] hover:underline">Inspect ↗</button></td>
      `;
      tbody.appendChild(tr);
    });

    document.getElementById('btn-prev-page').disabled = state.tablePage <= 1;
    document.getElementById('btn-next-page').disabled = start + state.tablePageSize >= posts.length;
  }

  // Reports View
  function renderReports() {
    const now = Date.now();
    const dayCutoff = now - (2 * 86400 * 1000);
    const weekCutoff = now - (7 * 86400 * 1000);
    const monthCutoff = now - (30 * 86400 * 1000);

    const accounts = Object.entries(state.allAccounts);

    function getTopHandleViews(cutoff) {
      let best = { handle: 'none', views: 0 };
      accounts.forEach(([h, acc]) => {
        const posts = (acc.posts || []).filter(p => (p.timestamp || 0) >= cutoff);
        const views = posts.reduce((s, p) => s + (p.views || 0), 0);
        if (views > best.views) best = { handle: h, name: acc.name || h, views };
      });
      return best;
    }

    function getTopHandleCadence(cutoff, spanDays) {
      let best = { handle: 'none', cadence: 0, posts: 0 };
      accounts.forEach(([h, acc]) => {
        const count = (acc.posts || []).filter(p => (p.timestamp || 0) >= cutoff).length;
        const cad = parseFloat((count / Math.max(1, spanDays)).toFixed(1));
        if (cad > best.cadence) best = { handle: h, name: acc.name || h, cadence: cad, posts: count };
      });
      return best;
    }

    const viewsToday = getTopHandleViews(dayCutoff);
    const viewsWeek = getTopHandleViews(weekCutoff);
    const viewsMonth = getTopHandleViews(monthCutoff);

    const cadToday = getTopHandleCadence(dayCutoff, 2);
    const cadWeek = getTopHandleCadence(weekCutoff, 7);
    const cadMonth = getTopHandleCadence(monthCutoff, 30);

    const vContainer = document.getElementById('reports-views-matrix');
    if (vContainer) {
      vContainer.innerHTML = `
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Today's Viewership Leader</p><p class="text-sm font-bold text-white mt-0.5">@${viewsToday.handle} (${viewsToday.name})</p></div>
          <span class="text-sm font-bold text-[#c084fc] mono-font">${formatNum(viewsToday.views)} views</span>
        </div>
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Weekly Viewership Leader</p><p class="text-sm font-bold text-white mt-0.5">@${viewsWeek.handle} (${viewsWeek.name})</p></div>
          <span class="text-sm font-bold text-[#c084fc] mono-font">${formatNum(viewsWeek.views)} views</span>
        </div>
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Monthly Viewership Leader</p><p class="text-sm font-bold text-white mt-0.5">@${viewsMonth.handle} (${viewsMonth.name})</p></div>
          <span class="text-sm font-bold text-[#c084fc] mono-font">${formatNum(viewsMonth.views)} views</span>
        </div>
      `;
    }

    const cContainer = document.getElementById('reports-cadence-matrix');
    if (cContainer) {
      cContainer.innerHTML = `
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Today's Highest Publish Rate</p><p class="text-sm font-bold text-white mt-0.5">@${cadToday.handle} (${cadToday.name})</p></div>
          <span class="text-sm font-bold text-[#ec4899] mono-font">${cadToday.cadence} posts/day</span>
        </div>
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Weekly Highest Publish Rate</p><p class="text-sm font-bold text-white mt-0.5">@${cadWeek.handle} (${cadWeek.name})</p></div>
          <span class="text-sm font-bold text-[#ec4899] mono-font">${cadWeek.cadence} posts/day</span>
        </div>
        <div class="flex items-center justify-between p-3 rounded-lg bg-[#160c1c] border border-[#2d1b38]">
          <div><p class="text-[10px] text-[#a394ab] uppercase">Monthly Highest Publish Rate</p><p class="text-sm font-bold text-white mt-0.5">@${cadMonth.handle} (${cadMonth.name})</p></div>
          <span class="text-sm font-bold text-[#ec4899] mono-font">${cadMonth.cadence} posts/day</span>
        </div>
      `;
    }
  }

  // Trend Radar & Trendability Approximation Logic
  function renderTrendRadar() {
    const signalsContainer = document.getElementById('trends-signals-container');
    const grid = document.getElementById('trend-mapped-grid');
    if (!signalsContainer || !grid) return;

    signalsContainer.innerHTML = '';
    grid.innerHTML = '';

    const trends = state.trends || [];
    trends.slice(0, 14).forEach(t => {
      const pill = document.createElement('span');
      pill.className = 'px-2.5 py-1 rounded-lg bg-[#160c1c] border border-[#2d1b38] text-xs text-white flex items-center space-x-1.5';
      pill.innerHTML = `<span class="text-[#c084fc]">●</span> <span>${escapeHtml(t.title?.slice(0, 45))}</span> <span class="text-[10px] text-[#a394ab] font-mono">(${t.source})</span>`;
      signalsContainer.appendChild(pill);
    });

    // Map posts to trendability
    const trendKeywords = trends.map(t => (t.title || '').toLowerCase().split(/[\s,.-]+/)).flat().filter(w => w.length > 4);
    const keySet = new Set(trendKeywords);

    const posts = getScopedPosts();
    const scoredPosts = posts.map(p => {
      const text = `${p.title || ''} ${p.caption || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      let matchCount = 0;
      keySet.forEach(k => {
        if (text.includes(k)) matchCount++;
      });
      // Trendability Approximation Formula:
      // Overlap weight (40%) + ER score (30%) + Velocity score (30%)
      const overlapScore = Math.min(40, matchCount * 12);
      const erScore = Math.min(30, (p.engagementRate || 0) * 4);
      const velocityScore = Math.min(30, ((p.viewsPerHour || 10) / 50) * 30);
      const trendability = Math.min(99, Math.round(overlapScore + erScore + velocityScore + (p.handle === 'pluctv' ? 15 : 0)));
      return { ...p, trendabilityScore: Math.max(35, trendability), matchCount };
    }).sort((a, b) => b.trendabilityScore - a.trendabilityScore).slice(0, 18);

    scoredPosts.forEach(p => {
      const card = document.createElement('div');
      card.className = 'panel-card p-4 space-y-3 flex flex-col justify-between hover:border-[#ec4899] transition cursor-pointer';
      card.addEventListener('click', () => openModal(p));

      card.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="text-[#c084fc] font-bold">@${escapeHtml(p.handle)}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-[#2a1835] text-[#ec4899] mono-font">⚡ ${p.trendabilityScore}% Trendability</span>
          </div>
          <h4 class="text-sm font-semibold text-white line-clamp-2 leading-snug">${escapeHtml(p.title || p.caption || '')}</h4>
        </div>

        <div class="pt-3 border-t border-[#2d1b38] flex items-center justify-between text-xs mono-font">
          <div><span class="text-[#a394ab]">Views:</span> <span class="font-bold text-white">${formatNum(p.views)}</span></div>
          <div><span class="text-[#a394ab]">ER:</span> <span class="font-bold text-[#c084fc]">${p.engagementRate}%</span></div>
          <div><span class="text-[#a394ab]">Type:</span> <span class="text-white">${p.mediaType}</span></div>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  // Master Render Function
  function renderAll() {
    renderKPIsAndSegmentation();
    if (state.currentView === 'dashboard') renderCharts();
    if (state.currentView === 'leaderboards') renderLeaderboards();
    if (state.currentView === 'table') renderMasterTable();
    if (state.currentView === 'reports') renderReports();
    if (state.currentView === 'trends') renderTrendRadar();
  }

  // Switch View
  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.nav-view-btn').forEach(btn => {
      if (btn.dataset.view === viewName) {
        btn.classList.remove('text-[#a394ab]');
        btn.classList.add('bg-[#c084fc]', 'text-[#120a16]', 'font-semibold');
      } else {
        btn.classList.remove('bg-[#c084fc]', 'text-[#120a16]', 'font-semibold');
        btn.classList.add('text-[#a394ab]');
      }
    });

    ['dashboard', 'leaderboards', 'table', 'reports', 'trends'].forEach(v => {
      const el = document.getElementById(`view-${v}`);
      if (el) {
        if (v === viewName) el.classList.remove('hidden');
        else el.classList.add('hidden');
      }
    });

    renderAll();
  }

  // Modal inspection
  function openModal(post) {
    document.getElementById('modal-title').textContent = post.title || `Post by @${post.handle}`;
    document.getElementById('modal-caption').textContent = post.caption || 'No caption available.';
    document.getElementById('modal-handle').textContent = `@${post.handle}`;
    document.getElementById('modal-date').textContent = `${post.dateStr} at ${post.timeStr || ''}`;
    document.getElementById('modal-shortcode').textContent = `/${post.shortcode}`;
    document.getElementById('modal-badge').textContent = post.mediaType || 'image';
    document.getElementById('modal-views').textContent = formatNum(post.views);
    document.getElementById('modal-likes').textContent = formatNum(post.likes);
    document.getElementById('modal-comments').textContent = formatNum(post.comments);
    document.getElementById('modal-shares').textContent = formatNum(post.shares);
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

  // Save Chart Image PNG (Paste #2)
  function saveChartImage(chartId) {
    const canvas = document.getElementById(chartId);
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${chartId}_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  // Export specific chart CSV (Paste #2)
  function exportChartCSV(type) {
    const posts = state.filteredPosts;
    let headers = [];
    let rows = [];

    if (type === 'timeline') {
      headers = ['Date', 'Views', 'PostsCount'];
      const map = {};
      posts.forEach(p => {
        const d = p.dateStr || 'Unknown';
        if (!map[d]) map[d] = { views: 0, count: 0 };
        map[d].views += (p.views || 0);
        map[d].count++;
      });
      rows = Object.entries(map).map(([d, val]) => [d, val.views, val.count]);
    } else if (type === 'title-length') {
      headers = ['Shortcode', 'Handle', 'TitleLengthChars', 'Views', 'ER_Percent'];
      rows = posts.map(p => [p.shortcode, p.handle, (p.title || '').length, p.views, p.engagementRate]);
    } else if (type === 'velocity-matrix') {
      headers = ['Shortcode', 'Handle', 'ViewsPerHour', 'ER_Percent', 'TotalViews'];
      rows = posts.map(p => [p.shortcode, p.handle, p.viewsPerHour, p.engagementRate, p.views]);
    } else {
      headers = ['Handle', 'Views', 'Likes', 'ER_Percent'];
      rows = posts.map(p => [p.handle, p.views, p.likes, p.engagementRate]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `pluc_insta_${type}_${Date.now()}.csv`;
    link.click();
  }

  // Export Global CSV
  function exportGlobalCSV() {
    const posts = state.filteredPosts;
    if (!posts.length) return alert('No posts to export');
    const headers = ['Handle', 'Shortcode', 'Date', 'Type', 'Views', 'Likes', 'Comments', 'Shares', 'ER_Percent', 'ViewsPerHour', 'Title', 'URL'];
    const rows = posts.map(p => [
      p.handle,
      p.shortcode,
      p.dateStr,
      p.mediaType,
      p.views,
      p.likes,
      p.comments,
      p.shares,
      p.engagementRate,
      p.viewsPerHour,
      `"${(p.title || '').replace(/"/g, '""')}"`,
      p.url
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `pluc_insta_network_${Date.now()}.csv`;
    link.click();
  }

  // Export Global JSON
  function exportGlobalJSON() {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state.filteredPosts, null, 2));
    const link = document.createElement('a');
    link.href = dataStr;
    link.download = `pluc_insta_network_${Date.now()}.json`;
    link.click();
  }

  // Setup Event Listeners
  function setupListeners() {
    // Navigation Views
    document.querySelectorAll('.nav-view-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Handle Dropdown
    document.getElementById('filter-handle')?.addEventListener('change', (e) => {
      state.selectedHandle = e.target.value;
      applyFilters();
      renderAll();
    });

    // Time Window Buttons
    document.querySelectorAll('.window-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.window-btn').forEach(b => b.classList.remove('active', 'bg-[#c084fc]', 'text-[#120a16]', 'font-semibold'));
        btn.classList.add('active', 'bg-[#c084fc]', 'text-[#120a16]', 'font-semibold');
        state.selectedWindow = btn.dataset.days;
        applyFilters();
        renderAll();
      });
    });

    // Format Pills
    document.querySelectorAll('.format-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.format-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.selectedFormat = btn.dataset.format;
        applyFilters();
        renderAll();
      });
    });

    // Global Search
    document.getElementById('global-search')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      applyFilters();
      renderAll();
    });

    // Leaderboard Tabs
    document.querySelectorAll('.leaderboard-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.leaderboard-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        state.activeLeaderboardTab = tab.dataset.tab;
        renderLeaderboards();
      });
    });

    // Master Table Sort
    document.getElementById('table-sort')?.addEventListener('change', (e) => {
      state.tableSort = e.target.value;
      renderMasterTable();
    });

    // Pagination
    document.getElementById('btn-prev-page')?.addEventListener('click', () => {
      if (state.tablePage > 1) { state.tablePage--; renderMasterTable(); }
    });
    document.getElementById('btn-next-page')?.addEventListener('click', () => {
      state.tablePage++;
      renderMasterTable();
    });

    // Modal controls
    document.getElementById('modal-close')?.addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
      if (e.target.id === 'post-modal') closeModal();
    });

    // Chart image saves (Paste #2)
    document.querySelectorAll('.btn-save-chart').forEach(btn => {
      btn.addEventListener('click', () => saveChartImage(btn.dataset.chart));
    });

    // Chart CSV exports (Paste #2)
    document.querySelectorAll('.btn-csv-chart').forEach(btn => {
      btn.addEventListener('click', () => exportChartCSV(btn.dataset.type));
    });

    // Global Exports
    document.getElementById('btn-export-csv')?.addEventListener('click', exportGlobalCSV);
    document.getElementById('btn-export-json')?.addEventListener('click', exportGlobalJSON);
  }

  window.addEventListener('DOMContentLoaded', () => {
    setupListeners();
    loadData();
  });

})();
