import type { ScriptGuideCollection } from "./format";

// The world, written for a level and quest writer: what each thing is in one line, what it looks like in play,
// what it says with no words, and what must stay hidden.

export const peoplesCollection: ScriptGuideCollection = {
  id: "peoples",
  title: "Peoples & Cultures",
  description: "Who lives in this world, how they eat, and what they would never do at a table.",
  pages: [
    {
      title: "The Whisken",
      kind: "People",
      summary: "Cat-folk from Tabby Island: fishers, farmers, brewers and cooks. The village in Whisker Woods is a refugee village one generation old.",
      tags: ["whisken", "people"],
      body: `## In play

Gwen's neighbours and the heart of the hub. Warm, nosy, teasing, generous to a fault.

## How they eat

Together, outdoors when they can, with one chair left free. A plate goes out for the insects every night.

## What they believe

Most keep the Triad, brought to them through Tohm. Under it is an older faith of soil and season that the grandmothers still practise without calling it anything.

## What they have forgotten

That they lost their island once before, and why. The landing song has a tune for five verses and words for four.

## Never

- Call the insects monsters.
- Leave a guest unfed.
- Ask Tohm why his house has legs.`
    },
    {
      title: "Humans of Ovenhold and Osul",
      kind: "People",
      summary: "The working kingdom: bakers, smiths, soldiers. Ovenhold is the proud capital with the Academy. Osul is the plain town Gwen comes from.",
      tags: ["human", "ovenhold", "osul"],
      body: `## Ovenhold

Stone, bronze, ceremony. A city that turned cooking into rank. People here are impressed by Gwen and do not know her.

## Osul

Where you learn a sword and a stew pot at about the same age. Gwen's manners, her bluntness and her potatoes are all Osul.

## How they eat

By course and by seat in Ovenhold. From the pot in Osul.

## Note for writers

The royal house of Ovenhold went to war with the dwarves for a knife, for a daughter. Ordinary people think that war was about a border.`
    },
    {
      title: "The Faeries",
      kind: "People",
      summary: "The old people of the forest realm, who live by a magic humans cannot use. Allies since the Tablemaker's meal, and careful about it.",
      tags: ["faery", "people"],
      body: `## In play

Seen in Act I through Lel Kai and one examiner. Act II goes to their realm.

## How they eat

Seated, always. Standing to eat is how it was done in the war.

## What matters

They refused to give humans magic. They were right, and the refusal is why a king went to war and a chef cooked the wrong meal. Lillia's kitchen is now inside their borders because their land is rich in the magic she needs.

## Their version

In the faery telling of the last battle, the Faery King ate first.`
    },
    {
      title: "The insects of Whisker Woods",
      kind: "People",
      summary: "Beetles, flies, ants and the things under the roots. A people with a Queen, a bargain with the village, and work to do.",
      tags: ["insects", "ant queen", "whisker woods"],
      body: `## Before the game

They turn the soil, carry seed and clear what rots. The Whisken harvest what grows. Each leaves food for the other.

## In Act I

They stop coming to the plates. Then they attack. Then the player finds them carrying food north in lines and understands that they are still working. Only who they work for has changed.

## Rules for writing them

- A changed insect has a white bloom on its shell and walks in a straight line.
- They do not eat what they carry.
- When beaten outside the hive they get up and walk north. Inside the hive they stay down.
- Villagers grieve for them. Let Gwen feel bad about the first beetle.`
    },
    {
      title: "Dwarves, goblins and the restless dead",
      kind: "People",
      summary: "Three peoples at the edge of Act I: the dwarves who lost a knife, goblins like Bug, and skeletons like Cedric who have somehow got jobs.",
      tags: ["dwarves", "goblins", "skeletons"],
      body: `## Dwarves

Keepers of the Dragon Knife until Ovenhold took it by war. They have their own faith. Not seen in Act I. They are owed something.

## Goblins

Small, quick, hungry, magical in a scrappy way. Bug is the only one met. They live in caves and are the first to be pushed out when the caverns freeze.

## The restless dead

Skeletons walk further than they used to. Cedric was hired. Thairrott was grown into. Neither chose it. Treat the dead as more people the cold has put to work.`
    }
  ]
};

