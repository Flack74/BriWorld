package party

// Catalog entries are intentionally named and illustrated, not random adjectives.
// Each game deals 12 different objects from this catalog, four per case.
var museumExhibits = []museumExhibit{
	{"opal", "Moon Opal", "glass", "Moon Gallery", "gem", "#77a9cc"},
	{"astrolabe", "Brass Astrolabe", "metal", "Navigation Hall", "instrument", "#e6b26b"},
	{"bird", "Jade Bird", "stone", "Botanical Wing", "bird", "#7bb88e"},
	{"clock", "Enchanted Clock", "wood", "Clockwork Room", "clock", "#b78c70"},
	{"sunstone", "Sunstone Prism", "glass", "Solar Observatory", "gem", "#e8a553"},
	{"amethyst", "Amethyst Tear", "stone", "Geology Cabinet", "gem", "#ad8fd1"},
	{"amber", "Amber Mosquito", "resin", "Natural History", "gem", "#d9a154"},
	{"sapphire", "Polar Sapphire", "stone", "Polar Archive", "gem", "#7c99dc"},
	{"ruby", "Ruby Crown Jewel", "stone", "Royal Treasury", "gem", "#c06b83"},
	{"pearl", "Pearl of Tides", "shell", "Ocean Archive", "gem", "#c5d4c7"},
	{"compass", "Mariner's Compass", "metal", "Navigation Hall", "instrument", "#8bbfbe"},
	{"orrery", "Silver Orrery", "metal", "Solar Observatory", "instrument", "#b8c5d7"},
	{"sextant", "Captain's Sextant", "metal", "Navigation Hall", "instrument", "#d7a471"},
	{"sundial", "Obsidian Sundial", "stone", "Clockwork Room", "instrument", "#a896be"},
	{"gyroscope", "Copper Gyroscope", "metal", "Mechanical Gallery", "instrument", "#c78d6d"},
	{"starwheel", "Celestial Starwheel", "wood", "Solar Observatory", "instrument", "#8a9fc4"},
	{"crane", "Ivory Crane", "stone", "Sculpture Hall", "bird", "#dfd7b4"},
	{"swift", "Bronze Swift", "metal", "Natural History", "bird", "#c98c65"},
	{"owl", "Ceramic Night Owl", "ceramic", "Pottery Archive", "bird", "#ae9dce"},
	{"falcon", "Lapis Falcon", "stone", "Royal Treasury", "bird", "#739fc4"},
	{"dove", "Glass Mourning Dove", "glass", "Moon Gallery", "bird", "#c6b9d1"},
	{"penguin", "Porcelain Penguin", "ceramic", "Polar Archive", "bird", "#9baab5"},
	{"mantel", "Ivory Mantel Clock", "ceramic", "Clockwork Room", "clock", "#d9ccb6"},
	{"cuckoo", "Cuckoo Timepiece", "wood", "Mechanical Gallery", "clock", "#9ab291"},
	{"watch", "Silver Pocket Watch", "metal", "Royal Treasury", "clock", "#9aabc4"},
	{"hourglass", "Midnight Hourglass", "glass", "Solar Observatory", "clock", "#b3a0d8"},
	{"chronometer", "Marine Chronometer", "metal", "Navigation Hall", "clock", "#d0ae78"},
	{"tileclock", "Mosaic Timekeeper", "ceramic", "Pottery Archive", "clock", "#7cbaba"},
	{"vase", "Thistle Vase", "ceramic", "Pottery Archive", "vessel", "#a9c78a"},
	{"urn", "Glazed Lotus Urn", "ceramic", "Botanical Wing", "vessel", "#d5abc0"},
	{"pitcher", "Rainwater Pitcher", "glass", "Moon Gallery", "vessel", "#8bc6d5"},
	{"cup", "Emperor's Goblet", "metal", "Royal Treasury", "vessel", "#d3af77"},
	{"amphora", "Coral Amphora", "ceramic", "Ocean Archive", "vessel", "#d59a8c"},
	{"flask", "Explorer's Flask", "metal", "Polar Archive", "vessel", "#8fb6ae"},
	{"scroll", "Map of Lost Isles", "paper", "Navigation Hall", "scroll", "#d7bd89"},
	{"codex", "Velvet Star Codex", "paper", "Solar Observatory", "scroll", "#a492cf"},
	{"letter", "Founder's Sealed Letter", "paper", "History Room", "scroll", "#d3b494"},
	{"herbarium", "Silver Fern Folio", "paper", "Botanical Wing", "scroll", "#a5bf98"},
	{"chart", "Whale Migration Chart", "paper", "Ocean Archive", "scroll", "#86afc7"},
	{"blueprint", "Mechanical Blueprint", "paper", "Mechanical Gallery", "scroll", "#7f9bc8"},
	{"mask", "Carnival Mask", "wood", "Theatre Archive", "mask", "#c69abf"},
	{"lion", "Golden Lion Mask", "metal", "Royal Treasury", "mask", "#e4b46b"},
	{"fox", "Carved Fox Mask", "wood", "Theatre Archive", "mask", "#cf9071"},
	{"sunmask", "Festival Sun Mask", "ceramic", "Pottery Archive", "mask", "#d8c17d"},
	{"snowmask", "Winter Festival Mask", "wood", "Polar Archive", "mask", "#a4c5da"},
	{"reefmask", "Reef Festival Mask", "shell", "Ocean Archive", "mask", "#9ac7b6"},
	{"musicbox", "Rosewood Music Box", "wood", "Mechanical Gallery", "box", "#bb8f87"},
	{"reliquary", "Garnet Reliquary", "metal", "Royal Treasury", "box", "#c9798d"},
	{"chest", "Captain's Spice Chest", "wood", "Navigation Hall", "box", "#ccab78"},
	{"specimen", "Butterfly Specimen Case", "glass", "Natural History", "box", "#a9acda"},
	{"coralcase", "Coral Inlay Casket", "shell", "Ocean Archive", "box", "#d59cb1"},
	{"lacquer", "Lacquer Keepsake Box", "wood", "History Room", "box", "#9dba9f"},
}

