import { useEffect, useRef, useState } from 'react';
import { UserPlus, RefreshCw, Check, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { friendsApi, type FriendPlayer } from '@/lib/friendsApi';

export function FriendInvitePicker({ roomCode }: { roomCode: string }) {
  const loggedIn = !!localStorage.getItem('token');
  const [open, setOpen] = useState(false);
  const [friends, setFriends] = useState<FriendPlayer[]>([]);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const sending = useRef(false);

  const refresh = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const result = await friendsApi.list(controller.signal);
      if (!controller.signal.aborted) setFriends(result.friends);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load friends.');
    } finally {
      if (request.current === controller) { request.current = null;setLoading(false); }
    }
  };
  useEffect(() => {
    setSent([]);
    setOpen(false);
    setFriends([]);
    setError('');
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [roomCode]);

  const send = async (friend: FriendPlayer) => {
    if (sending.current || sent.includes(friend.id)) return;
    sending.current = true;setBusy(friend.id);setError('');
    try { await friendsApi.invite(friend.id, roomCode);setSent(previous=>[...previous,friend.id]); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not send invitation.'); }
    finally { sending.current = false;setBusy(null); }
  };
  if (!loggedIn || !roomCode) return null;
  return <section className="w-full min-w-0 rounded-xl border border-border bg-card p-3">
    <button type="button" aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>{setOpen(!open);if(!open)void refresh();}}>
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold"><UserPlus size={18} className="shrink-0 text-primary"/> Invite friends</span><ChevronDown size={18} className={`shrink-0 text-muted-foreground transition-transform ${open?'rotate-180':''}`} aria-hidden="true"/>
    </button>
    {open&&<div className="border-t border-border pt-3">
      <div className="mb-3 flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">They'll see the invitation in BriWorld.</p><button type="button" disabled={loading||busy!==null} className="grid size-11 shrink-0 place-items-center rounded-lg border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50" onClick={()=>void refresh()} aria-label="Refresh friend list"><RefreshCw size={16} className={loading?'animate-spin':''}/></button></div>
      {error&&<p className="mb-2 text-sm text-destructive" role="alert">{error}</p>}
      {loading&&friends.length===0?<p className="p-2 text-sm text-muted-foreground" role="status">Loading friends…</p>:friends.length===0?<p className="p-2 text-sm text-muted-foreground">No accepted friends yet. <Link to="/friends" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">Manage friends</Link></p>:
        <ul className="max-h-64 space-y-2 overflow-y-auto overscroll-contain">{friends.map(friend=><li key={friend.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 p-2"><span className="min-w-0 break-words text-sm font-medium">{friend.username}</span><button type="button" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" disabled={busy!==null||sent.includes(friend.id)} onClick={()=>void send(friend)}>{sent.includes(friend.id)?<><Check size={15}/> Sent</>:busy===friend.id?'Sending…':'Invite'}</button></li>)}</ul>}
      <p className="mt-2 text-xs text-muted-foreground">Invitations expire after ten minutes.</p>
    </div>}
  </section>;
}
