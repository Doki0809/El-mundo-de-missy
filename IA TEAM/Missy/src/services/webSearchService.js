'use strict';

const { tavily } = require('@tavily/core');
const axios = require('axios');

const getClient = (() => {
  let client = null;
  return () => {
    if (!client) client = tavily({ apiKey: process.env.TAVILY_API_KEY });
    return client;
  };
})();

/**
 * Search the web using Tavily.
 */
async function searchWeb(query) {
  const res = await getClient().search(query, {
    maxResults: 5,
    searchDepth: 'basic',
    includeAnswer: true,
  });

  let output = '';
  if (res.answer) output += `Respuesta directa: ${res.answer}\n\n`;
  if (res.results?.length) {
    output += res.results.map((r, i) =>
      `${i + 1}. ${r.title}\n${r.url}\n${r.content?.slice(0, 300)}...`
    ).join('\n\n');
  }
  return output || 'Sin resultados.';
}

/**
 * Extract YouTube video ID from a URL.
 */
function extractYouTubeId(url) {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

/**
 * Get YouTube video info via Data API v3.
 * Transcripts via timedtext (no extra package needed).
 */
async function getYouTubeContent(url) {
  const videoId = extractYouTubeId(url);
  if (!videoId) return 'No pude extraer el ID del video de YouTube.';

  const apiKey = process.env.YOUTUBE_API_KEY;

  // Metadata
  let meta = '';
  try {
    const { data } = await axios.get(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoId}&key=${apiKey}`,
      { timeout: 8000 }
    );
    const item = data.items?.[0];
    if (item) {
      const s = item.snippet;
      const st = item.statistics;
      meta = `Título: ${s.title}\nCanal: ${s.channelTitle}\nFecha: ${s.publishedAt?.slice(0, 10)}\nVistas: ${Number(st.viewCount || 0).toLocaleString()}\nDescripción: ${s.description?.slice(0, 500)}`;
    }
  } catch (err) {
    console.warn('[youtube] metadata error:', err.message);
  }

  // Transcript via YouTube timedtext API (no auth needed for auto-captions)
  let transcript = '';
  try {
    const { data: captionList } = await axios.get(
      `https://www.googleapis.com/youtube/v3/captions?part=snippet&videoId=${videoId}&key=${apiKey}`,
      { timeout: 8000 }
    );
    const caption = captionList.items?.find(c =>
      c.snippet.language === 'es' || c.snippet.language === 'en'
    ) || captionList.items?.[0];

    if (caption) {
      // Download caption track
      const { data: trackData } = await axios.get(
        `https://www.youtube.com/api/timedtext?v=${videoId}&lang=${caption.snippet.language}&fmt=json3`,
        { timeout: 8000 }
      );
      if (trackData?.events) {
        const text = trackData.events
          .filter(e => e.segs)
          .map(e => e.segs.map(s => s.utf8).join(''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (text) transcript = `\n\nTranscripción:\n${text.slice(0, 2500)}`;
      }
    }
  } catch (_) {}

  if (!transcript) {
    transcript = '\n\n(No hay transcripción disponible para este video)';
  }

  return (meta + transcript) || 'No pude obtener información del video.';
}

/**
 * Detect if a string contains a YouTube URL.
 */
function isYouTubeUrl(text) {
  return /(?:youtube\.com|youtu\.be)/.test(text);
}

module.exports = { searchWeb, getYouTubeContent, isYouTubeUrl, extractYouTubeId };
