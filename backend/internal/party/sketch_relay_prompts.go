package party

import (
	"math/rand"
	"strings"
)

// All phrases are original, family-friendly and depict concrete silhouettes,
// objects, quantities or actions. The compositional families let the server
// produce thousands of draw-able instructions without an external service.
// They intentionally avoid proper names, geography, sensitive jokes, abstract
// emotions and colour-only answers: the drawing canvas has a small palette.
type sketchPromptCard struct {
	text, subject, motif string
	family               int
}

// Each subject includes its article, so combinations are grammatical. Actions
// within a family are interchangeable by design (including silly, imagined
// anthropomorphic characters); the difficulty is drawing the image, not
// guessing a particular cultural reference.
var sketchAnimalSubjects = []string{
	"A fox", "A rabbit", "A penguin", "A cat", "A dog", "A bear", "An owl",
	"A raccoon", "A squirrel", "A turtle", "A frog", "A mouse", "A lion",
	"A giraffe", "An elephant", "A monkey", "A panda", "A koala", "A zebra",
	"A crocodile", "A flamingo", "A duck", "A chicken", "A sheep", "A cow",
	"A goat", "A pig", "A horse", "A dinosaur", "A dragon", "A snail",
	"An octopus", "A whale", "A shark", "A dolphin", "A hedgehog", "A crab",
	"A jellyfish", "A seal", "A kangaroo", "A peacock", "A bee", "A llama",
	"A seahorse", "A lobster", "A bat", "A walrus", "A wolf",
}

var sketchAnimalMotifs = []string{
	"wearing a tall top hat", "balancing three apples", "holding a broken umbrella",
	"playing a tiny piano", "riding a skateboard", "reading a bedtime book",
	"carrying an enormous spoon", "flying a striped kite", "holding a lantern",
	"baking a birthday cake", "painting a giant flower", "pulling a toy wagon",
	"riding a scooter", "building a snowman", "wearing a striped scarf",
	"taking a photograph", "juggling three oranges", "playing a trumpet",
	"carrying a suitcase", "blowing bubbles", "wearing a crown of flowers",
	"watering a little plant", "opening a treasure chest", "holding a paper boat",
	"pushing a shopping cart", "playing the drums", "riding a bicycle",
	"carrying a tower of books", "eating a slice of pizza", "sipping tea",
	"climbing a ladder", "pulling a big balloon", "wearing swimming goggles",
	"fishing with an umbrella", "playing chess", "sweeping with a broom",
	"holding a giant key", "building a sandcastle", "making a blanket fort",
	"wearing roller skates", "pushing a wheelbarrow", "carrying two ice creams",
}

var sketchMagicSubjects = []string{
	"A teapot", "A toaster", "A mushroom", "A moon", "A star", "A pumpkin",
	"A cactus", "A sunflower", "A pencil", "A paintbrush", "A marshmallow",
	"A cupcake", "A bread loaf", "A clock", "A book", "A light bulb", "A lantern",
	"A watering can", "A pillow", "A sock", "A jelly bean", "A snowball",
	"A chess pawn", "A rubber duck", "A camera", "A balloon", "An umbrella",
	"A shopping bag", "A kettle", "A cookie",
}

var sketchMagicMotifs = []string{
	"with tiny legs wearing hiking boots", "with a face carrying a backpack",
	"with arms holding a cup of tea", "with eyes wearing a little crown",
	"with a face riding a bicycle", "with wings carrying a letter",
	"with feet standing on a skateboard", "with hands painting a picture",
	"with a face reading a book", "with arms playing a guitar",
	"with a face sleeping on a pillow", "with feet kicking a football",
	"with hands holding a giant flower", "with a face wearing glasses",
	"with arms juggling three balls", "with a face eating popcorn",
	"with tiny legs pulling a wagon", "with eyes looking through binoculars",
	"with hands flying a kite", "with wings above a mountain",
	"with feet climbing a ladder", "with a face blowing bubbles",
	"with arms holding an open umbrella", "with a face driving a toy train",
}

var sketchSceneSubjects = []string{
	"A little castle", "A treehouse", "A beach hut", "A tiny boat", "A toy train",
	"A red barn", "A mountain cabin", "A small windmill", "A lighthouse",
	"A bakery", "A little library", "A glass greenhouse", "A picnic blanket",
	"A camping tent", "A little bus", "A rocking chair", "A bookshelf",
	"A garden pond", "A toy rocket", "A tiny submarine", "A tall tower",
	"A small bridge", "A village fountain", "A wooden birdhouse",
}

