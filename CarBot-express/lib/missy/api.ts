const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL ?? 'http://localhost:8000';
const BOT_SECRET = process.env.NEXT_PUBLIC_BOT_SECRET ?? '';

function headers(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${BOT_SECRET}`,
  };
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BOT_URL}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return res.json() as Promise<T>;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Dealer {
  id: string;
  group_id: string;
  group_name: string;
  dealer_name: string;
  ghl_location_id: string;
  status: 'active' | 'paused';
  monthly_spend: number | null;
  message_count: number;
  last_activity: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessageLog {
  id: string;
  dealer_id: string;
  from_number: string;
  user_message: string;
  bot_response: string;
  escalated: boolean;
  response_time_ms: number | null;
  timestamp: string;
}

export interface KnowledgeFolder {
  id: string;
  name: string;
  created_at: string;
}

// ─── Dealers ──────────────────────────────────────────────────────────────────

export async function listDealers(): Promise<Dealer[]> {
  const data = await request<{ success: boolean; dealers: Dealer[] }>('GET', '/api/internal/dealers');
  return data.dealers;
}

export async function toggleDealer(dealerId: string, action: 'pause' | 'resume'): Promise<void> {
  await request('POST', '/api/admin/bot/toggle', { dealerId, action });
}

// ─── Logs ─────────────────────────────────────────────────────────────────────

export async function getLogs(dealerId: string, limit = 50, offset = 0): Promise<MessageLog[]> {
  const data = await request<{ success: boolean; logs: MessageLog[] }>(
    'GET',
    `/api/admin/logs/${dealerId}?limit=${limit}&offset=${offset}`
  );
  return data.logs;
}

// ─── Knowledge Base ───────────────────────────────────────────────────────────

export type KnowledgeSourceType = 'text' | 'pdf' | 'table' | 'scraping' | 'url';

export interface KnowledgeEntry {
  id: string;
  title: string;
  source_type: KnowledgeSourceType;
  source_url: string | null;
  tags: string[];
  is_active: boolean;
  folder_id: string | null;
  created_at: string;
  updated_at: string;
  // Only present when fetching a single entry
  content?: string;
}

export interface KnowledgeEntryInput {
  title: string;
  content: string;
  source_type: KnowledgeSourceType;
  source_url?: string;
  folder_id?: string | null;
  tags?: string[];
}

// Global

export async function listFolders(): Promise<KnowledgeFolder[]> {
  const data = await request<{ success: boolean; folders: KnowledgeFolder[] }>('GET', '/api/knowledge/folders');
  return data.folders;
}

export async function createFolder(name: string): Promise<KnowledgeFolder> {
  const data = await request<{ success: boolean; folder: KnowledgeFolder }>('POST', '/api/knowledge/folders', { name });
  return data.folder;
}

export async function deleteFolder(id: string): Promise<void> {
  await request('DELETE', `/api/knowledge/folders/${id}`);
}

export async function listGlobalKnowledge(): Promise<KnowledgeEntry[]> {
  const data = await request<{ success: boolean; entries: KnowledgeEntry[] }>('GET', '/api/knowledge/global');
  return data.entries;
}

export async function getGlobalKnowledgeEntry(id: string): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('GET', `/api/knowledge/global/${id}`);
  return data.entry;
}

export async function addGlobalKnowledge(entry: KnowledgeEntryInput): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('POST', '/api/knowledge/global', entry);
  return data.entry;
}

export async function updateGlobalKnowledge(id: string, updates: Partial<KnowledgeEntryInput & { is_active: boolean }>): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('PATCH', `/api/knowledge/global/${id}`, updates);
  return data.entry;
}

export async function deleteGlobalKnowledge(id: string): Promise<void> {
  await request('DELETE', `/api/knowledge/global/${id}`);
}

// ─── Skills ───────────────────────────────────────────────────────────────────

export type SkillTrigger = 'keyword' | 'intent' | 'always' | 'fallback';

export interface Skill {
  id: string;
  name: string;
  description: string | null;
  trigger: SkillTrigger;
  trigger_value: string | null;
  system_prompt: string;
  params: SkillParam[];
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SkillParam {
  name: string;
  type: 'string' | 'number' | 'boolean';
  description: string;
  required: boolean;
}

export interface SkillInput {
  name: string;
  description?: string;
  trigger: SkillTrigger;
  triggerValue?: string;
  systemPrompt: string;
  params?: SkillParam[];
  enabled?: boolean;
  sort_order?: number;
}

export async function listSkills(includeDisabled = true): Promise<Skill[]> {
  const data = await request<{ success: boolean; skills: Skill[] }>(
    'GET',
    `/api/skills?includeDisabled=${includeDisabled}`
  );
  return data.skills;
}

export async function createSkill(input: SkillInput): Promise<Skill> {
  const data = await request<{ success: boolean; skill: Skill }>('POST', '/api/skills', input);
  return data.skill;
}

export async function updateSkill(id: string, input: Partial<SkillInput>): Promise<Skill> {
  const data = await request<{ success: boolean; skill: Skill }>('PATCH', `/api/skills/${id}`, input);
  return data.skill;
}

export async function deleteSkill(id: string): Promise<void> {
  await request('DELETE', `/api/skills/${id}`);
}

// Per-dealer
export async function listDealerKnowledge(dealerId: string): Promise<KnowledgeEntry[]> {
  const data = await request<{ success: boolean; entries: KnowledgeEntry[] }>('GET', `/api/knowledge/dealer/${dealerId}`);
  return data.entries;
}

export async function getDealerKnowledgeEntry(dealerId: string, id: string): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('GET', `/api/knowledge/dealer/${dealerId}/entry/${id}`);
  return data.entry;
}

export async function addDealerKnowledge(dealerId: string, entry: KnowledgeEntryInput): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('POST', `/api/knowledge/dealer/${dealerId}`, entry);
  return data.entry;
}

export async function updateDealerKnowledge(dealerId: string, id: string, updates: Partial<KnowledgeEntryInput & { is_active: boolean }>): Promise<KnowledgeEntry> {
  const data = await request<{ success: boolean; entry: KnowledgeEntry }>('PATCH', `/api/knowledge/dealer/${dealerId}/entry/${id}`, updates);
  return data.entry;
}

export async function deleteDealerKnowledge(dealerId: string, id: string): Promise<void> {
  await request('DELETE', `/api/knowledge/dealer/${dealerId}/entry/${id}`);
}
