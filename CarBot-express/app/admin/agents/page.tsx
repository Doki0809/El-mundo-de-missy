'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, Plus, Trash2, Bot, Edit2 } from 'lucide-react';

const agents = [
  { name: 'ARIA', role: 'Sales Agent', region: 'Latin America', language: 'Spanish', emoji: '🤖' },
  { name: 'NEXUS', role: 'Support Agent', region: 'North America', language: 'English', emoji: '🧠' },
  { name: 'VELOX', role: 'Appointment Agent', region: 'Europe', language: 'French', emoji: '⚡' },
  { name: 'ATLAS', role: 'Analytics Agent', region: 'Global', language: 'Multilingual', emoji: '📊' },
];

export default function AdminAgents() {
  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Agentes IA</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Gestiona los agentes inteligentes de CarBot
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2 text-sm">
          <Plus className="h-4 w-4" /> Nuevo Agente
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {agents.map((agent, index) => (
          <motion.div
            key={agent.name}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="glass-card-hover group p-6"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-red to-brand-red-light text-2xl shadow-lg">
                  {agent.emoji}
                </div>
                <div>
                  <h3 className="text-lg font-bold">{agent.name}</h3>
                  <p className="text-sm text-brand-red">{agent.role}</p>
                </div>
              </div>
              <div className="flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                <button className="rounded-lg p-2 text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--surface))] hover:text-brand-red">
                  <Edit2 className="h-4 w-4" />
                </button>
                <button className="rounded-lg p-2 text-[rgb(var(--text-tertiary))] hover:bg-red-500/10 hover:text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-[rgb(var(--surface))] px-3 py-1 text-xs font-medium text-[rgb(var(--text-secondary))]">
                🌍 {agent.region}
              </span>
              <span className="rounded-full bg-[rgb(var(--surface))] px-3 py-1 text-xs font-medium text-[rgb(var(--text-secondary))]">
                💬 {agent.language}
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