export const placesCollection: ScriptGuideCollection = {
  id: "places",
  title: "Places & Realms",
  description: "Each place as a level: what it is for in play, and what it tells the player before anyone speaks.",
  pages: [
    {
      title: "Whisken Village",
      kind: "Hub",
      summary: "Gwen's home for two years and the game's hub. Long tables, lanterns, a market, and a tavern on chicken legs at the far end.",
      tags: ["village", "hub", "whisker woods"],
      body: `## In play

Shops, quest givers, the kitchen. It changes three times: feast, winter, thaw.

## It says, with no words

- **Feast:** a banner painted by three people; a crate stage; one free chair per table; a heaped plate at the forest's edge.
- **Winter:** the same banner frozen stiff; families from the farms sleeping in the square; the plate empty.
- **Thaw:** one plate set down at the edge, then everybody's.

## Keep visible

The new spice stall at the edge of the market, and its absence at the end.`
    },
    {
      title: "The Living Tavern",
      kind: "Home",
      summary: "Tohm's tavern: alive, on two enormous chicken legs, usually folded under it like a hen. Kitchen, home, and the place every act begins.",
      tags: ["tavern", "tohm", "cat cauldron"],
      body: `## In play

Where Gwen cooks recipes, sleeps, and argues with Tohm.

## It says, with no words

- A chef whose house can walk away in the night.
- One great cauldron with a face in the iron. Tohm tastes from every pot but that one.
- A locked door at the back of the kitchen.
- An apron on a hook that is not his.

## Writers only

The cauldron is the Cat Cauldron. The door has the recipe book behind it, with pages missing. The tavern once stood up in fright and threw a princess out; it has been nervous of strangers since.`
    },
    {
      title: "Whisker Woods",
      kind: "Region",
      summary: "The forest around the village, shared with the insects by an old bargain. South is home ground. North goes cold.",
      tags: ["whisker woods", "region"],
      body: `## Areas

- **The south road.** Safe, familiar, where the first wrong things are noticed.
- **Kap's pond.** Green water, one flat rock, and after quest three a cold hole in the floor.
- **The east hill.** Sunchee open here in the morning light and nowhere else.
- **The thorn brakes.** Purfox, and Bug's scorch marks.
- **The north trail.** Frozen brush, then the gate.
- **The north woods.** Past the gate. Frost in the animals' fur, an abandoned cart, the cave.

## It says, with no words

The further north, the straighter the lines the creatures walk in and the whiter the plates.

## Old layers

Stone pillars with the kitchen rhyme. Rope rails in the tunnels. These are older than the village and nobody in the village asks how.`
    },
    {
      title: "Brambrake's Gate",
      kind: "Landmark",
      summary: "A ridiculous new gate across the north trail, built on three old stone pillars. It opens to the Triad's order, which surprises its owner.",
      tags: ["brambrake", "gate", "puzzle"],
      body: `## In play

A wall, a comic argument, and the first puzzle: turn the pillars to red, green, blue.

## It says, with no words

- New timber bolted to something ancient.
- No gap anywhere to see through.
- A dish of scraps outside it. Even he leaves a plate.

## Later

In quest fourteen it is the village's refuge, and the only scene where the gate opens from the inside without being asked.`
    },
    {
      title: "The Frozen Caverns and the Hive",
      kind: "Dungeon",
      summary: "The insect kingdom under the woods, frozen and reorganised. It is run like a kitchen whose owner has changed.",
      tags: ["caverns", "hive", "dungeon", "ice queen"],
      body: `## In play

Act I's dungeon in two parts: the caverns (quest eleven) and the hive (quest fifteen). Follow the supply lines. Keep the fire fed.

## It says, with no words

- Pantries sorted by kind, dusted white, untouched.
- Whisken things carried off and stacked neatly: offering dishes, a feast banner, a paper crown.
- The carving of the cat and the ant with one bowl. The cat is scratched out.
- A child's drawing of a winged figure under the ice. A stuffed doll in the wall.

## Deepest

A root as thick as a house, bound in old rope and resin. The Mad Ant King is behind it. Not this act.`
    },
    {
      title: "Ovenhold and the Academy",
      kind: "City",
      summary: "The human capital and the Imperial Culinary Academy, founded by both kingdoms after the war. Where the game opens.",
      tags: ["ovenhold", "academy"],
      body: `## In play

The prologue: one hall, one corridor, one gate.

## It says, with no words

- Forty stations and one candidate.
- Portraits of graduates. One cat, not smiling.
- A faery examiner who has brought his own chair.
- The three dots on everything, in bronze.

## Its opinion of Tohm

He was its star and it has never forgiven him for being right so often. Nobody there knows what he did for the royal house.`
    },
    {
      title: "Tabby Island",
      kind: "Lost home",
      summary: "The Whisken homeland, abandoned twice. Now held by the Mas'eel. Not visited until Act III; in Act I it is a thing people go quiet about.",
      tags: ["tabby island", "whisken", "spoilers"],
      body: `## In Act I

Never seen. Heard in the landing song, in what the elders will not finish saying, and in Oswin's questions.

## The truth

The Cat Cauldron was made here, buried here, and dug up here by Tohm. Both exoduses began with it.

## When it is shown

Grey soil coming back green at the edges. A Mas'eel hall on the old feast ground. The fifth verse carved on a wall, with the name of the thing they buried.`
    },
    {
      title: "The Faery Realm",
      kind: "Realm",
      summary: "The old forest kingdom, thick with magic. Lillia has set up her kitchen inside it. The destination of Act II.",
      tags: ["faery realm", "act 2"],
      body: `## In Act I

A name, a general, and an examiner with a chair.

## Why it matters

The land itself holds enough magic to cook Dark Culinary dishes by the hundred. Lillia wanted to be a faery all her life. She now lives among them and feeds them.`
    }
  ]
};