type museumScenario struct {
	Title, Brief, Alibi, Exclusion            string
	Camera, Cabinet, Ledger                   string
	CameraReport, CabinetReport, LedgerReport string
}

var museumScenarios = []museumScenario{
	{"The Vanishing at Midnight", "The gallery lights flickered during a midnight tour.", "The timed entry log clears %s: they were outside during the blackout.", "The %s cabinet did not open.", "Security camera", "Cabinet sensor", "Inventory ledger", "Camera: %s was at the information desk.", "Sensor: the %s remained sealed.", "Ledger: the %s was checked in after the blackout."},
	{"The Masked Gala", "A costume party ended with one display mysteriously empty.", "A gala usher confirms %s stayed in the ballroom.", "The %s was still behind its ribbon barrier.", "Ballroom guestbook", "Ribbon seal", "Gala inventory", "Guestbook: %s signed in at the ballroom.", "Ribbon log: the %s seal was intact.", "Gala list: the %s was returned to display."},
	{"The Thunderstorm", "A storm tripped the generators during a private viewing.", "The lightning backup footage shows %s in the cloakroom.", "The %s was visible on the emergency camera.", "Backup footage", "Emergency camera", "Power log", "Footage: %s was inside the cloakroom.", "Emergency camera: the %s was visible.", "Power log: the %s alarm stayed armed."},
	{"A Very Quiet Auction", "The auctioneer's gavel fell; the gallery alarm rang instead.", "A bidder's seating record clears %s in the auction hall.", "The %s remained marked as unsold on the display list.", "Seat registry", "Auction seal", "Lot book", "Seating record: %s was seated in the auction hall.", "Auction seal: the %s remained locked.", "Lot book: the %s was verified after the sale."},
	{"The Visitor from Nowhere", "A mystery invitation drew a crowd to the private members' room.", "The members' reception record places %s with the host.", "The %s was photographed in its display after the reception.", "Reception register", "Photo negative", "Visitor ledger", "Reception register: %s checked in with the host.", "Photo negative: the %s was on display.", "Visitor ledger: the %s was accounted for."},
	{"The Curator's Last Train", "The closing bell rang while the curator hurried for a train.", "The final exit turnstile places %s already outside.", "The %s was recorded intact at closing time.", "Exit turnstile", "Closing checklist", "Curator's log", "Exit turnstile: %s had already left.", "Closing checklist: the %s was intact.", "Curator's note: the %s was checked twice."},
	{"The Crate Switch", "The moving crew discovered an empty case among the packing crates.", "A loading crew manifest puts %s at the delivery bay.", "The %s was weighed and sealed after packing.", "Loading manifest", "Crate seal", "Weight docket", "Loading log: %s was at the delivery bay.", "Crate seal: the %s remained packed.", "Weight docket: the %s was recorded intact."},
	{"The Stolen Spotlight", "A theatre rehearsal drew the lights away from the galleries.", "A rehearsal cue sheet places %s on the theatre stage.", "The %s was seen in place when the spotlight returned.", "Cue sheet", "Spotlight camera", "Stage diary", "Cue sheet: %s was at rehearsal.", "Camera: the %s was still in place.", "Stage diary: the %s was checked after rehearsal."},
	{"The Lost Keyring", "Staff reported one missing keyring just before the alarm.", "A locksmith's visitor register places %s in the workshop.", "The %s display key remained in its numbered slot.", "Locksmith register", "Key cabinet", "Key receipt", "Register: %s was in the workshop.", "Key cabinet: the %s display key was untouched.", "Key receipt: the %s was secured on inspection."},
	{"The Midnight Delivery", "A late delivery interrupted the museum's silent night shift.", "A parcel receipt clears %s at the security entrance.", "The %s was listed on the safe-display sheet after the delivery.", "Delivery receipt", "Display camera", "Arrival log", "Receipt: %s received a parcel at the entrance.", "Display footage: the %s was still present.", "Arrival log: the %s was verified after delivery."},
	{"The Fogged Windows", "Dense fog made the gallery windows useless for watching the courtyard.", "An indoor attendance list places %s in the library.", "The %s was checked by touch and returned to its shelf.", "Library sign-in", "Shelf receipt", "Attendance ledger", "Library register: %s was reading in the library.", "Shelf receipt: the %s was present.", "Attendance ledger: the %s was logged after the fog rolled in."},
	{"The Anniversary Toast", "The museum's anniversary toast distracted the evening guard.", "A toast photograph shows %s at the reception table.", "The %s was inspected after the toast and remained intact.", "Toast photograph", "Exhibit checklist", "Anniversary log", "Toast photograph: %s was at reception.", "Checklist: the %s was in its display.", "Anniversary log: the %s was checked after the toast."},
}
