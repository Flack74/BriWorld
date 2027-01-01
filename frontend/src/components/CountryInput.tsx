import { useState } from "react";
import { MapPin, Send } from "lucide-react";
interface CountryInputProps { onSubmit: (country:string)=>void; }
export default function CountryInput({onSubmit}:CountryInputProps) {
  const [value,setValue]=useState("");
  return <form className="bw-country-form" onSubmit={e=>{e.preventDefault();if(value.trim()){onSubmit(value);setValue("");}}}>
    <div className="bw-country-field"><MapPin size={19} aria-hidden="true"/><input id="bw-country-entry" aria-label="Country name" enterKeyHint="go" autoComplete="off" value={value} onChange={e=>setValue(e.target.value)} placeholder="Type a country name…"/></div>
    <button type="submit" className="bw-primary" disabled={!value.trim()}><Send size={17} aria-hidden="true"/><span>Submit</span></button>
  </form>;
}
