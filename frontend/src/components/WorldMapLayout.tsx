import { WorldMap } from '@/components/WorldMap';
import CountryInput from '@/components/CountryInput';
import { useState, useEffect } from 'react';
import { Clock3, Globe2, MapPin } from 'lucide-react';
import { GameChatMessage, LeaderboardPlayer } from '@/types/game';
import { BriArenaShell } from '@/components/BriArenaShell';

interface WorldMapLayoutProps {
  roomCode: string;
  roomType: string;
  gameStats: { correct: number; incorrect: number };
  totalCountriesFound: number;
  timeRemaining?: number;
  canSubmit?: boolean;
  guessedCountries: string[];
  userColor: string;
  paintedCountries: Record<string, string>;
  playerColors: Record<string, string>;
  players: LeaderboardPlayer[];
  chatMessages: GameChatMessage[];
  lastPaintEvent?: { player: string; country: string } | null;
  onLeave: () => void;
  onSubmitAnswer: (guess: string) => void;
  onSendMessage: (message: string) => boolean|void;
}

export function WorldMapLayout({roomCode,roomType,totalCountriesFound,timeRemaining,canSubmit=true,guessedCountries,userColor,paintedCountries,playerColors,players,chatMessages,lastPaintEvent,onLeave,onSubmitAnswer,onSendMessage}:WorldMapLayoutProps) {
  const [banner,setBanner]=useState<{player:string;country:string}|null>(null);
  const displayedCountriesFound=totalCountriesFound;
  const checkpoint=[10,25,50,100,150,197].find(n=>n>displayedCountriesFound);
  useEffect(()=>{
    if(lastPaintEvent){
      setBanner(lastPaintEvent);
      const timeout=setTimeout(()=>setBanner(null),2500);
      return ()=>clearTimeout(timeout);
    }
  },[lastPaintEvent,roomType]);
  return <BriArenaShell title={roomType==="SINGLE"?"World Map":"Territory race"} roomCode={roomCode} roomType={roomType} onLeave={onLeave} players={players} chatMessages={chatMessages} onSendMessage={onSendMessage} showPlayerColors isMap headerContent={<><div className="bw-arena-map-count"><Globe2 size={17}/><div><small>Countries</small><strong>{displayedCountriesFound}<span> / 197</span></strong></div></div>{roomType!=="SINGLE"&&timeRemaining!==undefined&&<div className={"bw-arena-timer"+(timeRemaining<=5?" is-urgent":"")}><Clock3 size={17}/><strong>{Math.floor(timeRemaining/60)}:{String(timeRemaining%60).padStart(2,"0")}</strong></div>}</>}>
    <div className="bw-map-play">
      <div className="bw-map-topline"><span>{roomType==="SINGLE"?(checkpoint?`Next milestone: ${checkpoint} countries`:"Atlas complete!"):"Claim countries before time runs out"}</span><span><i style={{backgroundColor:userColor||"hsl(var(--primary))"}}/>Your color</span></div>
      <div className="bw-map-body">
        <WorldMap countriesFound={displayedCountriesFound} recentGuesses={[]} foundCountryCodes={guessedCountries} currentCountry={undefined} userColor={userColor} paintedCountries={paintedCountries} playerColors={playerColors}/>
        {banner&&<div className="bw-map-flash" role="status"><MapPin size={17}/><span>{roomType==="SINGLE"?"Discovered":`${banner.player} claimed`} <strong>{banner.country}</strong></span></div>}
      </div>
      <div className="bw-map-entry">{canSubmit ? <><label htmlFor="bw-country-entry" className="sr-only">Country name</label><CountryInput onSubmit={onSubmitAnswer}/></> : <p role="status" className="px-3 py-3 text-center text-sm text-muted-foreground">You are watching this map as a spectator.</p>}</div>
    </div>
  </BriArenaShell>;
}
