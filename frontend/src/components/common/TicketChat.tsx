import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { fetchTicketMessages, sendTicketMessage, USE_MOCK_API } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

type Msg = { id: string; senderId: string; senderRole: string; senderName: string; text: string; timestamp: string };

export const TicketChat: React.FC<{ ticketId: string }> = ({ ticketId }) => {
  const { user } = useAuth();
  const [rows, setRows] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (USE_MOCK_API) return;
    try { setRows(await fetchTicketMessages(ticketId)); setErr(''); } catch (e) { setErr(e instanceof Error ? e.message : 'Messages are unavailable.'); }
  }, [ticketId]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [load]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setErr('');
    try { const row = await sendTicketMessage(ticketId, text.trim()); setRows((old) => [...old, row]); setText(''); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Message could not be sent.'); }
    finally { setBusy(false); }
  };
  return <section className="rounded-xl border border-[#DDE3EA] bg-white p-4" aria-label="Ticket updates and chat"><div className="flex items-center justify-between"><h3 className="text-sm font-bold text-[#0F1B2A]">Ticket Updates &amp; Chat</h3>{!USE_MOCK_API && <button type="button" onClick={() => void load()} aria-label="Refresh messages" className="text-xs font-semibold text-[#1F4FE0]">Refresh</button>}</div>{USE_MOCK_API ? <p className="mt-3 text-xs text-[#5B6B7C]">Ticket chat is available when connected to the live backend.</p> : <><div className="mt-3 max-h-56 space-y-2 overflow-y-auto" aria-live="polite">{rows.map((row) => <div key={row.id} className={`max-w-[90%] rounded-lg px-3 py-2 text-xs ${row.senderId === user?.id ? 'ml-auto bg-[#EAF0FF] text-[#0F1B2A]' : 'bg-[#F5F7FA] text-[#44546A]'}`}><p className="font-semibold">{row.senderName}</p><p className="mt-1 whitespace-pre-wrap">{row.text}</p><time className="mt-1 block text-[10px] opacity-70">{new Date(row.timestamp).toLocaleString()}</time></div>)}{rows.length === 0 && <p className="text-xs text-[#7A8999]">No messages yet.</p>}</div>{err && <p role="alert" className="mt-2 text-xs text-red-700">{err}</p>}<form onSubmit={send} className="mt-3 flex gap-2"><label className="sr-only" htmlFor={`ticket-chat-${ticketId}`}>Message</label><input id={`ticket-chat-${ticketId}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} className="h-10 min-w-0 flex-1 rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm text-[#0F1B2A]" placeholder="Write a ticket update" /><button disabled={busy || !text.trim()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F4FE0] px-3 text-xs font-semibold text-white disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send</button></form></>}</section>;
};
