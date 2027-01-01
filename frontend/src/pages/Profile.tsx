import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  Edit2,
  Upload,
  X,
  Trophy,
  Zap,
  Target,
  Flame,
  ImagePlus,
  Sparkles,
  Crown,
  UserRound, UsersRound, Settings2, Shield, CalendarDays, ChevronRight, Globe2,
} from "lucide-react";
import { useState, useEffect, useCallback, useMemo } from "react";
import { api } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { accountIdentity, accountIdentityKey } from "@/lib/accountIdentity";
import RankBadge from "@/components/RankBadge";
import { AVATAR_DECORATION_PRESETS } from "@/constants/profileDecorations";
import { AvatarCosmetic } from "@/components/AvatarCosmetic";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { AvatarEditorDialog } from "@/components/AvatarEditorDialog";
import { BannerEditorDialog } from "@/components/BannerEditorDialog";
import { LottieRenderer } from "@/components/LottieRenderer";
import { BriWorldNav } from "@/components/BriWorldNav";
import type { ProfileDecoration } from "@/types/profile";

const allowedProfileImageTypes = new Set(["image/png","image/jpeg","image/webp","image/gif"]);
const validProfileImage = (file: File) => allowedProfileImageTypes.has(file.type) && file.size <= 5 * 1024 * 1024;
const imageError = "Choose a JPEG, PNG, GIF or WebP image no larger than 5 MB.";

interface ProfileData {
  username: string;
  email?: string;
  created_at?: string;
  avatar_url?: string;
  avatar_type?: string;
  banner_url?: string;
  banner_type?: string;
  avatar_decoration_preset?: string;
  avatar_decoration_url?: string;
  profile_customization_json?: string;
  decorations?: ProfileDecoration[];
  total_points?: number;
  rating?: number;
  rank?: string;
  rank_tier?: string | number;
  is_placement_complete?: boolean;
  placement_matches?: number;
  total_games?: number;
  total_wins?: number;
  win_streak?: number;
  longest_win_streak?: number;
  countries_mastered?: number;
}