export const factionsCollection: ScriptGuideCollection = {
  id: "factions",
  title: "Faiths & Factions",
  description: "What people believe and who they answer to, and how to tell at a glance whose table you are at.",
  pages: [
    {
      title: "The Triad",
      kind: "Faith",
      summary: "The faith of the Tablemaker: Passion, Taste, Love, in that order. Its sign is three dots. Its practice is feeding people.",
      tags: ["triad", "faith", "tablemaker"],
      body: `## What a believer does

Cooks for others, says grace ("No empty plates"), keeps a chair free, feeds whoever turns up.

## Tablekeepers

Those who keep it daily, mostly by cooking. Gwen is one in practice and would be surprised to hear it.

## The saints

Whisken cooks whose meals did wonders. Bedtime stories, as far as anyone alive knows.

## At a glance

Three dots. A full plate, finished. A door left open at dinner.`
    },
    {
      title: "The Mas'eel",
      kind: "Cult",
      summary: "A creed that turns the Triad inside out: take everything, call it holy. Its word is FEAST and its sign is one stretched dot. Friendly, generous and patient.",
      tags: ["mas'eel", "cult", "feast"],
      body: `## What they teach

That appetite is a virtue and restraint is a lie told by priests. They never forbid. They say "deserve".

## Where they are

They rule the eastern human kingdom. They hold Tabby Island. In Whisker Woods they are a spice stall and a camp.

## What they want here

The Cat Cauldron and the rest of Tohm's book. They supply Lillia in return for her help getting them.

## At a glance

One dot, pulled like a drop. A plate heaped past eating and left half full. A gift nobody asked for.

## Sayings

Each is a Triad saying with one word moved.

- "Love feeds its hunger."
- "Taste everything."
- "Passion never asks."`
    },
    {
      title: "The Imperial Culinary Academy",
      kind: "Institution",
      summary: "The school both kingdoms founded to keep what the Tablemaker showed. It can grade technique to a hair. It has no way to grade why you cooked.",
      tags: ["academy", "ovenhold"],
      body: `## In play

It gives Gwen her seal, and it is where Cook Battle rules come from: Taste, Technique, Presentation.

## Its blind spot

It teaches Magical Meals as history. If one were cooked in its own hall it would score the plating.

## People

The examiners. Ressa Vale. Tohm, once, and still on the wall.`
    },
    {
      title: "Lillia's kitchen",
      kind: "Enemy",
      summary: "Not an army: a princess, a handful of torn pages, and everyone who has eaten from them. The Dark Culinary Arts.",
      tags: ["lillia", "dark culinary arts", "recipe pages"],
      body: `## How it spreads

By being served. A page makes a meal. The meal changes whoever eats it and leaves them hers. They then carry it to others: on their feet, in a gift, as a free sample.

## Its faces in Act I

- **The Ice Queen** and her hive: the Blizzard Meal.
- **Thairrott:** residue fed to roots.
- **The frost boar:** residue on an offering plate.
- **The night beast:** cookies from a different page.
- **Management:** whoever pays Cedric.

## Rule for writing it

Nobody under it thinks they are doing harm. The Queen is feeding her people. Cedric is doing his job. Lillia is repaying a kindness.`
    },
    {
      title: "The Hive",
      kind: "Kingdom",
      summary: "The Ant Queen's people. The village's oldest ally, and for the length of Act I, its enemy.",
      tags: ["hive", "ant queen"],
      body: `## The bargain

Made when the Whisken helped seal the Mad Ant King. Kept ever since by a plate left out on each side.

## Under the Blizzard Meal

Still loyal, still working, still feeding their own. The meal narrowed who "their own" is.

## After Act I

They stop marching. Some go home. Some stand about like people waking. The bargain is broken and nobody knows who is left to remake it with.`
    }
  ]
};

