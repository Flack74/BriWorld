import { useEffect, useRef, useState, useCallback, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, UsersRound, Inbox, Shield, RefreshCw, Search, ArrowUpRight, Mail, ArrowLeft } from 'lucide-react';
import { BriWorldNav } from '@/components/BriWorldNav';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { friendsApi, friendModeName, type FriendList, type FriendPlayer, type FriendAction, type FriendLookup, type FriendInvite } from '@/lib/friendsApi';

const emptyList: FriendList = { friends: [], incoming: [], outgoing: [], blocked: [], invites: [] };
type View = 'friends' | 'requests' | 'invites' | 'blocked';
const control = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
const primary = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

function FriendIdentity({ player }: { player: FriendPlayer }) {
  return <div className="flex min-w-0 flex-1 items-center gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-semibold text-primary" aria-hidden="true">{player.username.slice(0, 2).toUpperCase()}</span>
    <strong className="min-w-0 break-words text-sm font-semibold" title={player.username}>{player.username}</strong>
  </div>;
}
function Empty({ icon, text, detail }: { icon: React.ReactNode; text: string; detail: string }) {
  return <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
    <span className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">{icon}</span>
    <p className="font-semibold">{text}</p><p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{detail}</p>
  </div>;
}

export default function Friends() {
  const navigate = useNavigate();
  const loggedIn = !!localStorage.getItem('token');
  const [list, setList] = useState<FriendList>(emptyList);
  const [view, setView] = useState<View>('friends');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<FriendLookup | null>(null);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{player: FriendPlayer; action: 'remove' | 'block'} | null>(null);
  const fetching = useRef(false);
  const mutating = useRef(false);
  const listRequest = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!loggedIn || fetching.current) return;
    fetching.current = true;
    const controller = new AbortController();
    listRequest.current = controller;
    setRefreshing(true);
    try {
      const result = await friendsApi.list(controller.signal);
      if (!controller.signal.aborted) {
        setList(result);
        setError('');
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load friends. Try again.');
    } finally {
      // Ignore a response from an earlier mount/aborted request.
      if (listRequest.current === controller) {
        fetching.current = false;
        listRequest.current = null;
        if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      }
    }
  }, [loggedIn]);

  useEffect(() => {
    if (!loggedIn) { setLoading(false); return; }
    void refresh();
    // Only refresh while this page is visible and never overlap requests.
    const id = window.setInterval(() => { if (!document.hidden && !mutating.current) void refresh(); }, 30000);
    return () => {
      window.clearInterval(id);
      listRequest.current?.abort();
      listRequest.current = null;
      fetching.current = false;
    };
  }, [loggedIn, refresh]);

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    const username = search.trim();
    if (!username || searching || busy) return;
    setFound(null);
    setSearched(true);
    setSearchError('');
    setSearching(true);
    try { setFound(await friendsApi.lookup(username)); }
    catch (err) { setSearchError(err instanceof Error ? err.message : 'Player unavailable.'); }
    finally { setSearching(false); }
  };

  // Prevent a double click while the first mutation is in flight.
  const apply = async (operation: () => Promise<unknown>, message: string, clearSearch = false) => {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    // Cancel a stale poll before the mutation so it cannot overwrite new data.
    listRequest.current?.abort();
    listRequest.current = null;
    fetching.current = false;
    setRefreshing(false);
    try {
      await operation();
      setNotice(message);
      if (clearSearch) { setFound(null); setSearched(false); }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed. Try again.');
      if (loading) await refresh();
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  };

  const act = (player: FriendPlayer, action: FriendAction) => {
    const messages: Record<FriendAction,string> = {
      accept: 'Friend request accepted.', decline: 'Friend request declined.', cancel: 'Request cancelled.',
      remove: 'Friend removed.', block: 'Player blocked. Their requests and invitations are hidden.', unblock: 'Player unblocked.',
    };
    void apply(() => friendsApi.act(player.id, action), messages[action], found?.user.id === player.id);
  };
  const request = (player: FriendPlayer) => void apply(() => friendsApi.request(player.id), 'Friend request sent.', true);

  const join = (invite: FriendInvite) => {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    void friendsApi.acceptInvite(invite.id).then(result => {
      // Use the server-verified current account username (not the inviter,
      // invite metadata, or a stale guest/session name).
      localStorage.setItem('username', result.username);
      sessionStorage.setItem('currentRoomCode', result.room_code);
      sessionStorage.setItem('gameMode', result.mode);
      sessionStorage.setItem('roomType', 'PRIVATE');
      sessionStorage.setItem('username', result.username);
      navigate('/waiting', { state: { roomCode: result.room_code, roomType: 'PRIVATE', gameMode: result.mode, username: result.username, rounds: 10, timeout: 15 } });
    }).catch(async err => {
      setError(err instanceof Error ? err.message : 'Invitation unavailable.');
      await refresh();
    }).finally(() => { mutating.current = false; setBusy(false); });
  };
  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('username');
    navigate('/');
  };

  const tabs: { id: View; label: string; icon: typeof UsersRound; count: number }[] = [
    { id: 'friends', label: 'Friends', icon: UsersRound, count: list.friends.length },
    { id: 'requests', label: 'Requests', icon: UserPlus, count: list.incoming.length + list.outgoing.length },
    { id: 'invites', label: 'Invites', icon: Inbox, count: list.invites.length },
    { id: 'blocked', label: 'Blocked', icon: Shield, count: list.blocked.length },
  ];

  return <div className="bw-app">
    <BriWorldNav loggedIn={loggedIn} username={localStorage.getItem('username')} onLogout={logout}/>
    <main className="bw-container bw-global-main space-y-5">
      <div className="bw-page-heading">
        <div className="min-w-0"><span className="bw-eyebrow"><UsersRound size={16}/> YOUR CREW</span><h1>Friends.</h1><p>Connect with people you know, then invite them to a private game.</p></div>
        <Link to="/lobby" className="bw-secondary min-h-11"><ArrowLeft size={16}/> Back to games</Link>
      </div>
      {!loggedIn ? (
        <section className="bw-panel px-4 py-12 text-center sm:p-12">
          <UserPlus className="mx-auto text-primary" size={32} aria-hidden="true"/>
          <h2 className="mt-4 text-xl font-semibold">Bring your friends along</h2>
          <p className="mt-2 text-sm text-muted-foreground">Sign in to send friend requests and receive private game invitations.</p>
          <Link to="/login" className={`${primary} mt-4`}>Sign in <ArrowUpRight size={16}/></Link>
        </section>
      ) : <>
        <section className="bw-panel p-4 sm:p-5">
          <div className="min-w-0"><h2 className="text-lg font-semibold">Add a friend</h2><p className="mt-1 text-sm text-muted-foreground">Enter their exact BriWorld username. No public account directory.</p></div>
          <form onSubmit={lookup} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="friend-username" className="sr-only">Exact username</label>
            <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={17} aria-hidden="true"/>
              <input id="friend-username" disabled={searching||busy} className="h-12 w-full rounded-lg border border-border bg-background py-2 pl-10 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Exact username" autoComplete="off" maxLength={32} autoCapitalize="off" value={search} onChange={e=>{setSearch(e.target.value);setFound(null);setSearched(false);setSearchError('');}}/>
            </div>
            <button className={primary} type="submit" disabled={!search.trim()||searching||busy}>{searching?'Searching…':'Find player'}</button>
          </form>
          {searched&&searchError&&<p className="mt-3 text-sm text-muted-foreground" role="status">{searchError}</p>}
          {found&&<div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 p-3">
            <FriendIdentity player={found.user}/>
            {found.relationship==='none'?<button className={primary} disabled={busy} onClick={()=>request(found.user)}><UserPlus size={16}/> Send request</button>:<span className="text-sm font-medium text-muted-foreground">{found.relationship==='friend'?'Already friends':found.relationship==='incoming'?'Incoming request':'Request sent'}</span>}
            {found.relationship!=='friend'&&<button className={control} disabled={busy} onClick={()=>setConfirm({player:found.user,action:'block'})}><Shield size={15}/> Block</button>}
          </div>}
        </section>

        {error&&<div className="bw-flash bw-flash-error" role="alert">{error}</div>}
        {notice&&<div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm" role="status">{notice}</div>}
        <section className="bw-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 sm:p-4">
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 sm:flex sm:flex-wrap" role="group" aria-label="Friends views">
              {tabs.map(tab=><button key={tab.id} type="button" aria-pressed={view===tab.id} onClick={()=>setView(tab.id)} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3 sm:text-sm ${view===tab.id?'bg-primary/10 text-primary':'text-muted-foreground hover:bg-muted'}`}><tab.icon size={16} aria-hidden="true"/>{tab.label}<span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">{tab.count}</span></button>)}
            </div>
            <button className={control} type="button" disabled={refreshing||busy} onClick={()=>void refresh()} aria-label="Refresh friends"><RefreshCw size={17} className={refreshing?'animate-spin':''}/><span className="hidden sm:inline">Refresh</span></button>
          </div>
          <div className="space-y-4 p-3 sm:p-5">
            {loading?<div className="py-10 text-center text-sm text-muted-foreground" role="status">Loading your crew…</div>:<>
              {view==='friends'&&(
                list.friends.length? <ul className="space-y-2">{list.friends.map(player=><li key={player.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"><FriendIdentity player={player}/><button type="button" className={control} disabled={busy} onClick={()=>setConfirm({player,action:'remove'})}>Remove</button><button type="button" className={control} disabled={busy} onClick={()=>setConfirm({player,action:'block'})}><Shield size={14}/> Block</button></li>)}</ul>:
                  <Empty icon={<UsersRound size={24}/>} text="No friends yet" detail="Find someone by their exact BriWorld username to get started."/>
              )}
              {view==='requests'&&<>
                <h3 className="text-sm font-semibold">Incoming requests · {list.incoming.length}</h3>
                {list.incoming.length? <ul className="space-y-2">{list.incoming.map(player=><li key={player.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"><FriendIdentity player={player}/><button className={primary} disabled={busy} onClick={()=>act(player,'accept')}>Accept</button><button className={control} disabled={busy} onClick={()=>act(player,'decline')}>Decline</button><button className={control} disabled={busy} onClick={()=>setConfirm({player,action:'block'})}>Block</button></li>)}</ul>:<p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">No pending incoming requests.</p>}
                <h3 className="text-sm font-semibold">Sent requests · {list.outgoing.length}</h3>
                {list.outgoing.length? <ul className="space-y-2">{list.outgoing.map(player=><li key={player.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"><FriendIdentity player={player}/><button className={control} disabled={busy} onClick={()=>act(player,'cancel')}>Cancel request</button></li>)}</ul>:<p className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">No pending sent requests.</p>}
              </>}
              {view==='invites'&&(list.invites.length?<ul className="space-y-3">{list.invites.map(invite=><li key={invite.id} className="rounded-xl border border-border p-3 sm:p-4"><FriendIdentity player={invite.sender}/><div className="mt-3 rounded-lg bg-muted/40 p-3"><p className="font-semibold">{friendModeName(invite.mode)}</p><p className="mt-1 text-xs text-muted-foreground">Private room · expires {new Date(invite.expires_at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</p></div><div className="mt-3 flex flex-wrap gap-2"><button className={primary} disabled={busy} onClick={()=>join(invite)}>Join room <ArrowUpRight size={15}/></button><button className={control} disabled={busy} onClick={()=>void apply(()=>friendsApi.declineInvite(invite.id),'Invitation declined.')}>Decline</button></div></li>)}</ul>:
                <Empty icon={<Mail size={24}/>} text="No game invitations" detail="Private invitations from accepted friends will appear here. They automatically expire after ten minutes."/>
              )}
              {view==='blocked'&&(list.blocked.length?<ul className="space-y-2">{list.blocked.map(player=><li key={player.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"><FriendIdentity player={player}/><button className={control} disabled={busy} onClick={()=>act(player,'unblock')}>Unblock</button></li>)}</ul>:
                <Empty icon={<Shield size={24}/>} text="No blocked players" detail="Blocked players cannot send you friendship requests or private invitations. Blocks stay private."/>
              )}
            </>}
          </div>
        </section>
        <p className="text-xs leading-relaxed text-muted-foreground">Friends and requests are private. Invites only come from accepted friends hosting an available private waiting room.</p>
      </>}
    </main>
    <AlertDialog open={!!confirm} onOpenChange={open=>{if(!open)setConfirm(null);}}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-xl sm:max-w-md">
        <AlertDialogHeader><AlertDialogTitle>{confirm?.action==='block'?'Block player?':'Remove friend?'}</AlertDialogTitle><AlertDialogDescription>{confirm?.action==='block'? `${confirm.player.username} will no longer be able to send you requests or invitations. They won't be notified.` : `Remove ${confirm?.player.username ?? ''} from your friends list? Existing private invitations will also be revoked.`}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel className="min-h-11">Cancel</AlertDialogCancel><AlertDialogAction className="min-h-11" onClick={()=>{if(confirm)act(confirm.player,confirm.action);setConfirm(null);}}>{confirm?.action==='block'?'Block':'Remove'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
