'use strict';

const axios = require('axios');
const { supabase } = require('../config/supabase');

const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';
const CARBOT_LOCATION_ID = 'SW9xmSTpt2ugsHTMO8UE'; // CarBot main account
// SP_BASE: locationId goes directly after /social-media-posting/ (no /location/ segment)
const SP_BASE = `${GHL_BASE}/social-media-posting/${CARBOT_LOCATION_ID}`;

/**
 * Get a fresh access token for CarBot's GHL location.
 */
async function getCarBotToken() {
  const { data: tokenRow, error } = await supabase
    .from('ghl_tokens')
    .select('access_token, expires_at, refresh_token, company_id')
    .eq('location_id', CARBOT_LOCATION_ID)
    .single();

  if (error || !tokenRow) {
    // Try agency token as fallback
    const { data: agencyRow } = await supabase
      .from('ghl_tokens')
      .select('access_token, expires_at, refresh_token, company_id')
      .is('location_id', null)
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();
    if (!agencyRow) throw new Error('No GHL token found for CarBot location');
    return agencyRow.access_token;
  }

  // Refresh if expired
  if (Date.now() >= (tokenRow.expires_at - 60000)) {
    const res = await axios.post('https://services.leadconnectorhq.com/oauth/token', {
      grant_type: 'refresh_token',
      refresh_token: tokenRow.refresh_token,
      client_id: process.env.GHL_SUBACCOUNT_CLIENT_ID,
      client_secret: process.env.GHL_SUBACCOUNT_CLIENT_SECRET,
    }, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });

    const newToken = res.data.access_token;
    await supabase.from('ghl_tokens').update({
      access_token: newToken,
      expires_at: Date.now() + (res.data.expires_in * 1000),
      updated_at: new Date().toISOString(),
    }).eq('location_id', CARBOT_LOCATION_ID);

    return newToken;
  }

  return tokenRow.access_token;
}

/**
 * Publish a post to GHL Social Planner.
 * @param {object} opts
 * @param {string[]} opts.mediaUrls    - Public URLs of images/videos
 * @param {string}   opts.caption      - Post caption/text
 * @param {string[]} opts.platforms    - ['instagram', 'facebook', 'tiktok', 'google']
 * @param {Date}     opts.scheduledAt  - When to publish
 * @returns {Promise<object>} GHL response
 */
async function publishToSocialPlanner({ mediaUrls = [], caption = '', platforms = ['instagram', 'facebook', 'tiktok'], scheduledAt, accountIds }) {
  const token = await getCarBotToken();

  // If no accountIds provided, fetch connected accounts and filter by requested platforms
  let targetAccountIds = accountIds;
  if (!targetAccountIds || targetAccountIds.length === 0) {
    const accounts = await getConnectedAccounts();
    targetAccountIds = accounts
      .filter(acc => {
        if (!platforms || platforms.length === 0) return true;
        const t = (acc.type || acc.platform || '').toLowerCase();
        return platforms.some(p => t.includes(p.toLowerCase()));
      })
      .map(acc => acc.id || acc.accountId)
      .filter(Boolean);

    if (targetAccountIds.length === 0) {
      console.warn('[socialPublisher] No matching connected accounts found for platforms:', platforms);
      // Fall back to all connected accounts
      targetAccountIds = accounts.map(acc => acc.id || acc.accountId).filter(Boolean);
    }
  }

  // Build media array for GHL
  const media = mediaUrls.map(url => ({
    url,
    type: url.match(/\.(mp4|mov|avi|webm)$/i) ? 'video/mp4' : 'image/jpeg',
  }));

  const payload = {
    accountIds: targetAccountIds,
    summary: caption,
    media,
    status: scheduledAt ? 'scheduled' : 'draft',
    scheduleTime: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
  };

  try {
    const res = await axios.post(
      `${SP_BASE}/posts`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Version: GHL_VERSION,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    );
    return { success: true, data: res.data };
  } catch (err) {
    const detail = JSON.stringify(err.response?.data || err.message);
    console.error('[socialPublisher] GHL error:', detail);
    return { success: false, error: detail };
  }
}

/**
 * Get connected social accounts for CarBot location.
 * Returns raw GHL accounts array.
 */
async function getConnectedAccounts() {
  try {
    const token = await getCarBotToken();
    const res = await axios.get(
      `${SP_BASE}/accounts`,
      { headers: { Authorization: `Bearer ${token}`, Version: GHL_VERSION } }
    );
    return res.data?.accounts || [];
  } catch (err) {
    console.error('[socialPublisher] getConnectedAccounts error:', err.response?.data || err.message);
    return [];
  }
}

/**
 * Get normalized social connections status — which platforms are connected,
 * their names, and whether the token is still active.
 * @returns {{ platform, name, active, profileUrl, accountId }[]}
 */
async function getSocialConnectionsStatus() {
  try {
    const accounts = await getConnectedAccounts();

    // Normalize across different GHL account shapes
    return accounts.map(acc => {
      const platform = (acc.type || acc.platform || acc.accountType || '').toLowerCase();
      const name     = acc.name || acc.displayName || acc.accountName || acc.username || platform;
      const active   = acc.status
        ? ['active', 'connected', 'valid'].includes(String(acc.status).toLowerCase())
        : acc.isConnected !== false; // if no status field, assume active
      return {
        platform,
        name,
        active,
        accountId:  acc.id || acc.accountId || null,
        profileUrl: acc.profileUrl || acc.url || null,
      };
    });
  } catch (err) {
    console.error('[socialPublisher] getSocialConnectionsStatus error:', err.message);
    return [];
  }
}

/**
 * Get recent posts from GHL Social Planner with their stats.
 * @param {number} limit - How many posts to fetch (default 20)
 */
async function getRecentPostsWithStats(limit = 20) {
  try {
    const token = await getCarBotToken();

    // Fetch scheduled/published posts
    const res = await axios.get(
      `${SP_BASE}/posts/list`,
      {
        headers: { Authorization: `Bearer ${token}`, Version: GHL_VERSION },
        params:  { limit, type: 'published' },
      }
    );

    const posts = res.data?.posts || res.data?.data || [];
    return posts;
  } catch (err) {
    console.error('[socialPublisher] getRecentPostsWithStats error:', err.response?.data || err.message);
    return [];
  }
}

/**
 * Get social planner statistics summary for CarBot.
 */
async function getSocialStats() {
  try {
    const token = await getCarBotToken();
    const res = await axios.get(
      `${SP_BASE}/statistics`,
      { headers: { Authorization: `Bearer ${token}`, Version: GHL_VERSION } }
    );
    return res.data || {};
  } catch (err) {
    console.error('[socialPublisher] getSocialStats error:', err.response?.data || err.message);
    return {};
  }
}

module.exports = { publishToSocialPlanner, getConnectedAccounts, getSocialConnectionsStatus, getCarBotToken, getRecentPostsWithStats, getSocialStats };
