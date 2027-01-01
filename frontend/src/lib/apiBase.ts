const fallback=import.meta.env.PROD?"https://briworld.onrender.com/api/v2":"/api/v2";
const configured=(import.meta.env.VITE_API_URL||fallback).replace(/\/+$/,"");
export const API_BASE=configured.endsWith("/api/v2")?configured:configured.endsWith("/api")?configured+"/v2":configured+"/api/v2";
export function backendOrigin(){return new URL(API_BASE,window.location.origin).origin}