var sketchSceneMotifs = []string{
	"under a sky full of balloons", "beside three enormous mushrooms",
	"under a crescent moon", "surrounded by tiny stars", "beside a giant flower",
	"with a dragon flying overhead", "with a little flag on a pole",
	"beside a rabbit holding a lantern", "with a penguin carrying a suitcase",
	"beside a giant teacup", "under a rainbow", "with a pirate treasure chest nearby",
	"with a family of ducks walking past", "beside a pile of books",
	"next to two tall sunflowers", "with a spiral cloud above it",
	"with a cat asleep nearby", "beside a giant strawberry",
	"with a little robot waving nearby", "beside a moon-shaped balloon",
	"with a fox carrying a picnic basket", "under a cloud raining tiny stars",
}

var sketchPairSubjects = []string{
	"A fox and a rabbit", "A bear and a penguin", "A cat and a dog",
	"A turtle and a snail", "A robot and an owl", "A frog and a mouse",
	"A panda and a raccoon", "A dinosaur and a tiny bird", "A goat and a sheep",
	"A cow and a horse", "A shark and an octopus", "A whale and a crab",
	"A giraffe and an elephant", "A dragon and a squirrel", "A monkey and a zebra",
	"A cactus and a sunflower with faces", "A penguin and a flamingo",
	"A chicken and a duck", "A bat and a hedgehog", "A seal and a dolphin",
	"A tiny ghost and a robot", "A walrus and a bee", "A koala and a kangaroo",
	"A lion and a llama",
}

var sketchPairMotifs = []string{
	"sharing one umbrella", "playing a game of chess", "carrying a giant cake together",
	"building a tower of blocks", "riding a bicycle built for two",
	"making pancakes", "playing a matching pair of drums", "rowing a little boat",
	"flying a giant kite", "opening a treasure chest", "reading the same book",
	"making a sandcastle", "painting a giant flower", "sharing two ice creams",
	"holding opposite ends of a rope", "pulling a wagon together",
	"wearing matching silly hats", "having tea at a little table",
}

var sketchHandmadePrompts = []string{
	"A mailbox with a flag and a heart-shaped letter",
	"A pizza slice with little boots delivering a package",
	"A train of three carts carrying blocks",
	"A snowman using a carrot as a microphone",
	"A pencil drawing a picture of itself",
	"A rocket with a tiny plant growing inside",
	"A moon in a rocking chair reading a book",
	"A cup of tea with a toy sailboat inside",
	"A little robot repairing a broken kite",
	"A fish wearing a snorkel and carrying a bag",
	"A cloud hanging socks on a washing line",
	"A garden snail carrying a little garden on its shell",
	"A statue wearing an enormous scarf",
	"A castle with a slide instead of a staircase",
	"A tiny bus towing a paper boat",
	"A lighthouse wearing a wizard hat",
	"A birdhouse hanging from a giant balloon",
	"A stack of pancakes wearing a bow tie",
	"A clock with a sleepy face and a pillow",
	"A mountain with a little staircase to the top",
	"A teacup containing a tiny garden",
	"A tree shaped like a giant ice cream cone",
	"A bicycle pulling a wagon full of flowers",
	"A bookshelf with a toy rocket on the top shelf",
	"A turtle carrying a mushroom house",
	"A snowman balancing a pile of gifts",
	"A tiny house on top of a sleeping bear",
	"A crab carrying an umbrella twice its size",
	"A ladder leaning against the crescent moon",
	"A pair of boots with a cactus growing inside",
	"A watering can pouring stars onto a tiny tree",
	"A bird sitting on a huge camera",
	"A suitcase with a plant pot peeking out",
	"A tiny sheep wrapped in a blanket like a burrito",
	"A fruit basket tied to a floating balloon",
	"A cake with tiny toy cars circling it",
	"A row of three boats with different flags",
	"A paper airplane carrying a little note",
	"A frog wearing a donut as a necklace",
	"A ghost wearing a flowerpot as a helmet",
	"A castle with a giant key in the front door",
	"A piano with flowers instead of music notes",
	"A whale with a little island on its back",
	"A beach hut with a ladder to its roof",
	"A rabbit wearing a giant teacup as a hat",
	"A crab playing a tiny drum beside the sea",
	"A turtle holding a tiny umbrella in the rain",
	"A lantern containing a miniature moon",
	"A train with flowers growing from its carriages",
	"A stack of books with a little ladder on the side",
	"A hot-air balloon shaped like a teapot",
	"A treehouse with a rope bridge to another tree",
	"A tiny robot pouring tea into three cups",
	"A dinosaur asleep beside a stack of pancakes",
	"A peacock wearing a scarf and carrying a tiny bag",
	"A mushroom with a little wooden door and round window",
	"A penguin carrying a picnic basket in a snowstorm",
	"A snail watching a toy rocket take off",
	"A rabbit selling flowers from a tiny wagon",
	"A tiny boat floating in a puddle under an umbrella",
	"A pirate hat sitting on top of a giant pumpkin",
	"A cactus with a little bird nesting on top",
	"A hedgehog holding a birthday candle",
	"A little greenhouse with a moon-shaped window",
	"A pencil case overflowing with paintbrushes",
	"A duck in a paper crown sitting on a toy throne",
	"A fox asleep on a stack of cushions",
	"A pair of glasses resting on a tiny snowman",
	"A squirrel riding inside a toy train carriage",
	"A cat on a ladder reaching for the moon",
	"A teapot pouring a waterfall into a pond",
	"A lighthouse with a rainbow over the roof",
}