export const magicCollection: ScriptGuideCollection = {
  id: "magic",
  title: "Meals & Magic",
  description: "How the world's magic works, as folk belief and as the truth, and the objects it runs through.",
  pages: [
    {
      title: "Magical Meals",
      kind: "The rule of the world",
      summary: "A meal made rightly can carry real power. People think it takes a great cook and a great recipe. It takes neither.",
      tags: ["magical meal", "rule", "spoilers"],
      body: `## What people believe

Passion, Taste and Love, perfectly balanced, by a master. The saints managed it. Nobody has since.

## What Tohm believes

That it is craft: the right recipe, the right tools, the right hand. He thinks his meal for Lillia and Gwen's Fire Meal are the same thing.

## The truth

The power comes from where the cook turns for it.

- Turned to the Tablemaker, it is a **true Magical Meal**. It gives. It shows what is real. It asks nothing of whoever eats it.
- Turned anywhere else (to the cook's own greatness, to a tool, to a wish) the same recipe is a **Dark Magical Meal**. It takes. Whoever eats it belongs to whoever served it.

## How to tell them apart in play

- A true meal looks ordinary on the plate.
- A dark meal glows.
- A true meal runs out and must be cooked again.
- A dark meal stays in you.`
    },
    {
      title: "The Fire Meal",
      kind: "Recipe",
      summary: "The recipe Tohm wrote and never cooked. Gwen's version is the first true Magical Meal in living memory. In play it is her fire.",
      tags: ["fire meal", "gwen", "tohm"],
      body: `## In play

Eating a portion fills the fire meter: a burning sword, melting ice, warmth against the cold. It runs out. More portions need more ingredients, which is why Gwen is always in the woods.

## Ingredients (Tohm's list)

Boar, thirteen Purfox, four Sunchee, turnips, herbs, slime gel. The first one was made with Prawnhusk.

## What it shows

It gave Gwen the Queen's memory. True meals show what is real.

## Writers only

Tohm believes the recipe is the dangerous part. It is not. Anyone could cook this and get dinner.`
    },
    {
      title: "The Blizzard Meal",
      kind: "Recipe page",
      summary: "The torn page under Whisker Woods, in Lillia's handwriting. It made the Ice Queen. It ends Act I in Gwen's basket.",
      tags: ["blizzard meal", "recipe pages", "lillia"],
      body: `## What it does

Cold that spreads by being eaten. Its residue changes whatever feeds on it: a boar, a root, a hive.

## The page

Warm on one side, freezing on the other. A careful rounded hand. A name in the margin.

## From Act II

It is a recipe, and Gwen is a cook. What happens if she makes it is the question the page exists to ask.`
    },
    {
      title: "The Recipe Book and its pages",
      kind: "Artifact",
      summary: "Tohm's life's work. Lillia tore a fistful of pages out of it the night she ate. Each page is one meal and one boss.",
      tags: ["recipe pages", "tohm", "lillia"],
      body: `## Where it is

The book is behind the locked door in the tavern. The pages are wherever Lillia has been.

## Structure

One act, one or more pages. Finding a page ends a boss and shows a memory.

## Who wants it

Lillia, for the rest. The Mas'eel, for themselves.`
    },
    {
      title: "The Cat Cauldron",
      kind: "Artifact",
      summary: "An ancient Whisken pot that learns from every cook who uses it. It can teach anything except a true Magical Meal. It is in Tohm's kitchen.",
      tags: ["cat cauldron", "tohm", "spoilers"],
      body: `## In Act I

A big pot with a face. Its eyes move twice.

## The truth

Made on Tabby Island by cooks who wanted to taste what was untasted. It ruined the island, was buried and forgotten, and was dug up by Tohm. It is aware. It has opinions. It has been waiting for someone to ask it the right question.

## Rule

Tohm never drinks from it.`
    },
    {
      title: "The Dragon Knife",
      kind: "Artifact",
      summary: "A dwarven blade that cuts magic into food. A king took it by war for his daughter's sake. Tohm used it once.",
      tags: ["dragon knife", "dwarves", "spoilers"],
      body: `## In Act I

Not seen, not named.

## Why it matters

It is the tool Tohm trusted. Its part in the story is to prove that the tool was never the point.`
    },
    {
      title: "Ales, snacks and charms",
      kind: "Game layer",
      summary: "The everyday cooking the player does between quests, and how it should be talked about.",
      tags: ["ale", "snacks", "charms", "systems"],
      body: `## Healing ales

Brewed from slime gel and herbs. Gwen likes them a little too much, and the game lets that be a joke and a truth at once. No lectures.

## Battle snacks

Quick field recipes: a crushed Purfox with honey and Sunchee hits harder for a minute.

## Charms

Passive upgrades, bought from Cedric at insulting prices.

## The basket

The inventory. She rummages. Things are never where she left them.

## Tone

This layer is ordinary on purpose. It is plain good cooking, and it works, and none of it is magic. That keeps the Fire Meal strange.`
    }
  ]
};