export default function Profile() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingUsername, setEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);
  const [bannerEditorOpen, setBannerEditorOpen] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [savingDecorationPreset, setSavingDecorationPreset] = useState<string | null>(null);
  const [presetFilter, setPresetFilter] = useState("all");
  const [mediaVersion, setMediaVersion] = useState(0);
  const [tab, setTab] = useState<"overview" | "appearance">("overview");

  const fetchProfile = useCallback(async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/login");
        return;
      }
      const data = await api.getProfile() as ProfileData;
      if (localStorage.getItem("token") !== token) return;
      queryClient.setQueryData(accountIdentityKey(token), accountIdentity(data));
      setProfile(data);
      setNewUsername(data.username);
    } catch (err) {
      if (err instanceof Error && err.message.includes("401")) {
        navigate("/login");
      } else {
        setError("Failed to load profile");
      }
    } finally {
      setLoading(false);
    }
  }, [navigate, queryClient]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const setFlashMessage = (type: "error" | "success", message: string) => {
    if (type === "error") {
      setError(message);
      return;
    }

    setSuccess(message);
    setTimeout(() => setSuccess(""), 3000);
  };

  const withVersion = (url?: string) => {
    if (!url) return "";
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}v=${mediaVersion}`;
  };

  const handleUpdateUsername = async () => {
    try {
      setError("");
      setSuccess("");
      if (!newUsername.trim()) {
        setError("Username cannot be empty");
        return;
      }
      await api.updateProfile({ username: newUsername.trim() });
      localStorage.setItem("username", newUsername.trim());
      queryClient.setQueryData(accountIdentityKey(localStorage.getItem("token")), accountIdentity({username: newUsername.trim(), avatar_url: profile?.avatar_url}));
      setProfile((prev) => (prev ? { ...prev, username: newUsername.trim() } : prev));
      setEditingUsername(false);
      setFlashMessage("success", "Username updated successfully!");
    } catch (err) {
      setFlashMessage("error", err instanceof Error ? err.message : "Failed to update username");
    }
  };

  const handleAvatarFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!validProfileImage(file)) {
      setFlashMessage("error", imageError);
      return;
    }

    const isGif = file.type === "image/gif" || file.name.toLowerCase().endsWith(".gif");
    if (isGif) {
      void handleAvatarUpload(file);
      return;
    }

    setPendingAvatarFile(file);
    setAvatarEditorOpen(true);
  };

  const handleAvatarUpload = async (file: File) => {
    if (!validProfileImage(file)) { setFlashMessage("error", imageError); return false; }
    try {
      setError("");
      const response = await api.uploadAvatar(file) as { avatar_url?: string; avatar_type?: string };
      setProfile((prev) => (
        prev
          ? {
              ...prev,
              avatar_url: response.avatar_url || prev.avatar_url,
              avatar_type: response.avatar_type || prev.avatar_type,
            }
          : prev
      ));
      setFlashMessage("success", "Avatar updated successfully!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
      setPendingAvatarFile(null);
      return true;
    } catch (err) {
      setFlashMessage("error", err instanceof Error ? err.message : "Failed to upload avatar");
      return false;
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!validProfileImage(file)) { setFlashMessage("error", imageError); return; }
    try {
      setError("");
      const response = await api.uploadBanner(file) as { banner_url?: string; banner_type?: string };
      setProfile((prev) => (
        prev
          ? {
              ...prev,
              banner_url: response.banner_url || prev.banner_url,
              banner_type: response.banner_type || prev.banner_type,
            }
          : prev
      ));
      setFlashMessage("success", "Banner uploaded successfully!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
    } catch (err) {
      setFlashMessage("error", err instanceof Error ? err.message : "Failed to upload banner");
    }
  };

  const handleDecorationUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!validProfileImage(file)) { setFlashMessage("error", imageError); return; }
    try {
      setError("");
      await api.uploadAvatarDecoration(file);
      setFlashMessage("success", "Custom avatar decoration uploaded!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
    } catch {
      setFlashMessage("error", "Failed to upload avatar decoration");
    }
  };

  const handleDeleteAvatar = async () => {
    try {
      setError("");
      await api.deleteAvatar();
      setFlashMessage("success", "Avatar deleted successfully!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
    } catch {
      setFlashMessage("error", "Failed to delete avatar");
    }
  };

  const handleDeleteBanner = async () => {
    try {
      setError("");
      await api.deleteBanner();
      setFlashMessage("success", "Banner deleted successfully!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
    } catch {
      setFlashMessage("error", "Failed to delete banner");
    }
  };

  const handleDeleteDecoration = async () => {
    try {
      setError("");
      await api.deleteAvatarDecoration();
      setFlashMessage("success", "Avatar decoration cleared!");
      setMediaVersion((prev) => prev + 1);
      await fetchProfile();
    } catch {
      setFlashMessage("error", "Failed to clear avatar decoration");
    }
  };

  const handleDecorationPresetSelect = async (presetId: string) => {
    if (!profile || savingDecorationPreset) return;
    setSavingDecorationPreset(presetId);
    try {
      setError("");
      await api.updateProfile({ avatar_decoration_preset: presetId });
      setProfile(current => current ? {
        ...current,
        avatar_decoration_preset: presetId,
        avatar_decoration_url: "",
      } : current);
      setFlashMessage("success", "Avatar decoration updated!");
    } catch {
      setFlashMessage("error", "Failed to save avatar decoration");
    } finally {
      setSavingDecorationPreset(null);
    }
  };

  const winRate = useMemo(() => {
    if (!profile?.total_games) return 0;
    return (profile.total_wins || 0) / profile.total_games * 100;
  }, [profile]);
  const customizationConfig = useMemo(() => {
    if (!profile?.profile_customization_json) return {};
    try {
      return JSON.parse(profile.profile_customization_json) as {
        banner_media?: { scale?: number; offset_x?: number; offset_y?: number };
      };
    } catch {
      return {};
    }
  }, [profile?.profile_customization_json]);

  const getRank = (totalPoints: number) => {
    if (totalPoints >= 10000) return { rank: "Legendary", icon: "👑", color: "text-yellow-500", bgColor: "from-yellow-500/20 to-yellow-600/20" };
    if (totalPoints >= 5000) return { rank: "Master", icon: "🏆", color: "text-purple-500", bgColor: "from-purple-500/20 to-purple-600/20" };
    if (totalPoints >= 2000) return { rank: "Expert", icon: "⭐", color: "text-blue-500", bgColor: "from-blue-500/20 to-blue-600/20" };
    if (totalPoints >= 1000) return { rank: "Advanced", icon: "🎯", color: "text-green-500", bgColor: "from-green-500/20 to-green-600/20" };
    if (totalPoints >= 500) return { rank: "Intermediate", icon: "📈", color: "text-orange-500", bgColor: "from-orange-500/20 to-orange-600/20" };
    return { rank: "Beginner", icon: "🌱", color: "text-gray-500", bgColor: "from-gray-500/20 to-gray-600/20" };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">{error || "Failed to load profile"}</p>
          <Button onClick={() => navigate("/lobby")}>Back to Lobby</Button>
        </div>
      </div>
    );
  }

  const rankInfo = getRank(profile.total_points || 0);
  const avatarDecorations = (profile.decorations || []).filter((item) => item.target === "avatar" && item.enabled);
  const bannerDecorations = (profile.decorations || []).filter((item) => item.target === "banner" && item.enabled);
  const bannerMedia = customizationConfig.banner_media || {};
  const bannerTransform = `translate(${bannerMedia.offset_x || 0}px, ${bannerMedia.offset_y || 0}px) scale(${bannerMedia.scale || 1})`;

  const renderDecorationAsset = (item: ProfileDecoration, sizeClassName: string) => (
    <div
      key={item.id || `${item.name}-${item.z_index}`}
      className="pointer-events-none absolute left-1/2 top-1/2"
      style={{
        transform: `translate(calc(-50% + ${item.position_x}px), calc(-50% + ${item.position_y}px)) scale(${item.scale}) rotate(${item.rotation}deg)`,
        zIndex: item.z_index,
      }}
    >
      {item.asset_type === "lottie" ? (
        <LottieRenderer src={item.asset_url} loop={item.loop} speed={item.speed} className={sizeClassName} />
      ) : (
        <img src={withVersion(item.asset_url)} alt="" className={`${sizeClassName} object-contain`} />
      )}
    </div>
  );

  const memberSince = profile.created_at ? new Date(profile.created_at).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "Not available";
  const stats = [
    { icon: Trophy, label: "Total points", value: profile.total_points || 0 },
    { icon: Zap, label: "Wins", value: profile.total_wins || 0 },
    { icon: Target, label: "Games played", value: profile.total_games || 0 },
    { icon: Flame, label: "Current streak", value: profile.win_streak || 0 },

  ];

  return (
    <div className="bw-app bw-profile-page">
      <BriWorldNav loggedIn username={profile.username}/>
      <main className="bw-container bw-profile-main">
        <div className="bw-page-heading"><div><h1>Your profile.</h1><p>Your passport to BriWorld.</p></div><button type="button" className="bw-secondary" onClick={() => navigate("/lobby")}><ChevronLeft size={17}/>Back to games</button></div>
        {error && <div className="bw-flash bw-flash-error" role="alert">{error}</div>}
        {success && <div className="bw-flash" role="status">{success}</div>}
        <section className="bw-profile-identity" aria-label="Profile preview">
          <div className="bw-profile-banner">
            {profile.banner_url ? profile.banner_type === "lottie" ?
              <div className="absolute inset-0" style={{transform:bannerTransform,transformOrigin:"center"}}><LottieRenderer src={profile.banner_url} className="h-full w-full"/></div> :
              <img src={withVersion(profile.banner_url)} alt="" key={withVersion(profile.banner_url)} className="absolute inset-0 h-full w-full object-cover" style={{transform:bannerTransform,transformOrigin:"center"}}/> :
              <div className="bw-profile-fallback-banner"><span>BRIWORLD / PLAYER PASSPORT</span><Globe2 size={35} strokeWidth={1.25}/></div>}
            {bannerDecorations.map(item=>renderDecorationAsset(item,"h-40 w-72 sm:h-48 sm:w-96"))}
          </div>
          <div className="bw-profile-id-body">
            <div className="bw-profile-avatar-wrap">
              <ProfileAvatar key={withVersion(profile.avatar_url)} avatarUrl={withVersion(profile.avatar_url)} avatarAlt="Your avatar" avatarSize={112} presetId={profile.avatar_decoration_preset} customDecorationUrl={withVersion(profile.avatar_decoration_url)} decorations={avatarDecorations.map(item=>({...item,asset_url:withVersion(item.asset_url)}))} fallback={<div className="flex h-full w-full items-center justify-center text-4xl font-bold text-white">{profile.username.charAt(0).toUpperCase()}</div>}/>
            </div>
            <div className="bw-profile-id-name"><h2>{profile.username}</h2><div className="bw-passport-rank">{profile.rank&&<RankBadge rank={profile.rank} tier={Number(profile.rank_tier)||1} size="sm"/>}</div><div><CalendarDays size={15}/><span>Member since {memberSince}</span></div></div>
            <button type="button" className="bw-primary bw-edit-profile" onClick={()=>setTab(tab==="appearance"?"overview":"appearance")}>{tab==="appearance"?<UserRound size={18}/>:<Edit2 size={17}/>} {tab==="appearance"?"View profile":"Edit profile"}</button>
          </div>
          <div className="bw-profile-tabs" role="group" aria-label="Profile section">
            <button type="button" aria-pressed={tab==="overview"} onClick={()=>setTab("overview")} className={tab==="overview"?"is-selected":""}>Overview</button>
            <button type="button" aria-pressed={tab==="appearance"} onClick={()=>setTab("appearance")} className={tab==="appearance"?"is-selected":""}>Appearance &amp; identity</button>
          </div>
        </section>

        {tab==="overview" ? <>
          <div className="bw-profile-overview">
            <section className="bw-profile-stats bw-panel">
              <div className="bw-section-head"><div><h2>Match record</h2><p className="text-xs text-muted-foreground mt-1">Points, wins and streaks across games.</p></div><Trophy size={22} className="text-primary"/></div>
              <div className="bw-stats-grid">
                {stats.map(({icon:Icon,label,value})=><div className="bw-stat" key={label}><Icon size={18}/><small>{label}</small><strong>{value.toLocaleString()}</strong>{label==="Current streak"&&<span className="text-xs text-muted-foreground">Best: {profile.longest_win_streak||0}</span>}</div>)}
              </div>
              <div className="bw-win-rate"><div><strong>Win rate</strong><span>{winRate.toFixed(1)}%</span></div><div className="bw-progress-track" role="progressbar" aria-label="Win rate" aria-valuenow={Math.round(winRate)} aria-valuemin={0} aria-valuemax={100}><div style={{width:`${Math.max(0,Math.min(100,winRate))}%`}}/></div><small>{profile.total_wins || 0} wins in {profile.total_games || 0} games</small></div>
              <div className="bw-exploration-progress"><div><Globe2 size={22}/><div><strong>Countries mastered</strong><small>Keep exploring the atlas.</small></div><b>{profile.countries_mastered||0}</b></div><div className="bw-progress-track" role="progressbar" aria-label="Countries mastered" aria-valuemin={0} aria-valuemax={197} aria-valuenow={Math.max(0,Math.min(197,profile.countries_mastered||0))}><div style={{width:`${Math.max(0,Math.min(100,(profile.countries_mastered||0)/197*100))}%`}}/></div></div>
            </section>
            <aside className="bw-rank-panel bw-panel">
              <span className="bw-eyebrow">COMPETITIVE PLAY</span><h2>Player rank</h2>
              <div className="bw-rank-medal"><Trophy size={32} strokeWidth={1.6}/></div>
              {profile.rating != null ? <><strong className="bw-rank-value">{profile.rating.toLocaleString()}<small> rating</small></strong><div>{profile.rank ? <RankBadge rank={profile.rank} tier={Number(profile.rank_tier)||1} size="md"/> : <span className="text-muted-foreground">Unranked</span>}</div>{!profile.is_placement_complete && <p className="text-sm text-muted-foreground mt-2">Placement {profile.placement_matches || 0}/5 matches</p>}</> : <p className="text-muted-foreground mt-3">Play rated matches to earn a rank.</p>}
              <div className="bw-legacy-rank"><span><Globe2 size={25} strokeWidth={1.6}/></span><div><small>Exploration level</small><strong>{rankInfo.rank}</strong></div></div>
              <button type="button" className="bw-secondary w-full justify-between" onClick={()=>navigate("/leaderboard")}>View leaderboard <ChevronRight size={16}/></button>
              <button type="button" className="bw-secondary w-full justify-between mt-2" onClick={()=>navigate("/friends")}><span className="inline-flex items-center gap-2"><UsersRound size={16}/>Friends</span><ChevronRight size={16}/></button>
            </aside>
          </div>
        </> : <div className="bw-profile-edit">
          <section className="bw-panel bw-identity-controls">
            <div className="bw-section-head"><div><span className="bw-eyebrow">ACCOUNT</span><h2>Identity</h2></div><Shield size={20} className="text-primary"/></div>
            <div className="bw-edit-row"><div><strong>Username</strong><p>{profile.username}</p></div>
              {editingUsername ? <form className="bw-username-form" onSubmit={e=>{e.preventDefault(); void handleUpdateUsername();}}><input aria-label="Username" value={newUsername} onChange={e=>setNewUsername(e.target.value)} required maxLength={30}/><button type="submit" className="bw-primary">Save</button><button type="button" className="bw-secondary" onClick={()=>{setEditingUsername(false);setNewUsername(profile.username);setError("");}}>Cancel</button></form> : <button type="button" className="bw-secondary" onClick={()=>setEditingUsername(true)}><Edit2 size={15}/>Edit</button>}
            </div>
            {profile.email && <div className="bw-edit-row"><div><strong>Account email</strong><p className="break-all">{profile.email}</p><small>Only visible in your own settings.</small></div></div>}
            <div className="bw-edit-row"><div><strong>Avatar</strong><p>JPEG, PNG, GIF or WebP · up to 5 MB.</p></div><div className="bw-edit-actions">
              <label className="bw-secondary bw-upload-label"><Upload size={16}/>Upload<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleAvatarFilePick}/></label>
              {profile.avatar_url && <button type="button" className="bw-secondary" onClick={handleDeleteAvatar}><X size={15}/>Remove</button>}
            </div></div>
            <div className="bw-edit-row"><div><strong>Profile banner</strong><p>JPEG, PNG, GIF or WebP · up to 5 MB.</p></div><div className="bw-edit-actions">
              <label className="bw-secondary bw-upload-label"><ImagePlus size={16}/>Upload<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleBannerUpload}/></label>
              {profile.banner_url && <><button type="button" className="bw-secondary" onClick={()=>setBannerEditorOpen(true)}><Settings2 size={16}/>Adjust</button><button type="button" className="bw-secondary" onClick={handleDeleteBanner}><X size={15}/>Remove</button></>}
            </div></div>
            <div className="bw-edit-row"><div><strong>Custom avatar decoration</strong><p>Transparent PNG, GIF or WebP · up to 5 MB.</p></div><div className="bw-edit-actions">
              <label className="bw-secondary bw-upload-label"><Sparkles size={16}/>Upload<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleDecorationUpload}/></label>
              {(profile.avatar_decoration_preset || profile.avatar_decoration_url) && <button type="button" className="bw-secondary" onClick={handleDeleteDecoration}><X size={15}/>Clear</button>}
            </div></div>
          </section>
          <section className="bw-panel bw-cosmetics-panel">
            <div className="bw-section-head"><div><span className="bw-eyebrow">MAKE IT YOURS</span><h2>Avatar decorations</h2><p className="text-sm text-muted-foreground mt-1">Choose a preset. Your profile preview updates when it's saved.</p></div><Sparkles size={21} className="text-primary"/></div>
            <div className="bw-preset-filter"><label htmlFor="preset-theme">Filter by theme</label><select id="preset-theme" value={presetFilter} onChange={event=>setPresetFilter(event.target.value)}><option value="all">All decorations</option>{[...new Set(AVATAR_DECORATION_PRESETS.map(preset=>preset.vibe))].sort().map(vibe=><option key={vibe} value={vibe}>{vibe[0].toUpperCase()+vibe.slice(1)}</option>)}</select></div>
            <div className="bw-preset-grid">
              {AVATAR_DECORATION_PRESETS.filter(preset=>presetFilter==="all"||preset.vibe===presetFilter).map(preset=>{
                const selected=profile.avatar_decoration_preset===preset.id&&!profile.avatar_decoration_url;
                return <button key={preset.id} type="button" aria-pressed={selected} className={"bw-preset"+(selected?" is-selected":"")} disabled={savingDecorationPreset!==null} onClick={()=>void handleDecorationPresetSelect(preset.id)}><span className="bw-preset-art" aria-hidden="true"><span className="bw-preset-preview"><span className="bw-preset-face">{profile.avatar_url ? <img src={withVersion(profile.avatar_url)} alt="" loading="lazy" draggable={false}/> : <UserRound size={30} strokeWidth={1.4}/>}</span><AvatarCosmetic presetId={preset.id}/></span></span><strong>{preset.name}</strong><small>{savingDecorationPreset===preset.id?"Applying…":preset.vibe}</small>{selected&&<span className="bw-preset-selected">Selected</span>}</button>;
              })}
            </div>
          </section>
        </div>}
      </main>

      <AvatarEditorDialog
        open={avatarEditorOpen}
        file={pendingAvatarFile}
        onClose={() => {
          setAvatarEditorOpen(false);
          setPendingAvatarFile(null);
        }}
        onSave={handleAvatarUpload}
      />

      <BannerEditorDialog
        open={bannerEditorOpen}
        bannerUrl={withVersion(profile.banner_url)}
        bannerType={profile.banner_type}
        initialScale={bannerMedia.scale || 1}
        initialOffsetX={bannerMedia.offset_x || 0}
        initialOffsetY={bannerMedia.offset_y || 0}
        onClose={() => setBannerEditorOpen(false)}
        onSave={async ({ scale, offsetX, offsetY }) => {
          const nextConfig = {
            ...customizationConfig,
            banner_media: {
              scale,
              offset_x: offsetX,
              offset_y: offsetY,
            },
          };
          await api.updateProfile({ profile_customization_json: JSON.stringify(nextConfig) });
          setProfile((prev) => (
            prev
              ? {
                  ...prev,
                  profile_customization_json: JSON.stringify(nextConfig),
                }
              : prev
          ));
          setFlashMessage("success", "Banner layout updated!");
        }}
      />
    </div>
  );
}
