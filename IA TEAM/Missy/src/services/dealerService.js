'use strict';

const { supabase } = require('../config/supabase');

class DealerService {
  async getDealerByGroupId(groupId) {
    const { data, error } = await supabase
      .from('dealers')
      .select('*')
      .eq('group_id', groupId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  }

  async getDealerById(dealerId) {
    const { data, error } = await supabase
      .from('dealers')
      .select('*')
      .eq('id', dealerId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  }

  async getDealerByName(dealerName) {
    const { data, error } = await supabase
      .from('dealers')
      .select('*')
      .ilike('dealer_name', `%${dealerName}%`)
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  }

  async createDealer(data) {
    const { data: created, error } = await supabase
      .from('dealers')
      .insert([data])
      .select()
      .single();

    if (error) throw error;
    return created;
  }

  async toggleDealerStatus(dealerId, status) {
    const { data, error } = await supabase
      .from('dealers')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', dealerId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updateLastActivity(dealerId) {
    const { error } = await supabase
      .from('dealers')
      .update({ last_activity: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', dealerId);

    if (error) console.error('[dealerService] updateLastActivity error:', error.message);
  }

  async updateMessageCount(dealerId) {
    const { error } = await supabase.rpc('increment_message_count', { dealer_id: dealerId });
    if (error) console.error('[dealerService] updateMessageCount error:', error.message);
  }

  async listAll() {
    const { data, error } = await supabase
      .from('dealers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }
}

module.exports = new DealerService();
