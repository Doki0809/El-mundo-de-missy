'use strict';

const { supabase } = require('../config/supabase');

class SkillsService {
  async listAll({ includeDisabled = false } = {}) {
    let query = supabase.from('skills').select('*').order('sort_order').order('created_at');
    if (!includeDisabled) query = query.eq('enabled', true);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  async getById(id) {
    const { data, error } = await supabase.from('skills').select('*').eq('id', id).single();
    if (error && error.code !== 'PGRST116') throw error;
    return data || null;
  }

  async create(fields) {
    const { data, error } = await supabase
      .from('skills')
      .insert([{
        name: fields.name,
        description: fields.description || null,
        trigger: fields.trigger || 'keyword',
        trigger_value: fields.triggerValue || fields.trigger_value || null,
        system_prompt: fields.systemPrompt || fields.system_prompt,
        params: fields.params || [],
        enabled: fields.enabled !== false,
        sort_order: fields.sort_order || 0,
      }])
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async update(id, fields) {
    const patch = { updated_at: new Date().toISOString() };
    if (fields.name !== undefined) patch.name = fields.name;
    if (fields.description !== undefined) patch.description = fields.description;
    if (fields.trigger !== undefined) patch.trigger = fields.trigger;
    if (fields.triggerValue !== undefined) patch.trigger_value = fields.triggerValue;
    if (fields.trigger_value !== undefined) patch.trigger_value = fields.trigger_value;
    if (fields.systemPrompt !== undefined) patch.system_prompt = fields.systemPrompt;
    if (fields.system_prompt !== undefined) patch.system_prompt = fields.system_prompt;
    if (fields.params !== undefined) patch.params = fields.params;
    if (fields.enabled !== undefined) patch.enabled = fields.enabled;
    if (fields.sort_order !== undefined) patch.sort_order = fields.sort_order;

    const { data, error } = await supabase
      .from('skills')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async delete(id) {
    const { error } = await supabase.from('skills').delete().eq('id', id);
    if (error) throw error;
  }
}

module.exports = new SkillsService();
