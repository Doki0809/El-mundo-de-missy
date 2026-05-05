'use strict';

/**
 * Canva Connect API Service
 * OAuth with PKCE (S256) + file uploads to Canva folders.
 *
 * Folders:
 *   carbot-marketing-post  → posts (images)
 *   videos                 → reels (videos)
 */

const axios  = require('axios');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { supabase } = require('../config/supabase');

const CANVA_BASE   = 'https://api.canva.com/rest/v1';
const CLIENT_ID    = process.env.CANVA_CLIENT_ID;
const CLIENT_SECRET = process.env.CANVA_CLIENT_SECRET;
const REDIRECT_URI = process.env.CANVA_REDIRECT_URI || 'https://bot-missy-production.up.railway.app/oauth/canva/callback';

const FOLDER_POSTS  = 'carbot-marketing-post';
const FOLDER_VIDEOS = 'videos';

// ─── PKCE helpers ────────────────────────────────────────────────────────────

function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

// ─── OAuth URL builder ───────────────────────────────────────────────────────

async function getAuthUrl() {
  const state         = crypto.randomBytes(16).toString('hex');
  const codeVerifier  = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  // Persist in Supabase so it survives process restarts
  await supabase.from('canva_pkce').upsert({ state, code_verifier: codeVerifier });
  // Clean up old entries (> 15 min) to avoid table bloat
  await supabase.from('canva_pkce').delete().lt('created_at', new Date(Date.now() - 15 * 60 * 1000).toISOString());

  const scopes = [
    'asset:read', 'asset:write',
    'folder:read', 'folder:write',
    'design:content:read', 'design:content:write',
    'design:meta:read',
    'profile:read',
  ].join(' ');

  const params = new URLSearchParams({
    response_type:         'code',
    client_id:             CLIENT_ID,
    redirect_uri:          REDIRECT_URI,
    scope:                 scopes,
    state,
    code_challenge:        codeChallenge,
    code_challenge_method: 's256',
  });

  return `https://www.canva.com/api/oauth/authorize?${params.toString()}`;
}

// ─── Token exchange ──────────────────────────────────────────────────────────

async function exchangeCodeForToken(code, state) {
  const { data: pkceRow } = await supabase
    .from('canva_pkce')
    .select('code_verifier')
    .eq('state', state)
    .single();

  if (!pkceRow?.code_verifier) throw new Error('PKCE state mismatch or expired — restart OAuth flow');
  const codeVerifier = pkceRow.code_verifier;
  await supabase.from('canva_pkce').delete().eq('state', state);

  const params = new URLSearchParams({
    grant_type:    'authorization_code',
    code,
    redirect_uri:  REDIRECT_URI,
    client_id:     CLIENT_ID,
    client_secret: CLIENT_SECRET,
    code_verifier: codeVerifier,
  });

  const res = await axios.post('https://api.canva.com/rest/v1/oauth/token', params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });

  await saveToken(res.data);
  return res.data;
}

// ─── Token storage ───────────────────────────────────────────────────────────

async function getStoredToken() {
  const { data } = await supabase
    .from('canva_tokens')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(1)
    .single();
  return data || null;
}

async function saveToken(tokenData) {
  const { data: existing } = await supabase
    .from('canva_tokens')
    .select('id')
    .limit(1)
    .single();

  const record = {
    access_token:  tokenData.access_token,
    refresh_token: tokenData.refresh_token,
    expires_at:    Date.now() + (tokenData.expires_in * 1000),
    token_type:    tokenData.token_type || 'Bearer',
    updated_at:    new Date().toISOString(),
  };

  if (existing?.id) {
    await supabase.from('canva_tokens').update(record).eq('id', existing.id);
  } else {
    await supabase.from('canva_tokens').insert(record);
  }
}

async function refreshAccessToken(refreshToken) {
  const params = new URLSearchParams({
    grant_type:    'refresh_token',
    refresh_token: refreshToken,
    client_id:     CLIENT_ID,
    client_secret: CLIENT_SECRET,
  });

  const res = await axios.post('https://api.canva.com/rest/v1/oauth/token', params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });

  await saveToken(res.data);
  return res.data.access_token;
}

async function getFreshToken() {
  const stored = await getStoredToken();
  if (!stored) throw new Error('Canva no conectado — ve a /oauth/canva para autorizar');

  if (Date.now() >= (stored.expires_at - 60000)) {
    return refreshAccessToken(stored.refresh_token);
  }

  return stored.access_token;
}

// ─── Folder lookup ───────────────────────────────────────────────────────────

async function findFolderByName(token, name) {
  const res = await axios.get(`${CANVA_BASE}/folders`, {
    headers: { Authorization: `Bearer ${token}` },
    params:  { query: name },
  });
  const folders = res.data?.items || [];
  return folders.find(f => f.name?.toLowerCase() === name.toLowerCase()) || null;
}

async function getOrCreateFolder(token, name) {
  const folder = await findFolderByName(token, name);
  if (folder) return folder.id;

  const res = await axios.post(`${CANVA_BASE}/folders`, { name }, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return res.data?.folder?.id || res.data?.id;
}

// ─── Asset upload ────────────────────────────────────────────────────────────

/**
 * Upload a file to a Canva folder.
 * @param {string} filePath   - Local file path
 * @param {string} folderName - Canva folder name
 * @param {string} assetName  - Display name in Canva
 */
async function uploadToCanvaFolder(filePath, folderName, assetName) {
  const token    = await getFreshToken();
  const folderId = await getOrCreateFolder(token, folderName);

  const ext      = path.extname(filePath).toLowerCase();
  const mimeType = ext === '.mp4'  ? 'video/mp4'
    : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
    : 'image/png';

  const fileBuffer = fs.readFileSync(filePath);
  const name       = assetName || path.basename(filePath);

  // Canva asset upload: multipart with metadata header
  const res = await axios.post(
    `${CANVA_BASE}/asset-uploads`,
    fileBuffer,
    {
      headers: {
        Authorization:    `Bearer ${token}`,
        'Content-Type':   mimeType,
        'Asset-Upload-Metadata': JSON.stringify({ name_base64: Buffer.from(name).toString('base64'), parent_folder_id: folderId }),
      },
      maxBodyLength:    Infinity,
      maxContentLength: Infinity,
    }
  );

  const assetId = res.data?.job?.id || res.data?.asset?.id || res.data?.id;
  console.log(`[canva] Uploaded "${name}" to "${folderName}" (id: ${assetId})`);
  return assetId;
}

async function uploadPostImage(filePath, name) {
  return uploadToCanvaFolder(filePath, FOLDER_POSTS, name);
}

async function uploadVideo(filePath, name) {
  return uploadToCanvaFolder(filePath, FOLDER_VIDEOS, name);
}

async function isConnected() {
  const stored = await getStoredToken();
  return !!stored?.access_token;
}

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  uploadPostImage,
  uploadVideo,
  uploadToCanvaFolder,
  isConnected,
  getFreshToken,
};
