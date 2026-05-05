'use strict';

const axios = require('axios');

const CLICKUP_BASE = 'https://api.clickup.com/api/v2';
const DEALERS_SPACE_ID = '90172885463';
const TEAM_ID = '9017499818';

const PRIORITY_MAP = { urgente: 1, urgent: 1, alto: 2, high: 2, normal: 3, bajo: 4, low: 4 };
const OPEN_STATUSES = ['to do', 'in progress', 'on hold', 'at risk', 'update required'];

function headers() {
  const token = process.env.CLICKUP_API_TOKEN;
  if (!token) throw new Error('CLICKUP_API_TOKEN no está configurado en las variables de entorno');
  return { Authorization: token, 'Content-Type': 'application/json' };
}

function resolvePriority(val) {
  if (typeof val === 'number') return val;
  return PRIORITY_MAP[String(val || 'normal').toLowerCase()] || 3;
}

function formatDate(ms) {
  if (!ms) return null;
  return new Date(Number(ms)).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

function isOverdue(ms) {
  if (!ms) return false;
  return Number(ms) < Date.now();
}

/**
 * Finds or creates a "Soporte" list for a dealer inside the Dealers space.
 */
async function getOrCreateSupportList(dealerName) {
  const listName = `${dealerName} Soporte`;

  const { data: spaceData } = await axios.get(
    `${CLICKUP_BASE}/space/${DEALERS_SPACE_ID}/list?archived=false`,
    { headers: headers() }
  );

  const existing = (spaceData.lists || []).find(
    (l) => l.name.toLowerCase() === listName.toLowerCase()
  );
  if (existing) return existing;

  const { data: created } = await axios.post(
    `${CLICKUP_BASE}/space/${DEALERS_SPACE_ID}/list`,
    { name: listName, use_parent_statuses: true },
    { headers: headers() }
  );

  return created;
}

/**
 * Creates a support ticket in the dealer's Soporte list.
 */
async function createSupportTicket(dealerName, params) {
  const list = await getOrCreateSupportList(dealerName);

  const body = {
    name: params.title,
    description: params.description || '',
    priority: resolvePriority(params.priority || 'normal'),
    tags: ['soporte', 'lisa'],
  };

  if (params.assignees?.length > 0) body.assignees = params.assignees;

  const { data } = await axios.post(
    `${CLICKUP_BASE}/list/${list.id}/task`,
    body,
    { headers: headers() }
  );

  return { taskId: data.id, taskUrl: data.url, listName: list.name };
}

/**
 * Creates a general task in the dealer's Soporte list.
 */
async function createDealerTask(dealerName, params) {
  const list = await getOrCreateSupportList(dealerName);

  const body = {
    name: params.title,
    description: params.description || '',
    priority: resolvePriority(params.priority || 'normal'),
  };

  if (params.due_date) {
    body.due_date = new Date(params.due_date).getTime();
    body.due_date_time = true;
  }

  if (params.assignees?.length > 0) body.assignees = params.assignees;

  const { data } = await axios.post(
    `${CLICKUP_BASE}/list/${list.id}/task`,
    body,
    { headers: headers() }
  );

  return { taskId: data.id, taskUrl: data.url, listName: list.name };
}

/**
 * Gets open tickets/tasks from the dealer's Soporte list.
 * Uses correct ClickUp query format: repeating statuses[] params.
 */
async function getDealerTickets(dealerName, onlyOpen = true) {
  const list = await getOrCreateSupportList(dealerName);

  // include_closed=false excludes done/cancelled without needing to enumerate statuses
  const qs = `archived=false&page=0&include_closed=${onlyOpen ? 'false' : 'true'}`;

  const { data } = await axios.get(
    `${CLICKUP_BASE}/list/${list.id}/task?${qs}`,
    { headers: headers() }
  );

  return (data.tasks || []).map((t) => ({
    id: t.id,
    name: t.name,
    status: t.status?.status || 'unknown',
    priority: t.priority?.priority || 'none',
    url: t.url,
    due_date: t.due_date ? formatDate(t.due_date) : null,
    overdue: isOverdue(t.due_date),
    assignees: t.assignees?.map((a) => a.username) || [],
    created: t.date_created ? formatDate(t.date_created) : '—',
  }));
}

/**
 * Get ALL tasks across the workspace, grouped by dealer/list.
 * Returns a structured summary ready for formatting.
 */
async function getAllTasks(onlyOpen = true) {
  const qs = `order_by=due_date&reverse=false&subtasks=false&page=0&include_closed=${onlyOpen ? 'false' : 'true'}`;

  const { data } = await axios.get(
    `${CLICKUP_BASE}/team/${TEAM_ID}/task?${qs}`,
    { headers: headers() }
  );

  const tasks = (data.tasks || []).map((t) => ({
    id: t.id,
    name: t.name,
    status: t.status?.status || 'unknown',
    priority: t.priority?.priority || 'none',
    list: t.list?.name || 'Sin lista',
    due_date: t.due_date ? formatDate(t.due_date) : null,
    overdue: isOverdue(t.due_date),
    url: t.url,
    assignees: t.assignees?.map((a) => a.username) || [],
  }));

  // Group by list (dealer)
  const byDealer = {};
  for (const t of tasks) {
    if (!byDealer[t.list]) byDealer[t.list] = [];
    byDealer[t.list].push(t);
  }

  return { tasks, byDealer, total: tasks.length };
}

/**
 * Delete a task by ID.
 */
async function deleteTask(taskId) {
  await axios.delete(`${CLICKUP_BASE}/task/${taskId}`, { headers: headers() });
  return { taskId };
}

/**
 * Delete a list by ID.
 */
async function deleteList(listId) {
  await axios.delete(`${CLICKUP_BASE}/list/${listId}`, { headers: headers() });
  return { listId };
}

/**
 * Get all lists in the Dealers space.
 */
async function getLists() {
  const { data } = await axios.get(
    `${CLICKUP_BASE}/space/${DEALERS_SPACE_ID}/list?archived=false`,
    { headers: headers() }
  );
  return (data.lists || []).map((l) => ({ id: l.id, name: l.name, task_count: l.task_count }));
}

/**
 * Get workspace members for task assignment.
 */
async function getMembers() {
  const { data } = await axios.get(`${CLICKUP_BASE}/team`, { headers: headers() });
  const members = data.teams?.[0]?.members || [];
  return members.map((m) => ({
    id: m.user.id,
    username: m.user.username,
    email: m.user.email,
    profilePicture: m.user.profilePicture,
  }));
}

/**
 * Find a member by name or email (partial match).
 */
async function findMember(name) {
  const members = await getMembers();
  const q = name.toLowerCase();
  return members.find(
    (m) => m.username?.toLowerCase().includes(q) || m.email?.toLowerCase().includes(q)
  ) || null;
}

/**
 * Assign a task to a user by task ID and user ID.
 */
async function assignTask(taskId, userId) {
  await axios.post(
    `${CLICKUP_BASE}/task/${taskId}/member`,
    { id: userId },
    { headers: headers() }
  );
  return { taskId, userId };
}

/**
 * Updates a ticket: status, priority, comment, due_date, assignee.
 */
async function updateTicket(taskId, params) {
  const updates = {};

  if (params.status) updates.status = params.status;
  if (params.priority) updates.priority = resolvePriority(params.priority);
  if (params.name) updates.name = params.name;
  if (params.description) updates.description = params.description;
  if (params.due_date) {
    updates.due_date = new Date(params.due_date).getTime();
    updates.due_date_time = true;
  }

  if (Object.keys(updates).length > 0) {
    await axios.put(`${CLICKUP_BASE}/task/${taskId}`, updates, { headers: headers() });
  }

  if (params.comment) {
    await axios.post(
      `${CLICKUP_BASE}/task/${taskId}/comment`,
      { comment_text: params.comment, notify_all: true },
      { headers: headers() }
    );
  }

  if (params.assignee_id) {
    await assignTask(taskId, params.assignee_id);
  }

  return { taskId };
}

async function createTaskInList(listId, params) {
  const body = {
    name:           params.title,
    description:    params.description || '',
    priority:       resolvePriority(params.priority || 'normal'),
    custom_item_id: 0,
  };
  if (params.due_date) {
    body.due_date = new Date(params.due_date).getTime();
    body.due_date_time = true;
  }
  if (params.assignees?.length > 0) body.assignees = params.assignees;

  const { data } = await axios.post(
    `${CLICKUP_BASE}/list/${listId}/task`,
    body,
    { headers: headers() }
  );

  return { taskId: data.id, taskUrl: data.url, listName: data.list?.name || listId };
}

module.exports = {
  createSupportTicket,
  createDealerTask,
  createTaskInList,
  getDealerTickets,
  getAllTasks,
  updateTicket,
  deleteTask,
  deleteList,
  getLists,
  findMember,
  getMembers,
  assignTask,
  getOrCreateSupportList,
};
