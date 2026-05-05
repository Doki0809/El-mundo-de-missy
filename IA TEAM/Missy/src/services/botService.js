'use strict';

const { supabase } = require('../config/supabase');

/**
 * Service to manage Bot identities and personalities.
 */
const botService = {
  /**
   * List all bots.
   * @returns {Promise<Array>}
   */
  async listAll() {
    const { data, error } = await supabase
      .from('bots')
      .select('*')
      .order('display_name', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  /**
   * Get a bot by ID.
   * @param {string} id 
   * @returns {Promise<Object|null>}
   */
  async getById(id) {
    const { data, error } = await supabase
      .from('bots')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /**
   * Get a bot by name (slug).
   * @param {string} name 
   * @returns {Promise<Object|null>}
   */
  async getByName(name) {
    const { data, error } = await supabase
      .from('bots')
      .select('*')
      .eq('name', name)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /**
   * Create a new bot.
   * @param {Object} botData 
   * @returns {Promise<Object>}
   */
  async create(botData) {
    const { data, error } = await supabase
      .from('bots')
      .insert([botData])
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Update a bot.
   * @param {string} id 
   * @param {Object} updates 
   * @returns {Promise<Object>}
   */
  async update(id, updates) {
    const { data, error } = await supabase
      .from('bots')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Delete a bot.
   * @param {string} id 
   * @returns {Promise<void>}
   */
  async delete(id) {
    const { error } = await supabase
      .from('bots')
      .delete()
      .eq('id', id);

    if (error) throw error;
  }
};

module.exports = botService;