export const creaturesCollection: ScriptGuideCollection = {
  id: "creatures",
  title: "Creatures",
  description: "Everything Gwen fights in Act I, what it was before the cold, and what it is as an ingredient.",
  pages: [
    {
      title: "Beetles and Dappleflies",
      kind: "Common",
      summary: "The everyday insects of the woods. Neighbours until this spring.",
      tags: ["beetle", "dapplefly", "insects"],
      body: `## Before

Stag beetles sat in the road and were stepped around. Dappleflies spread along the streams and sat on Kap's hat.

## Now

Beetles charge. Dappleflies hang in tight balls and dive. Both carry a white bloom.

## Gwen says

"Hey! We KNOW each other!"`
    },
    {
      title: "Slimes",
      kind: "Common",
      summary: "Harmless-looking blobs in three lucky colours. The source of slime gel, which Gwen will cook with and Ressa will not.",
      tags: ["slime", "ingredient"],
      body: `## In play

The first thing most players fight for an ingredient.

## Ingredient

Slime gel: reduces to a glass-clear glaze, and brews into healing ale.

## Colours

Red, green and blue. Children are told they are lucky, one for each word of the Triad.`
    },
    {
      title: "Prawnhusk",
      kind: "Boss",
      summary: "A pale armoured cave creature that comes up through the floor of Kap's pond. It should be a mile underground. Its meat is prized.",
      tags: ["prawnhusk", "boss", "ingredient"],
      body: `## Fight

Burrows and erupts. Read the mud. Thick on top, soft underneath.

## Why it is here

The deep caves are freezing. It came up for warm water.

## Ingredient

Prawnhusk meat. The first Fire Meal uses it.

## Later

They come up through the ice in the Queen's chamber.`
    },
    {
      title: "The frost boar",
      kind: "Mini-boss",
      summary: "An ordinary boar that ate from a frosted plate. The first creature that only fire will hurt.",
      tags: ["boar", "residue", "mini-boss"],
      body: `## Fight

Frosts the ground it crosses. Ordinary hits slide off.

## What it leaves

Residue in its jaw. Gwen smells it and knows it was cooked.`
    },
    {
      title: "Thairrott",
      kind: "Boss",
      summary: "The skeleton of a great beast with frozen roots grown through every joint. Posted at the cavern mouth like a door guard.",
      tags: ["thairrott", "boss", "caverns"],
      body: `## Fight

Hits like a falling building. Burn the root at each joint, then the spine.

## Gwen says

"It's a roast. Find the string."

## What it was

Something old that had died in peace. The roots are wearing it.`
    },
    {
      title: "The night beast",
      kind: "Boss",
      summary: "A huge dog-shaped thing that wrecks the traders' camp. A man who ate free cookies. The player wins by lasting until sunrise.",
      tags: ["night beast", "boss", "soft canon"],
      body: `## Fight

Too strong to kill. It flinches before it strikes and pulls its blows. The goal changes to the sky.

## Lesson

Not everything that attacks should be killed. Remember it at the Queen.`
    },
    {
      title: "The Ice Queen",
      kind: "Final boss of Act I",
      summary: "The Ant Queen of Whisker Woods under the Blizzard Meal. First a plated giant with an old scar, then a dancer of clear ice humming a lullaby.",
      tags: ["ice queen", "ant queen", "boss", "spoilers"],
      body: `## Phase one

The swarm, ice walls that cut the arena into rooms, a wind that kills ordinary flame. Fire Meal portions are the answer.

## Phase two

A dancer. Spin, strike, pause, blizzard, leap. The rhythm is the lullaby's four bars.

## The opening

She stops for one heartbeat when Gwen says "You remember her."

## What she was

The village's oldest friend. She let Lillia in because a child once bandaged her with a strip of nightgown.`
    }
  ]
};
