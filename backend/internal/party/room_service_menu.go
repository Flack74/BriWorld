package party

// Curated dishes rather than arbitrary ingredient pairs. Ingredient names
// correspond to the existing illustrated pantry icons. No duplicate unordered
// recipes; every dish is distinct and can appear only once per match.
type serviceRecipe struct {
	Name        string
	Ingredients []string
}

var servicePairMenu = []serviceRecipe{
	{"Tomato toast", []string{"tomato", "bread"}},
	{"Grilled cheese", []string{"cheese", "bread"}},
	{"Egg toast", []string{"egg", "bread"}},
	{"Mushroom toast", []string{"mushroom", "bread"}},
	{"Avocado toast", []string{"avocado", "bread"}},
	{"Spinach toast", []string{"spinach", "bread"}},
	{"Tomato caprese", []string{"tomato", "cheese"}},
	{"Garden salad", []string{"tomato", "spinach"}},
	{"Pepper salad", []string{"pepper", "spinach"}},
	{"Carrot salad", []string{"carrot", "spinach"}},
	{"Avocado salad", []string{"avocado", "spinach"}},
	{"Cheese omelette", []string{"cheese", "egg"}},
	{"Mushroom omelette", []string{"mushroom", "egg"}},
	{"Spinach omelette", []string{"spinach", "egg"}},
	{"Pepper omelette", []string{"pepper", "egg"}},
	{"Tomato scramble", []string{"tomato", "egg"}},
	{"Egg fried rice", []string{"egg", "rice"}},
	{"Mushroom rice", []string{"mushroom", "rice"}},
	{"Pepper rice", []string{"pepper", "rice"}},
	{"Carrot rice", []string{"carrot", "rice"}},
	{"Tomato rice", []string{"tomato", "rice"}},
	{"Green rice bowl", []string{"avocado", "rice"}},
	{"Fruit cup", []string{"apple", "berry"}},
	{"Apple toast", []string{"apple", "bread"}},
	{"Berry toast", []string{"berry", "bread"}},
	{"Cheese and apple bites", []string{"cheese", "apple"}},
	{"Garden snack", []string{"carrot", "pepper"}},
	{"Mushroom medley", []string{"mushroom", "spinach"}},
	{"Avocado pico", []string{"avocado", "tomato"}},
	{"Cheesy peppers", []string{"cheese", "pepper"}},
	{"Apple slaw", []string{"apple", "carrot"}},
	{"Avocado egg bites", []string{"avocado", "egg"}},
}

var serviceTripleMenu = []serviceRecipe{
	{"Sunrise toast", []string{"bread", "egg", "tomato"}},
	{"Forest toast", []string{"bread", "mushroom", "cheese"}},
	{"Garden sandwich", []string{"bread", "avocado", "spinach"}},
	{"Pepper melt", []string{"bread", "pepper", "cheese"}},
	{"Breakfast club", []string{"bread", "egg", "cheese"}},
	{"Tomato melt", []string{"bread", "tomato", "cheese"}},
	{"Farmhouse scramble", []string{"egg", "mushroom", "spinach"}},
	{"Pepper and carrot frittata", []string{"egg", "pepper", "carrot"}},
	{"Garden omelette", []string{"egg", "tomato", "spinach"}},
	{"Forest omelette", []string{"egg", "mushroom", "cheese"}},
	{"Harvest omelette", []string{"egg", "carrot", "cheese"}},
	{"Avocado breakfast bowl", []string{"egg", "avocado", "rice"}},
	{"Golden fried rice", []string{"rice", "egg", "carrot"}},
	{"Market fried rice", []string{"rice", "egg", "pepper"}},
	{"Forest rice bowl", []string{"rice", "mushroom", "spinach"}},
	{"Tomato rice bowl", []string{"rice", "tomato", "pepper"}},
	{"Crunch bowl", []string{"rice", "carrot", "pepper"}},
	{"Green rice bowl deluxe", []string{"rice", "avocado", "spinach"}},
	{"Avocado tomato bowl", []string{"rice", "avocado", "tomato"}},
	{"Cheesy rice bake", []string{"rice", "mushroom", "cheese"}},
	{"Rainbow salad", []string{"tomato", "pepper", "spinach"}},
	{"Avocado garden salad", []string{"avocado", "tomato", "spinach"}},
	{"Harvest slaw", []string{"apple", "carrot", "spinach"}},
	{"Cheese garden salad", []string{"cheese", "tomato", "spinach"}},
	{"Pepper avocado salad", []string{"pepper", "avocado", "tomato"}},
	{"Forest salad", []string{"mushroom", "spinach", "carrot"}},
	{"Apple berry toast", []string{"apple", "berry", "bread"}},
	{"Fruit and cheese plate", []string{"apple", "berry", "cheese"}},
	{"Berry garden salad", []string{"berry", "apple", "spinach"}},
	{"Apple cheese toast", []string{"bread", "apple", "cheese"}},
	{"Carrot pepper toast", []string{"bread", "pepper", "carrot"}},
	{"Avocado melt", []string{"bread", "avocado", "cheese"}},
}

type serviceWave struct {
	Name, Detail     string
	Portions, Decoys int
}

// One gentle introduction, one mixed delivery route, one bigger order, and a
// more crowded finale. The selected rotating theme is part of each seeded run.
var serviceOpeningWaves = []serviceWave{
	{"Breakfast bell", "Two portions · a gentle warm-up with one pantry extra.", 2, 1},
	{"Morning market", "Two portions · a fresh round with one pantry extra.", 2, 1},
	{"Sunrise café", "Two portions · warm up by calling your order.", 2, 1},
	{"First seating", "Two portions · learn the pantry and delivery rhythm.", 2, 1},
}
var serviceMidWaves = []serviceWave{
	{"Market mix-up", "Two portions · shifted delivery routes and two pantry extras.", 2, 2},
	{"Picnic rush", "Two portions · two tempting extras. Coordinate before sending.", 2, 2},
	{"Brunch bustle", "Two portions · busier pantry, same exact ticket.", 2, 2},
	{"Lunch crowd", "Two portions · new routes and extra ingredients to sort.", 2, 2},
}
var serviceDinnerWaves = []serviceWave{
	{"Supper special", "Three portions · a bigger order with one pantry extra.", 3, 1},
	{"Chef's table", "Three portions · ask your teammates for the entire ticket.", 3, 1},
	{"Garden supper", "Three portions · extra coordination for the larger order.", 3, 1},
	{"Festival feast", "Three portions · keep some pantry stock back.", 3, 1},
}
var serviceFinalWaves = []serviceWave{
	{"Grand banquet", "Three portions · two pantry extras in the final rush.", 3, 2},
	{"Midnight café", "Three portions · busy stations and two pantry extras.", 3, 2},
	{"Closing-time chaos", "Three portions · two extras; finish with a perfect plate.", 3, 2},
	{"Firefly festival", "Three portions · the busiest round of the evening.", 3, 2},
}
