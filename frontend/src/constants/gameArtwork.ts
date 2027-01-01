// Same original art on discovery and lobby; full 1920px art loads inside the game.
const arcadeArt:Record<string,string>={
  SKETCH_RELAY:"/art/thumbs/sketch-relay.webp",
  ROOM_SERVICE:"/art/thumbs/room-service.webp",
  SNAPSHOT_SWITCH:"/art/thumbs/snapshot-switch.webp",
  COURT_OF_NONSENSE:"/art/thumbs/court-of-nonsense.webp",
  MIDNIGHT_MUSEUM:"/art/thumbs/midnight-museum.webp",
  GHOSTLIGHT_HOTEL:"/art/thumbs/ghostlight-hotel.webp",
  CRITTER_COUTURE:"/art/thumbs/critter-couture.webp",
  TUMBLEWOOD:"/art/thumbs/tumblewood.webp",
  CLOUDHOP_CREW:"/art/thumbs/cloudhop-crew.webp",
};
export const gameArtwork=(id:string) => arcadeArt[id]??`/art/${(id === "FLAG_QUIZ" ? "FLAG" : id).toLowerCase().replace(/_/g, "-")}.svg`;
