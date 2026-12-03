import type { ScriptChapter } from "./format";

// The world before the game. Each chapter is told the way people in the world tell it, then lists where the
// player can find it. Nothing here is read to the player in one piece.

export const historyChapters: ScriptChapter[] = [
  {
    id: "gs-history-hungry-years",
    title: "The Hungry Years",
    subtitle: "Legend · The war between Ovenhold and the Faery Realm",
    summary: "Ovenhold and the Faery Realm fought for three hundred years, until nobody alive remembered a full table. Everything the world believes about food starts from how hungry it once was.",
    scope: "history",
    reveal: "Ancient History",
    lore: ["Ovenhold", "Faery Realm", "Three-Hundred-Year War"],
    beats: [
      {
        title: "As it is told",
        scene: `Two peoples shared one land and could not share it.

**Ovenhold** was the kingdom of people who work: farmers, bakers, smiths, anyone with a hearth. The **Faery Realm** was older and prouder, and it lived by the forest and by magic that Ovenhold could not see or use.

Nobody agrees on who struck first. It began as an argument over borders and harvests, and each generation handed it to the next with a new grudge added. Fields were burned so the other side could not eat from them. Roads closed. Forests became places where soldiers hunted soldiers.

The war lasted **three hundred years**. By the end, the worst loss was the habit of feeding a stranger. People ate alone, quickly, with the door shut.`,
        learns: "The world remembers a time when sharing food had stopped. Hospitality here was won back, and people treat it that way."
      },
      {
        title: "Where the player finds it",
        scene: `- **Grace before eating.** Villagers say a short line before any shared meal: "No empty plates." Children say it without knowing why.
- **The closed-door carving.** Old Ovenhold buildings have a door carved shut over the lintel, with a second door carved open beneath it. Before the peace, and after.
- **Burn lines in old trees.** In Whisker Woods a few of the oldest trunks are black on one side only. Momon will tell Gwen which army did it. Oswin will tell her it was the other one.
- **Academy lesson one.** The first thing first-years copy out is the weight of bread a soldier got per day in the last year of the war. It is very small.
- **Faery manners.** Faeries still refuse to eat standing up. It was how you ate in a war camp.`,
        notes: `### How to use it

Never stop the game to explain the war. A player who ignores every sign should still feel it: this is a place where an empty plate on a table is rude and a shut door at dinner is worse.`
      }
    ]
  },
  {
    id: "gs-history-table-in-the-field",
    title: "The Table in the Field",
    subtitle: "Legend · Year 333 · The meal that ended the war",
    summary: "On the day both armies meant to finish each other, a cook walked between them with a table and made one meal. He died making it. Both kings ate, and the war ended.",
    scope: "history",
    reveal: "Ancient History",
    lore: ["The Tablemaker", "Human King", "Faery King", "Ovenhold", "Faery Realm"],
    beats: [
      {
        title: "As it is told",
        scene: `People had been laughing at him for three years. He went from camp to camp saying the world had been made the way a meal is made, and that he was its cook. Soldiers called him **the Tablemaker** as a joke.

In the year **333** both armies gathered on one field for the last battle. The Human King stood at the front of one. The Faery King stood at the front of the other. Between them was empty grass.

The Tablemaker walked into it carrying a table.

He set it down in the middle and began to cook. He did not hurry and he did not look up. Men who watched said it was like watching someone dance who knew every step already.

A light came off the food, and then off him. The armies were frightened, and frightened soldiers attack. Arrows and blades struck him from both sides. He kept cooking. The light grew until nobody could look at it, and then it broke, and he was gone.

The meal was still on the table.

The Human King reached it first. He took one bite and went down on his knees. The Faery King came to kill him and smelled the food, and ate, and knelt beside him.

Then they called their armies forward to eat.`,
        learns: "Why the faith exists, why its symbol is a table, and why a cook is the most honoured person in any town.",
        secret: "What the Tablemaker was is not settled and the game should not settle it: not a prophet, not a saint, not a god in disguise. Characters disagree. Leave it open."
      },
      {
        title: "Where the player finds it",
        scene: `- **The feast-day play.** At the Feast of Full Plates the village children act it out with a crate for the table. The child playing the Human King always overdoes the kneeling.
- **Three dots.** The mark of the faith is three dots in a triangle. It is on door frames, ladles, the Academy seal, Gwen's own knife roll.
- **"He kept cooking."** A thing people say when someone carries on through something hard. Tohm says it about himself and nobody else would.
- **The empty chair.** Whisken tables keep one seat free at a feast. Ask who it is for and you get three answers: the Tablemaker, a stranger, whoever is late.
- **Faery version.** Lel Kai tells it with one difference: in the faery telling, the Faery King ate first. He will not argue about it. He will just tell it his way.`,
        notes: `### How to use it

This is the one story every character knows, so use it to show character. Who tells it reverently, who tells it as a joke, who corrects the details. Gwen knows it the way you know a nursery rhyme and has never thought hard about it. That matters later.`
      }
    ]
  },
  {
    id: "gs-history-triad",
    title: "Love, Taste, Passion",
    subtitle: "Belief · The Triad, Food Essence and the Academy",
    summary: "After the meal, both peoples built one faith around three words and one school to teach it. A meal made rightly can carry real power. Almost nobody alive has seen one that did.",
    scope: "history",
    reveal: "Ancient History",
    lore: ["Triadic Faith", "Food Essence", "The Everfeast", "Imperial Culinary Academy of Ovenhold", "Tablekeepers", "Whisken Saints"],
    beats: [
      {
        title: "What people believe",
        scene: `**The Triad.** Three things make a meal worth eating, in this order: **Passion** (you wanted to make it), **Taste** (you made it well), **Love** (you made it for someone). Take one away and it is only food.

**Food Essence.** When the Tablemaker died, something entered the world's food and stayed. A meal made in keeping with all three can do more than fill you. Legends say it can heal, give strength, show you things, lift you off the ground.

**The Everfeast.** Where he went. A table with every meal on it as it was meant to be. People say "see you at the long table" at funerals.

**Tablekeepers.** Most people keep the faith the way they keep a holiday. A Tablekeeper keeps it every day, mostly by cooking for others and meaning it.

**The Whisken Saints.** The cat-folk tell of cooks whose meals did real wonders. These are bedtime stories. No living cook has made a true **Magical Meal**, and the Academy teaches them as history.`,
        learns: "The rules of the world's magic, as folk belief: three ingredients nobody can measure.",
        secret: "The rule is real. A Magical Meal takes its power from where the cook turns for it. Turned toward the Tablemaker, it is a true Magical Meal. Turned anywhere else, the same recipe becomes a Dark Magical Meal. Tohm does not know this. It is the answer to the whole game."
      },
      {
        title: "Where the player finds it",
        scene: `- **The Academy.** The **Imperial Culinary Academy of Ovenhold** was founded by both kingdoms to keep what the Tablemaker showed. Its graduates wear a seal. Gwen gets hers in the first ten minutes of the game.
- **Order of the words.** Carved everywhere in the same order: *First, Passion. Then, Taste. Lastly, Love.* It is a prayer, a teaching rhyme, and the answer to a puzzle at Brambrake's gate.
- **Three colours.** Red for Passion, green for Taste, blue for Love. Feast ribbons, shrine paint, the three slime colours children are told are lucky.
- **Saint stories.** Every Whisken elder has a favourite. Kap's is the saint whose soup let a drowned boy breathe. Tohm's mother told him the one about the cook who flew.
- **Gwen's habit.** Before she cooks, Gwen mutters a short line her grandmother used. She thinks of it as luck, like knocking on wood.`,
        notes: `### How to use it

The Triad is the game's grading system (Cook Battles score Taste, Technique, Presentation) and its moral system. Keep the two apart. The Academy can measure technique. It cannot measure why you cooked.`,
        draftCall: "The newest General History says Gwen is not yet part of the faith, while older entries call her a devoted Tablekeeper since childhood. This draft keeps both: she is not a believer by her own account, but she has always said her grandmother's kitchen line before cooking. She does not know it is a prayer. If you want her openly devout from the start, change this page and the Fire Meal quest."
      }
    ]
  },
  {
    id: "gs-history-two-exoduses",
    title: "The Island Lost Twice",
    subtitle: "Hidden history · The Whisken, Tabby Island and the Cat Cauldron",
    summary: "The Whisken have fled their island twice and only remember once. Both times the cause was the same cauldron. The second time, it was Tohm who lit it.",
    scope: "history",
    reveal: "Hidden Truth",
    lore: ["Whisken People", "Tabby Island", "Cat Cauldron", "Tohm Kyatt", "Mas'eel Cult", "Lel Kai", "Whisker Woods"],
    beats: [
      {
        title: "What the Whisken remember",
        scene: `The Whisken are cat-folk: farmers, fishers, brewers, cooks. Their home was **Tabby Island**.

In living memory the island sickened. Soil went grey, the fish left, and traders who had settled among them turned out to be something else. The Whisken took to boats. A faery officer named **Lel Kai** sent ships to meet them. A storm of rot off the island scattered the fleet. The boats that landed together came ashore near a forest their oldest songs already had a name for: **Whisker Woods**.

They call this **the Exodus**. They believe it was the first.`,
        learns: "The village in Whisker Woods is a refugee village, one generation old. Everyone over thirty was born somewhere else."
      },
      {
        title: "What actually happened",
        scene: `**Long ago**, Whisken cooks wanted to taste what nobody had tasted. They built the **Cat Cauldron**, a pot that learns from every cook who uses it. It worked. It also drew something up out of the island, and Tabby Island began to rot.

The Whisken fled. Some reached a forest on the mainland and made a friend there (see *The Queen Under the Roots*). When the island healed, they went home. They buried the Cauldron at the island's root, cut it out of every book, and agreed never to speak of it. In three generations nobody knew it had existed.

**Within Tohm's lifetime**, Tohm found the old trail, dug the Cauldron up, and cooked in it. A pulse went through the ground. The rot began again, and far away the **Mas'eel** felt it and knew where to sail.

Tohm took the Cauldron and left in his walking tavern before anyone knew what he had done. The Mas'eel arrived as traders with new spices. Over years they took the village from inside and punished anyone who kept the Triad. Then came the boats.

When Tohm heard, he called in a favour with Lel Kai to send the rescue ships. He has let the village thank him for that ever since.`,
        secret: "Tohm caused the second exodus and is treated as the man who saved them from it. The Cauldron is in his tavern now. He cooks with it daily and has never once drunk from it.",
        changes: "This is the Act III reveal. Before then the player may only find pieces: a gap in the songs, a room in the tavern that stays locked, Oswin's questions."
      },
      {
        title: "Where the player finds it",
        scene: `- **Songs with a missing verse.** The Whisken landing song has four verses and a tune written for five. Lady Kiko hums the fifth and has no words for it.
- **A name older than the village.** Nobody can say who named Whisker Woods. "It was always called that" from people who arrived twenty-five years ago.
- **The tavern has legs.** Tohm's tavern is alive and walks. Villagers find this charming. Nobody asks why a chef needs a home that can leave in the night.
- **The pot Tohm will not drink from.** Tohm tastes everything with a spoon, constantly. Never from the big cauldron. If Gwen offers him a ladle from it, he changes the subject.
- **One distorted dot.** A stranger at the edge of the market wears a pendant: a single dot, pulled like a drop. The Whisken young think it is pretty. The old ones leave the room.`,
        notes: `### How to use it

Every item above must be visible in Act I and mean nothing yet. The player should be able to replay and see all of it.`,
        draftCall: "The earlier writing has the Whisken helping the Ant Queen 'when they first came to these woods', generations ago, but also arriving as refugees in Tohm's lifetime. This draft settles it: the first exodus brought them to Whisker Woods, where they met the Queen; they went home and forgot; the second exodus brought them back to a forest their songs already knew. Change it here if you meant something else."
      }
    ]
  },
  {
    id: "gs-history-queen-under-the-roots",
    title: "The Queen Under the Roots",
    subtitle: "Legend · Whisker Woods and the Feast of Full Plates",
    summary: "The Whisken and the insects of Whisker Woods are old friends. The feast the village loves most is the anniversary of that friendship. Act I is the story of it breaking.",
    scope: "history",
    reveal: "Ancient History",
    lore: ["Ant Queen", "Ant King", "Whisker Woods", "Feast of Full Plates", "Whisken People"],
    beats: [
      {
        title: "As it is told",
        scene: `Under Whisker Woods there was a **Mad Ant King** who ate everything his colony carried home. His own people starved to keep him fed.

When the cat-folk first came to the forest, hungry and lost, the **Ant Queen** came up to meet them. She asked for help, and gave the only thing she had to offer, which was the forest. Whisken and ants fought the King together and sealed him under the deepest root.

The Queen said the woods were theirs to share. The old tellers say she gave the forest its name, because the first Whisken she met had lost half his whiskers in the fight.

The bargain was simple. The insects turn the soil, carry the seed, and clear what rots. The Whisken harvest what grows. Each leaves food out for the other. Once a year the village fills every table until nobody can eat more, and sets a plate on the ground at the forest's edge.

That is the **Feast of Full Plates**.`,
        learns: "Bugs are neighbours here. A swarm attacking a villager is as wrong as a dog turning on its family.",
        secret: "The same Queen is still alive at the start of the game. She is the Act I boss."
      },
      {
        title: "Where the player finds it",
        scene: `- **Plates on the ground.** Every house has a chipped dish by the back step with scraps in it. In the first hour of the game they are full and untouched. Nothing has come to eat.
- **The ant on the banner.** Feast banners show a cat and an ant holding the same bowl.
- **Old tunnels with handrails.** Near the village, some insect tunnels have steps cut to Whisken size and rope rails rotted through. People used to visit.
- **Kap's line.** "Something's frightened them." It is the first thing a Whisken thinks. It would not occur to them that the bugs were told to.
- **The sealed root.** Deep in the caverns, a root as thick as a house is bound with old Whisken rope and insect resin. Something is still behind it. Not this act.`,
        notes: `### How to use it

Play the first hour as a mystery about neighbours behaving strangely. Do not let any villager say "monsters". They say "the beetles", "the flies", "her lot".`
      }
    ]
  },
  {
    id: "gs-history-word-feast",
    title: "The Merchant and the Word FEAST",
    subtitle: "Hidden history · How the Mas'eel began",
    summary: "A failed salesman climbed down a hole and met something with wings that told him what he wanted to hear. He came back up with a religion to sell. It teaches that wanting more is holy.",
    scope: "history",
    reveal: "Hidden Truth",
    lore: ["Mas'eel Cult", "FEAST", "Triadic Faith", "Leirbag"],
    beats: [
      {
        title: "What happened",
        scene: `He sold cloth, cheap rings and tonics, and what he really sold was stories about them. A dull stone was a pilgrim's blessing if the buyer looked devout. He learned early that people pay for what they want a thing to mean.

Then his luck ran out: a broken wheel, spoiled spice, a thief. He watched pilgrims get fed for free because of the emblem round their necks, and understood that a man who is believed does not need to sell.

Lost off the road one evening, he found a hole in the ground with warm, sweet air coming out of it. He thought of treasure and climbed down.

At the bottom a woman with wings was singing. She knew his name. She told him the priests had the Triad wrong. Why should love have limits? Why should taste be held back? Why should passion ever be told no? She gave him one word for it: **FEAST**. Take everything the world puts in front of you and call it holy.

He wrote it all in the back of his sales ledger. She asked if he would carry it up. He said yes.

He told it first to an innkeeper, who laughed, and then to people who had been waiting to hear that their appetite was a virtue. Rich men liked it most. Within a few years he had halls full, and they asked what to call themselves.

He raised his cup and gave them a name: **Mas'eel**.`,
        learns: "(Late game.) The cult was founded by a salesman who half believes his own pitch.",
        secret: "The winged woman was not an angel. Older notes name a dark angel, Leirbag. Whatever she is, the merchant was her first open door, and she is still down there."
      },
      {
        title: "Where the player finds it",
        scene: `- **The mark.** One dot, stretched, like an eye or a drop about to fall. It is the three dots of the Triad pressed into one.
- **How they talk.** Mas'eel never forbid anything. Their word is "deserve". "You've worked hard. You deserve a second helping." Mur'amar says it to Gwen about her ale.
- **How they eat.** Plates heaped past eating, half of it left. A Whisken would be ashamed. Put a Mas'eel table next to a village table once and let the player look.
- **Verses that sound right.** Their sayings are Triad sayings with one word moved. "Love feeds the hungry" becomes "Love feeds its hunger."
- **Reach.** They rule the eastern human kingdom outright. Here they are a friendly stranger and a spice stall.`,
        notes: `### How to use it

The Mas'eel are a background presence in Act I: one stall, one pendant, one gentle man asking Gwen what her teacher keeps in the big pot. Their kindness should be pleasant enough that a player takes the free sample.`,
        draftCall: "Spelling. Recent pages write 'Masil'; the lore entries write 'Mas'eel' and say that is the fixed spelling. This draft uses Mas'eel everywhere."
      }
    ]
  },
  {
    id: "gs-history-princess-who-wanted-wings",
    title: "The Princess Who Wanted Wings",
    subtitle: "Hidden history · Lillia, the Dragon Knife and the torn pages",
    summary: "A king went to war to give his daughter magic. A chef cooked the meal that did it and thought it was his masterpiece. She ate it, took what she could of his recipe book, and has been cooking from the pages ever since.",
    scope: "history",
    reveal: "Major Spoiler",
    lore: ["Princess Lillia", "King of Ovenhold", "Dragon Knife", "Tohm Kyatt", "Recipe Pages", "Dark Culinary Arts", "Living Tavern", "Ant Queen"],
    beats: [
      {
        title: "The girl in the cave",
        scene: `**Lillia** grew up in the court of Ovenhold with faeries as family friends. She was a lonely child who wanted very badly to be one of them. She slept with a stuffed faery doll.

When she was small she slipped her guards on a royal trip to Whisker Woods and got lost in a snowstorm that had no business being there. She sheltered in a cave and found she was not alone. A huge insect lay wounded in the dark.

Lillia was not afraid of it. She tore her hem for a bandage, fetched it water in her hands, shared the food in her pocket, and hummed it the lullaby her nurse sang. When the guards came calling for her, the creature showed her the way out.

It was the **Ant Queen**. She did not forget.`,
        learns: "(Seen in pieces through Act I trances.) Lillia was once kind, and the Queen had reason to trust her.",
        draftCall: "Why was there snow in the cave that day? The earlier writing puts young Lillia in a blizzard in Whisker Woods without saying why. This draft leaves it as a small mystery the trance shows and nobody explains. If you have an answer, it belongs here."
      },
      {
        title: "The knife, the meal, the pages",
        scene: `Lillia did not grow out of it. Her parents spent a year asking every mage they knew how a human could be given magic. The faeries refused outright: a human court with magic would not stay a friend for long.

The **King** remembered that the dwarves kept a **Dragon Knife** that could cut magic into food. He asked. They said no. He went to war for it, and won.

A knife needs a cook. The King announced a contest for the finest chef in the land, and **Tohm Kyatt** won it, which is what Tohm had been working toward. He had the Cat Cauldron's knowledge, the Dragon Knife, and a lifetime chasing one flavour. One night in the walking tavern he finished a dish that glowed.

He thought he had made a Magical Meal like the saints. He stepped away from it for a moment.

Lillia had been sneaking about the tavern. She ate it.

The power that came into her was real, and wrong. She went for the recipe book. Tohm grabbed the other end. The tavern, frightened, stood up on its legs, the floor tilted, and Lillia fell with a fistful of torn pages. Guards were coming. Tohm ran.`,
        secret: "Tohm believes that meal and Gwen's Fire Meal are the same kind of magic. They are not. His was a Dark Magical Meal because of where he reached for the power. He has never cooked a magical dish since, and he wrote the Fire Meal for somebody else to try.",
        changes: "Everything Gwen fights is downstream of this night. Each act's boss was fed from one torn page."
      },
      {
        title: "What she does with them",
        scene: `Lillia learned to cook from the pages. She calls it a gift. The Academy would call it the **Dark Culinary Arts**: meals that change whoever eats them and leave them hers.

She feeds people who trust her. The first was the Queen who once led her out of a cave. Lillia came back to Whisker Woods grown, smiling, carrying a covered dish with frost on the lid, and said she had come to repay a kindness.

She has since moved into the Faery Realm, where the air itself holds enough magic to cook by the hundred. The Mas'eel bring her what she needs. They want two things in return, and Tohm has both: the Cauldron and the rest of the book.`,
        learns: "(End of Act I.) Lillia did not conquer the Queen. She was welcomed in.",
        notes: `### Where the player finds it

- A child's lullaby in a boss's attack pattern.
- A stuffed faery doll, very old, frozen into the hive wall.
- Handwriting on the Blizzard Meal page: careful, rounded, a girl's hand. Her name in the margin.
- Tohm going still when someone says "princess".`
      }
    ]
  },
  {
    id: "gs-history-two-years-under-tohm",
    title: "Two Years Under Tohm",
    subtitle: "Before the game · Gwen, Osul and the placement",
    summary: "Gwen is a soldier's daughter from Osul who got into the Academy too young and was handed to its most difficult teacher for her field years. The game starts the day she stops being his student.",
    scope: "history",
    reveal: "Pre-Game",
    lore: ["Gwen", "Tohm Kyatt", "Osul", "Imperial Culinary Academy of Ovenhold", "Juno", "Lel Kai", "Whisker Woods"],
    beats: [
      {
        title: "What the player should feel they walked in on",
        scene: `**Gwen** is twenty-three, from **Osul**, a plain hard-working town where you learn a sword and a stew pot at about the same age. She trained to fight under **Lel Kai** alongside her friend **Juno**. She got into the Academy years before most students are allowed to apply, and the others called her **the Young Flame**. She hated it then and hates it now.

**Tohm Kyatt** was the Academy's star teacher and its worst. He picked her out, and when her field placement came up he took it himself: two years in **Whisker Woods**, at his tavern, among the Whisken.

Officially it was a placement. In practice she got up before dawn to dig turnips, hunted her own meat, bartered for what she could not find, fought whatever objected, and then cooked it all while a cat told her the sear was uneven.

Somewhere in those two years the village became home. She has not said so out loud.

The game opens on the last day of it. She has gone back to Ovenhold alone to sit the final examination. Nobody is at her shoulder.`,
        learns: "Gwen is not a beginner. The tutorials teach the player what Gwen already knows.",
        secret: "Tohm did not choose Gwen only for talent. He wrote a recipe he is afraid to cook. He has spent two years making someone who can."
      },
      {
        title: "Things already true on day one",
        scene: `- Gwen and Tohm bicker like family. He has never told her she is good.
- Gwen likes ale more than is good for her and is working on it. The village knows and is kind about it. Oswin's **Healthy Ale** is the joke and the temptation.
- Potatoes, any way at all.
- She says a short line under her breath before she cooks. It was her grandmother's.
- Juno will pick a fight to cheer her up. Kap will give her a fish. Brambrake will tell her to go away.
- She keeps her inventory in a **basket**. She rummages. Things are never where she left them.`,
        notes: `### How to use it

None of this is told in an opening crawl. The Academy prologue shows she can cook. The road home shows she can fight. The feast shows who loves her. The first conversation with Tohm shows the rest.`
      }
    ]
  }
];