var sketchPromptPool = makeSketchPromptPool()

func makeSketchPromptPool() [5][]sketchPromptCard {
	var pool [5][]sketchPromptCard
	seen := map[string]bool{}
	add := func(family int, text, subject, motif string) {
		key := strings.ToLower(strings.Join(strings.Fields(text), " "))
		if seen[key] {
			return
		}
		seen[key] = true
		pool[family] = append(pool[family], sketchPromptCard{text, subject, motif, family})
	}
	addCompositions := func(family int, subjects, motifs []string) {
		for _, subject := range subjects {
			// Remove the article for cross-family subject diversity.
			key := strings.ToLower(strings.Join(strings.Fields(subject)[1:], " "))
			for _, motif := range motifs {
				add(family, subject+" "+motif, key, motif)
			}
		}
	}
	// The existing curated prompts remain available; insert them first to
	// deduplicate exact text matches against generated combinations.
	for _, text := range append(append([]string(nil), sketchPrompts...), sketchHandmadePrompts...) {
		fields := strings.Fields(text)
		add(4, text, strings.ToLower(fields[1]), strings.Join(fields[2:], " "))
	}
	addCompositions(0, sketchAnimalSubjects, sketchAnimalMotifs)
	addCompositions(1, sketchMagicSubjects, sketchMagicMotifs)
	addCompositions(2, sketchSceneSubjects, sketchSceneMotifs)
	addCompositions(3, sketchPairSubjects, sketchPairMotifs)
	return pool
}

// Every match uses all available families in random order. The subject and
// motif sets also avoid repeating the same character or action within one
// match, even when different exact prompts would otherwise qualify. Nothing
// changes the original privacy model: only the assigned prompt is projected.
func selectSketchPrompts(rng *rand.Rand, count int) []string {
	chosen := make([]string, 0, count)
	usedSubject, usedMotif, usedText := map[string]bool{}, map[string]bool{}, map[string]bool{}
	families := rng.Perm(len(sketchPromptPool))
	for len(chosen) < count {
		family := families[len(chosen)%len(families)]
		cards := sketchPromptPool[family]
		start := rng.Intn(len(cards))
		found := -1
		for j := 0; j < len(cards); j++ {
			index := (start + j) % len(cards)
			card := cards[index]
			if !usedSubject[card.subject] && !usedMotif[card.motif] && !usedText[card.text] {
				found = index
				break
			}
		}
		// The match takes at most 16 prompts, far fewer than the number of
		// distinct subjects and motifs available. This defensive fallback
		// still guarantees exact uniqueness if a future configuration grows.
		if found < 0 {
			for j := 0; j < len(cards); j++ {
				index := (start + j) % len(cards)
				if !usedText[cards[index].text] {
					found = index
					break
				}
			}
		}
		if found < 0 {
			break
		}
		card := cards[found]
		chosen = append(chosen, card.text)
		usedSubject[card.subject], usedMotif[card.motif], usedText[card.text] = true, true, true
	}
	return chosen
}
