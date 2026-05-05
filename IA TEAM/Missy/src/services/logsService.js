'use strict';

const { supabase } = require('../config/supabase');

class LogsService {
  async logMessage(dealerId, fromNumber, userMessage, botResponse, escalated = false, responseTimeMs = null, usage = null) {
    const { error } = await supabase.from('messages_log').insert([{
      dealer_id: dealerId,
      from_number: fromNumber,
      user_message: userMessage,
      bot_response: botResponse,
      escalated,
      response_time_ms: responseTimeMs,
      input_tokens: usage?.input_tokens ?? null,
      output_tokens: usage?.output_tokens ?? null,
      cache_creation_tokens: usage?.cache_creation_tokens ?? null,
      cache_read_tokens: usage?.cache_read_tokens ?? null,
    }]);

    if (error) console.error('[logsService] logMessage error:', error.message);
  }

  async getLogsForDealer(dealerId, limit = 50, offset = 0) {
    const { data, error } = await supabase
      .from('messages_log')
      .select('*')
      .eq('dealer_id', dealerId)
      .order('timestamp', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;
    return data || [];
  }

  async getRecentChatHistory(dealerId, fromNumber, limit = 6) {
    const { data, error } = await supabase
      .from('messages_log')
      .select('user_message, bot_response, timestamp')
      .eq('dealer_id', dealerId)
      .eq('from_number', fromNumber)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[logsService] getRecentChatHistory error:', error.message);
      return [];
    }
    return data || [];
  }

  /**
   * Returns the last N conversation turns for a contact (dealer + fromNumber),
   * plus a plain-text summary of older messages if there are more than `recentLimit`.
   * @returns {{ recent: Array, olderSummary: string }}
   */
  async getExtendedHistory(dealerId, fromNumber, recentLimit = 10, olderLimit = 40) {
    const total = recentLimit + olderLimit;
    const { data, error } = await supabase
      .from('messages_log')
      .select('user_message, bot_response, timestamp')
      .eq('dealer_id', dealerId)
      .eq('from_number', fromNumber)
      .order('timestamp', { ascending: false })
      .limit(total);

    if (error) {
      console.error('[logsService] getExtendedHistory error:', error.message);
      return { recent: [], olderSummary: '' };
    }

    const all = (data || []).reverse(); // chronological
    const recent = all.slice(-recentLimit);
    const older = all.slice(0, all.length - recentLimit);

    let olderSummary = '';
    if (older.length > 0) {
      const lines = older.map(m => {
        const parts = [];
        if (m.user_message) parts.push(`Cliente: ${m.user_message.slice(0, 120)}`);
        if (m.bot_response) parts.push(`Bot: ${m.bot_response.slice(0, 120)}`);
        return parts.join(' / ');
      });
      olderSummary = `[Historial anterior (${older.length} mensajes)]:\n` + lines.join('\n');
    }

    return { recent, olderSummary };
  }

  /**
   * Builds a daily activity report for yesterday.
   * @returns {Promise<object>} report data
   */
  async getDailyReport() {
    const now = new Date();
    // Yesterday in UTC (the bot runs UTC, adjust display only)
    const yesterday = new Date(now);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const dayStart = new Date(yesterday);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(yesterday);
    dayEnd.setUTCHours(23, 59, 59, 999);

    const { data: logs, error } = await supabase
      .from('messages_log')
      .select('dealer_id, from_number, user_message, bot_response, escalated, response_time_ms, timestamp, input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens')
      .gte('timestamp', dayStart.toISOString())
      .lte('timestamp', dayEnd.toISOString());

    if (error) throw error;

    const entries = logs || [];
    const totalMessages = entries.length;
    const escalations = entries.filter(e => e.escalated).length;

    // Unique contacts
    const uniqueContacts = new Set(entries.map(e => e.from_number)).size;

    // Messages by dealer
    const byDealer = {};
    for (const e of entries) {
      if (!byDealer[e.dealer_id]) byDealer[e.dealer_id] = { count: 0, contacts: new Set() };
      byDealer[e.dealer_id].count++;
      byDealer[e.dealer_id].contacts.add(e.from_number);
    }

    // Token usage
    const totalInputTokens = entries.reduce((s, e) => s + (e.input_tokens || 0) + (e.cache_read_tokens || 0), 0);
    const totalOutputTokens = entries.reduce((s, e) => s + (e.output_tokens || 0), 0);
    const totalCacheCreate = entries.reduce((s, e) => s + (e.cache_creation_tokens || 0), 0);

    // Avg response time
    const withTime = entries.filter(e => e.response_time_ms);
    const avgResponseMs = withTime.length > 0
      ? Math.round(withTime.reduce((s, e) => s + e.response_time_ms, 0) / withTime.length)
      : 0;

    // Peak hour (UTC)
    const hourBuckets = {};
    for (const e of entries) {
      const h = new Date(e.timestamp).getUTCHours();
      hourBuckets[h] = (hourBuckets[h] || 0) + 1;
    }
    const peakHour = Object.entries(hourBuckets).sort((a, b) => b[1] - a[1])[0];

    return {
      date: dayStart.toISOString().slice(0, 10),
      totalMessages,
      uniqueContacts,
      escalations,
      dealerCount: Object.keys(byDealer).length,
      byDealer,
      totalInputTokens,
      totalOutputTokens,
      totalCacheCreate,
      avgResponseMs,
      peakHour: peakHour ? { hour: Number(peakHour[0]), count: peakHour[1] } : null,
    };
  }

  async getStatisticsForDealer(dealerId, days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const { data, error } = await supabase
      .from('messages_log')
      .select('escalated, timestamp')
      .eq('dealer_id', dealerId)
      .gte('timestamp', since.toISOString());

    if (error) throw error;

    const logs = data || [];
    const totalMessages = logs.length;
    const totalEscalations = logs.filter((l) => l.escalated).length;

    const byDay = {};
    for (const log of logs) {
      const day = log.timestamp.slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    }

    const messagesPerDay = Object.entries(byDay).map(([date, count]) => ({ date, count }));

    return { totalMessages, totalEscalations, messagesPerDay };
  }
}

module.exports = new LogsService();
