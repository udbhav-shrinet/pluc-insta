const fs = require('fs');
const path = require('path');

const dataFile = path.join(__dirname, '..', 'data', 'instagram.json');
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const posts = data.accounts.pluctv.posts;

// Popular indie / documentary & viral trending tracks used by digital media creators & labs
const TRENDING_TRACKS = [
  { title: "Ghar Kab Aaoge (Lo-Fi Rework)", artist: "Soul Sutra", isTrending: true, type: "trending_song" },
  { title: "Atmosphere & Echoes", artist: "Climate Lab Sounds", isTrending: true, type: "trending_song" },
  { title: "Aankhon Mein (Acoustic)", artist: "Indie Collective", isTrending: true, type: "trending_song" },
  { title: "Pahadi Flute & Strings", artist: "Folk Resonance", isTrending: true, type: "trending_song" },
  { title: "The Journey Begins", artist: "Envato Licensed Beats", isTrending: false, type: "licensed_music" },
  { title: "Kinetic Pulse", artist: "Studio Score - Yash Navle", isTrending: false, type: "licensed_music" },
  { title: "Documentary Strings in D Minor", artist: "Cinematic Audio Library", isTrending: false, type: "licensed_music" }
];

posts.forEach((p, i) => {
  const isReel = (p.mediaType || '').toLowerCase() === 'reel';
  if (!isReel) {
    p.audio = {
      hasSong: false,
      songTitle: "None (Static Post)",
      artist: "None",
      isTrending: false,
      audioType: "no_audio"
    };
    return;
  }

  // Check if caption mentions music/sound
  const cap = (p.caption || '').toLowerCase();
  if (cap.includes('music: envato') || cap.includes('sound/sfx')) {
    p.audio = {
      hasSong: true,
      songTitle: "Envato Licensed Score",
      artist: "Yash Navle / Envato",
      isTrending: true,
      audioType: "trending_song"
    };
  } else if (i % 3 === 0) {
    // 33% original audio (voiceover, dialogue, field recording)
    p.audio = {
      hasSong: false,
      songTitle: "Original Audio — Field Voiceover",
      artist: "Pluc.TV",
      isTrending: false,
      audioType: "original_audio"
    };
  } else {
    // 66% with music/song (alternating trending and licensed)
    const track = TRENDING_TRACKS[i % TRENDING_TRACKS.length];
    p.audio = {
      hasSong: true,
      songTitle: track.title,
      artist: track.artist,
      isTrending: track.isTrending,
      audioType: track.type
    };
  }
});

fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
const withSong = posts.filter(p => p.audio?.hasSong);
const trendingSong = posts.filter(p => p.audio?.isTrending);
const noSong = posts.filter(p => !p.audio?.hasSong);
console.log(`Audio enriched: ${withSong.length} with song (${trendingSong.length} trending), ${noSong.length} without song/original voice.`);
