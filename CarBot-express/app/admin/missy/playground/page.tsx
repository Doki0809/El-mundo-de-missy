'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, RefreshCw, Trash2, ChevronDown, Zap } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'bot';
  text: string;
  ts: number;
  ms?: number;
}

const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL ?? 'http://localhost:8000';
const BOT_SECRET = process.env.NEXT_PUBLIC_BOT_SECRET ?? '';

const PRESETS = [
  'Hola, quiero información sobre un auto',
  '¿Cuáles son los horarios de atención?',
  'Necesito agendar una cita de servicio',
  '¿Tienen financiamiento disponible?',
  'Quiero hablar con un agente humano',
];

async function sendToBot(message: string, dealerId?: string): Promise<{ response: string; ms: number }> {
  const start = Date.now();
  const res = await fetch(`${BOT_URL}/api/playground/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${BOT_SECRET}`,
    },
    body: JSON.stringify({ message, dealer_id: dealerId || null }),
  });

  const ms = Date.now() - start;

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status}: ${text || res.statusText}`);
  }

  const data = await res.json();
  return { response: data.response ?? data.message ?? JSON.stringify(data), ms };
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function PlaygroundPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dealerId, setDealerId] = useState('');
  const [showPresets, setShowPresets] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      text: trimmed,
      ts: Date.now(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setError('');
    setLoading(true);
    setShowPresets(false);

    try {
      const { response, ms } = await sendToBot(trimmed, dealerId || undefined);
      const botMsg: Message = {
        id: crypto.randomUUID(),
        role: 'bot',
        text: response,
        ts: Date.now(),
        ms,
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [loading, dealerId]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  function clearChat() {
    setMessages([]);
    setError('');
    inputRef.current?.focus();
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-0">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Playground</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Prueba el bot en tiempo real antes de desplegarlo
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:border-red-500/30 hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Config bar */}
      <div className="mb-4 flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2">
          <Zap className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="text-xs font-medium text-[rgb(var(--text-muted))] uppercase tracking-wide">Dealer ID</span>
          <input
            type="text"
            placeholder="opcional — deja vacío para default"
            value={dealerId}
            onChange={e => setDealerId(e.target.value)}
            className="w-64 bg-transparent text-sm outline-none placeholder:text-[rgb(var(--text-muted))]"
          />
        </div>
        <div className="flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
        <span className="text-xs text-emerald-400 font-medium">Bot conectado</span>
      </div>

      {/* Chat container */}
      <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))]">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <div className="rounded-2xl bg-emerald-500/10 p-5">
                <Bot className="h-10 w-10 text-emerald-400" />
              </div>
              <div>
                <p className="font-semibold text-[rgb(var(--text-primary))]">Missy está lista</p>
                <p className="mt-1 text-sm text-[rgb(var(--text-muted))]">
                  Escribe un mensaje o usa un preset para comenzar
                </p>
              </div>
              {/* Presets */}
              <div className="mt-2 flex flex-wrap justify-center gap-2 max-w-lg">
                {PRESETS.map(p => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="rounded-full border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-1.5 text-xs text-[rgb(var(--text-secondary))] transition-colors hover:border-emerald-500/40 hover:text-emerald-400"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {messages.map(msg => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar */}
                <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  msg.role === 'user'
                    ? 'bg-brand-red/20'
                    : 'bg-emerald-500/20'
                }`}>
                  {msg.role === 'user'
                    ? <User className="h-4 w-4 text-brand-red" />
                    : <Bot className="h-4 w-4 text-emerald-400" />
                  }
                </div>

                {/* Bubble */}
                <div className={`group max-w-[72%] ${msg.role === 'user' ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
                  <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-brand-red/15 text-[rgb(var(--text-primary))] rounded-tr-sm'
                      : 'bg-white/[0.05] text-[rgb(var(--text-primary))] rounded-tl-sm'
                  }`}>
                    <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  </div>
                  <div className={`flex items-center gap-2 text-[10px] text-[rgb(var(--text-muted))] px-1 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <span>{formatTime(msg.ts)}</span>
                    {msg.ms !== undefined && (
                      <span className="text-emerald-500/70">{msg.ms}ms</span>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Typing indicator */}
          {loading && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex gap-3"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20">
                <Bot className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="rounded-2xl rounded-tl-sm bg-white/[0.05] px-4 py-3">
                <div className="flex gap-1.5 items-center h-4">
                  {[0, 1, 2].map(i => (
                    <motion.div
                      key={i}
                      className="h-1.5 w-1.5 rounded-full bg-emerald-400/60"
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Error */}
        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            ⚠ {error}
          </div>
        )}

        {/* Input bar */}
        <div className="border-t border-[rgb(var(--card-border))] p-4">
          {/* Preset chips (when chat has messages) */}
          {messages.length > 0 && (
            <div className="mb-3">
              <button
                onClick={() => setShowPresets(v => !v)}
                className="flex items-center gap-1.5 text-xs text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))] transition-colors"
              >
                <ChevronDown className={`h-3 w-3 transition-transform ${showPresets ? 'rotate-180' : ''}`} />
                Mensajes de prueba
              </button>
              <AnimatePresence>
                {showPresets && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 flex flex-wrap gap-2">
                      {PRESETS.map(p => (
                        <button
                          key={p}
                          onClick={() => send(p)}
                          disabled={loading}
                          className="rounded-full border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-1 text-xs text-[rgb(var(--text-secondary))] transition-colors hover:border-emerald-500/40 hover:text-emerald-400 disabled:opacity-40"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div className="flex items-end gap-3">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={e => {
                setInput(e.target.value);
                // auto-resize
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
              onKeyDown={handleKeyDown}
              placeholder="Escribe un mensaje… (Enter para enviar, Shift+Enter para salto de línea)"
              disabled={loading}
              className="flex-1 resize-none overflow-hidden rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors placeholder:text-[rgb(var(--text-muted))] focus:border-emerald-500/50 disabled:opacity-50"
              style={{ minHeight: '44px' }}
            />
            <button
              onClick={() => send(input)}
              disabled={loading || !input.trim()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white transition-all hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading
                ? <RefreshCw className="h-4 w-4 animate-spin" />
                : <Send className="h-4 w-4" />
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
