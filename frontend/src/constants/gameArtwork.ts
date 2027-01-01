// Use the same original artwork for discovery and the actual lobby selector.
export const gameArtwork = (id: string) => `/art/${(id === "FLAG_QUIZ" ? "FLAG" : id).toLowerCase().replace(/_/g, "-")}.svg`;
