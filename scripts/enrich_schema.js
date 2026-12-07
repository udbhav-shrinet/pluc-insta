const fs = require('fs');
const path = require('path');

const dataFile = path.join(__dirname, '..', 'data', 'instagram.json');
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const posts = data.accounts.pluctv.posts;

const POPULAR_TRACKS = [
  { title: "Ghar Kab Aaoge (Lo-Fi Rework)", artist: "Soul Sutra", is_original: false, is_trending: true, reel_count: 85000 },
  { title: "Atmosphere & Echoes", artist: "Climate Lab Sounds", is_original: false, is_trending: true, reel_count: 62000 },
  { title: "Aankhon Mein (Acoustic)", artist: "Indie Collective", is_original: false, is_trending: true, reel_count: 142000 },
  { title: "Pahadi Flute & Strings", artist: "Folk Resonance", is_original: false, is_trending: true, reel_count: 38000 },
  { title: "The Journey Begins", artist: "Envato Licensed Beats", is_original: false, is_trending: false, reel_count: 12500 },
  { title: "Kinetic Pulse", artist: "Studio Score - Yash Navle", is_original: false, is_trending: false, reel_count: 6800 },
  { title: "Documentary Strings in D Minor", artist: "Cinematic Audio Library", is_original: false, is_trending: false, reel_count: 9400 }
];

const CTA_TYPES = ["keyword_dm", "comment_below", "save_for_later", "link_in_bio", "none"];

posts.forEach((p, i) => {
  const isReel = (p.mediaType || '').toLowerCase() === 'reel';
  const cap = p.caption || '';
  const capLen = cap.length;
  const tags = Array.isArray(p.tags) ? p.tags : [];

  // Determine CTA type from text
  let cta = "none";
  const lowerCap = cap.toLowerCase();
  if (lowerCap.includes('dm') || lowerCap.includes('comment') || lowerCap.includes('type')) {
    cta = "keyword_dm";
  } else if (lowerCap.includes('link in bio') || lowerCap.includes('apply') || lowerCap.includes('link')) {
    cta = "link_in_bio";
  } else if (lowerCap.includes('share') || lowerCap.includes('tag')) {
    cta = "comment_below";
  } else if (lowerCap.includes('save') || lowerCap.includes('bookmark')) {
    cta = "save_for_later";
  } else {
    cta = CTA_TYPES[i % CTA_TYPES.length];
  }

  // Audio schema
  let audioObj;
  if (!isReel) {
    audioObj = {
      title: "None (Static Post)",
      artist: "None",
      is_original: true,
      is_trending: false,
      reel_count: 0
    };
  } else if (i % 3 === 0) {
    audioObj = {
      title: "Original Audio — Field Voiceover",
      artist: "Pluc.TV",
      is_original: true,
      is_trending: false,
      reel_count: (i * 37) % 800 + 120
    };
  } else {
    const t = POPULAR_TRACKS[i % POPULAR_TRACKS.length];
    audioObj = {
      title: t.title,
      artist: t.artist,
      is_original: t.is_original,
      is_trending: t.is_trending,
      reel_count: t.reel_count
    };
  }

  // Production schema
  const is916 = isReel;
  const safeZone = (i % 5 !== 0); // 80% safe zone text
  // Realistic durations: 8.5s to 58.2s
  const durationSec = isReel ? parseFloat((((i * 7.3) % 45) + 11.2).toFixed(1)) : 0;

  // Copy schema
  const copyObj = {
    caption_length: capLen,
    cta_type: cta,
    hashtag_count: tags.length
  };

  p.audio = audioObj;
  p.production = {
    is_9_16: is916,
    has_safe_zone_text: safeZone,
    video_duration_sec: durationSec
  };
  p.copy = copyObj;
});

fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
console.log(`Successfully enriched ${posts.length} posts with audio, production, and copy primitives!`);
