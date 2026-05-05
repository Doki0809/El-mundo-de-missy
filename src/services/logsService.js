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
