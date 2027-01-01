import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {accountIdentityKey, fetchAccountIdentity} from "@/lib/accountIdentity";
import {friendsApi} from "@/lib/friendsApi";
import { Compass, Home, Gamepad2, Globe2, LogIn, LogOut, Moon, Settings, Sun, Trophy, UserRound, UsersRound, Menu } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useTheme } from "@/contexts/ThemeContext";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function BriWorldNav({ loggedIn, username, onLogout }: { loggedIn: boolean; username?: string | null; onLogout?: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const token = loggedIn ? localStorage.getItem("token") : null;
  const { data: identity } = useQuery({
    queryKey: accountIdentityKey(token),
    queryFn: ({signal}) => fetchAccountIdentity(signal),
    enabled: !!token,
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  });
  const avatar = identity?.avatar_url;
  const [failedAvatar,setFailedAvatar] = useState<string>();
  const initial = (identity?.username || username)?.[0]?.toUpperCase() || "P";
 const [pending,setPending]=useState(0);
 useEffect(()=>{
  if(!loggedIn||pathname==="/friends"){setPending(0);return}
  const c=new AbortController();let running=false;
  const check=async()=>{if(document.hidden||running||c.signal.aborted)return;running=true;try{const data=await friendsApi.list(c.signal);if(!c.signal.aborted)setPending(data.incoming.length+data.invites.length)}catch{/* no badge if service unavailable */}finally{running=false}};
  void check();const interval=window.setInterval(check,60000);
  return()=>{clearInterval(interval);c.abort()};
 },[loggedIn,pathname]);
  const links = [
    { to: "/lobby", label: "Play", Icon: Gamepad2 },
    { to: "/leaderboard", label: "Leaderboard", Icon: Trophy },
    ...(loggedIn ? [{ to: "/friends", label: "Friends", Icon: UsersRound }, { to: "/profile", label: "Profile", Icon: UserRound }] : []),
  ];
  return (
    <header className="bw-nav" data-signed-in={loggedIn}>
      <div className="bw-nav-inner">
        <Link className="bw-brand" to="/" aria-label="BriWorld home">
          <span className="bw-brand-icon"><Globe2 aria-hidden="true" size={23}/></span>
          <span>Bri<span>World</span><small>PLAY THE WORLD</small></span>
        </Link>
        <nav className="bw-nav-links" aria-label="Main navigation">
          <Link to="/" aria-current={pathname==="/"?"page":undefined} className={pathname==="/"?"is-active":""} aria-label="Home" data-nav="home"><Home size={17} aria-hidden="true"/><span>Home</span></Link>
          {pathname==="/" && <a href="#games" data-nav="explore" aria-label="Explore games"><Compass size={17} aria-hidden="true"/><span>Explore games</span></a>}
          {links.map(({to,label,Icon}) => <Link key={to} to={to} data-nav={to.slice(1)} aria-label={to==="/friends"&&pending>0?`Friends, ${pending} new requests or invitations`:label} aria-current={pathname === to ? "page" : undefined} className={pathname === to ? "is-active" : ""}><Icon size={17} aria-hidden="true"/><span>{label}</span>{to==="/friends"&&pending>0&&<small className="rounded-full px-1.5 bg-primary text-primary-foreground text-[10px] font-bold">{Math.min(pending,99)}</small>}</Link>)}
        </nav>
        <div className="bw-nav-end">
          <button className="bw-icon-button" aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggleTheme} title={theme === "dark" ? "Light theme" : "Dark theme"}>{theme === "dark" ? <Sun size={19}/> : <Moon size={19}/>}</button>
          {!loggedIn && <Link className="bw-nav-signin" to="/login" aria-label="Sign in" title="Sign in"><LogIn size={16} aria-hidden="true"/> <span>Sign in</span></Link>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="bw-icon-button bw-account-button" aria-label="Open menu">{loggedIn ? <span className="bw-nav-avatar">{avatar && failedAvatar !== avatar ? <img src={avatar} alt="" onError={()=>setFailedAvatar(avatar)} draggable={false}/> : initial}</span> : <Menu size={20}/>}</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" align="end">
              <DropdownMenuItem asChild><Link to="/"><Home size={16} className="mr-2"/>Home</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><a href="/#games"><Compass size={16} className="mr-2"/>Explore games</a></DropdownMenuItem>
              {links.map(({to,label,Icon}) => <DropdownMenuItem key={to} asChild><Link to={to}><Icon size={16} className="mr-2"/>{label}{to==="/friends"&&pending>0?` · ${Math.min(pending,99)} new`:""}</Link></DropdownMenuItem>)}
              <DropdownMenuItem asChild><Link to="/settings"><Settings size={16} className="mr-2"/>Settings</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link to="/about">About BriWorld</Link></DropdownMenuItem>
              {!loggedIn && <DropdownMenuItem asChild><Link to="/register">Create account</Link></DropdownMenuItem>}
              {loggedIn && onLogout && <DropdownMenuItem onClick={onLogout}><LogOut size={16} className="mr-2"/>Sign out</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
