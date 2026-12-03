import type { ScriptChapter } from "./format";

// Act I's side jobs: eleven small quests the player can take between main quests. Each is written the same way as
// a main quest, in beats. The subtitle says where it is and when it opens. None of them moves the main line
// (the cold is a meal, someone cooked it, my teacher knows who); each shows one corner of the world it happens in.

export const sideJobChapters: ScriptChapter[] = [
  {
    id: "gs-side-empty-chair",
    title: "The Empty Chair",
    subtitle: "Side job · The village square · Opens after Cook Battle: Ressa Vale",
    summary: "Lady Kiko wants the feast tables set properly, and somebody keeps sitting in the chair that is meant to stay free. It turns out to be the one person the chair is for.",
    scope: "act1",
    side: true,
    lore: ["Lady Kiko", "Ressa Vale", "Feast of Full Plates", "Whisken Village", "Gwen"],
    beats: [
      {
        title: "Somebody is in the chair",
        scene: `The second night of the feast. Lady Kiko is going down the long tables setting things straight: a spoon, a lantern, a child.

Lady Kiko: "Chef. Somebody is in the chair."

Gwen: "Which chair?"

Lady Kiko: "The chair. Every table keeps one free. Three nights running, somebody has sat in ours."

Gwen: "Did you ask them to move?"

Lady Kiko: "I do not ask. I am asking you to ask."

Before the player finds the sitter, the square will tell them what the chair is for. Three people, three answers.

Momon: "It's for the Tablemaker. In case he's hungry."

Kap: "It's for a stranger. So there's always room."

Villager: "It's for whoever's late. My wife says it's for me."

At the far end of the furthest table, alone, eating neatly from a small plate: a spotless Academy coat.`,
        notes: `### The world shows

- Every other table: one chair empty, a place laid in front of it, nobody looking at it.
- The furthest table is the one nearest the road. It is where you would sit if you had walked in and knew nobody.
- Her plate: small portions, all of it eaten. Around her, Whisken plates heaped and shared.

### Barks (Lady Kiko, if the player dawdles)

- "It will not ask itself."
- "I have set that table for longer than you have been alive."`,
        learns: "What the empty chair is, and that nobody agrees who it is for."
      },
      {
        title: "Whoever is late",
        scene: `Ressa Vale looks up before Gwen has said anything.

Ressa: "I was told to sit anywhere."

Gwen: "Who told you?"

Ressa: "Nobody. That is why I chose the seat nobody wanted."

Gwen: "It's kept free on purpose."

Ressa: "For whom."

Gwen: "Depends who you ask. The Tablemaker. A stranger. Whoever's late."

Ressa puts down her fork.

Ressa: "I am two of those."

The player cooks one plate at the feast fire, whatever they like, and carries it down the table. Gwen puts it in front of her without a word. It is far too much food. Ressa looks at it the way she looked at the slime reduction.

Lady Kiko has come up behind them. She studies Ressa for a long moment.

Lady Kiko: "Well. It worked, then."

Lady Kiko: "Somebody fetch another chair. This one is taken."

The new empty chair goes next to Ressa. She does not know what to do about that, and stays where she is.`,
        notes: `### Sets up

- In the morning Ressa's goodbye changes. Without this job: "I want a rematch." With it: "I want a rematch. And the recipe for whatever that was."
- The chair is a rule the village follows without thinking. This is the one time somebody has to think about it.

### Barks (crowd, after)

- "She's in the chair." "Then it's her chair."
- "Is she ours now as well?" "Give it a year."`,
        learns: "The chair is for exactly this.",
        changes: "Lady Kiko teaches Gwen a feast recipe. Ressa's goodbye is warmer.",
        draftCall: "Ressa as the one in the chair is this draft's idea. So are the three answers (the Tablemaker, a stranger, whoever is late)."
      }
    ]
  },
  {
    id: "gs-side-thirteen-not-twelve",
    title: "Thirteen, Not Twelve",
    subtitle: "Side job · The tavern and the thorn brakes · Opens after Tohm's List",
    summary: "Tohm tastes one spoonful of Gwen's cooking and tells her how many Purfox she used. He is right. She goes back out for the one she left off, and learns what it was for.",
    scope: "act1",
    side: true,
    lore: ["Tohm Kyatt", "Purfox", "Gwen", "Fire Meal", "Whisker Woods"],
    beats: [
      {
        title: "Twelve",
        scene: `The tavern kitchen. Gwen is portioning out a batch. Tohm passes behind her with a spoon, as he does forty times a day, tastes, and stops.

Tohm: "Twelve."

Gwen: "What?"

Tohm: "You used twelve. The recipe says thirteen."

Gwen: "One Purfox. You can taste one Purfox."

Tohm: "I can taste that it is missing. Make it again."

Gwen: "The brakes are picked clean. Something's been at them."

Tohm: "Then find the one it missed."

He puts the spoon in the wash bucket and goes back to his board. The conversation is over.`,
        notes: `### The world shows

- His list is still pinned over her station. *Thirteen. Count.* is underlined twice.
- He does not throw the batch away. He moves it to the back of the stove.

### Barks (Gwen, leaving)

- "One. One Purfox."
- "He counted. Of course he counted."`,
        learns: "Tohm can tell a recipe is one ingredient short by taste."
      },
      {
        title: "The one it missed",
        scene: `The thorn brakes. Every bush near the path is stripped: stems bitten clean, tiny scorch marks on the leaves. Further in, where the frost has got into the thorns, one bush is locked in ice with a single Purfox still on it.

A small fire puzzle. Too much flame and the fruit scorches black: the player has to hold the fire low and thaw the thicket a branch at a time.

Gwen (holding a very small flame): "Gently. Gently. You are a candle. You are not a bonfire."

Back at the tavern she makes it again, with thirteen. This time the player gets the prompt Tohm always gets.

**Taste.**

She tries a spoon from the new pot, then one from the batch at the back of the stove.

Gwen: "Oh."

Gwen: "It's rounder. The twelve is all edge."

Tohm: "Hm."

Gwen: "How did you know? Whisken can't even taste sweet."

Tohm: "Most cannot."

He takes the pot of twelve off the stove, ladles himself a bowl, and eats it standing at the back door, where she will not see him finish it.`,
        notes: `### Sets up

- **Cooking to the letter.** From here a recipe made with the exact count is marked as such and lasts a little longer. The game never punishes eleven or twelve. It only notices thirteen.
- "Most cannot." is everything he will say about it.

### The world shows

- The scorch marks and bitten stems are Bug's, before the player has met him.`,
        learns: "Exact recipes are better, and Gwen can now taste the difference herself.",
        changes: "Recipes cooked to the exact count give a longer-lasting portion.",
        secret: "Tohm is the only Whisken alive who can taste sweetness. It is what set him chasing a flavour nobody had tasted, and it is why he found the Cauldron. He eats the batch of twelve because she made it.",
        draftCall: "The lore says Tohm is the one cat with sweet taste buds. Making the thirteenth Purfox the sweet note he can taste is this draft's idea, as is the exact-count bonus."
      }
    ]
  },
  {
    id: "gs-side-healthy-ale",
    title: "Healthy Ale",
    subtitle: "Side job · Oswin's workshop · Opens after The Ones Who Hit First",
    summary: "Oswin has a new batch and needs a taster. Gwen volunteers before he has finished the sentence, and he says no. The job is to find him someone who does not like ale.",
    scope: "act1",
    side: true,
    lore: ["Oswin", "Healthy Ale", "Gwen", "Cedar", "Lyra"],
    beats: [
      {
        title: "Overqualified",
        scene: `Oswin's workshop. A new still is dripping into a clay bottle.

Oswin: "New batch. I need a taster."

Gwen (already reaching): "Happy to help."

Oswin moves the bottle six inches along the bench without looking up.

Oswin: "Not you."

Gwen: "I know ale."

Oswin: "You like ale. Anyone who likes it will tell me it's good. I need someone who doesn't."

Gwen: "So I'm disqualified."

Oswin: "Overqualified."

He is also short of one thing to finish it: **Moonlit Dew**, which is only on the leaves between moonrise and first light. The player gathers it at night and has until sunrise.

Then the taster. Three people to ask.

Juno: "I like everything. I once drank the water you wash the pots in. Ask someone miserable."

Brambrake: "No."

Cedar: "I can't stand the stuff."

Gwen: "Perfect. Come with me."`,
        notes: `### The world shows

- A row of earlier batches on the shelf, each labelled in Oswin's hand: *Too healthy. Not healthy. Do not open.*
- Gwen's hand, twice, going toward a bottle while they talk and coming back.

### Barks (Gwen, gathering dew)

- "Dew. He wants dew. For ale."
- "It's medicinal, Oswin says. It's in the name."`,
        learns: "Moonlit Dew is gathered at night. Oswin has noticed how fast Gwen says yes."
      },
      {
        title: "From her, that's a rave",
        scene: `Cedar drinks. She looks at the cup. She looks at Oswin. A long pause.

Cedar: "It's fine."

Oswin (writing it down): "From her, that's a rave."

Lyra: "She said the same about my cooking. I cried."

The recipe is Gwen's. Then Oswin takes one bottle off the shelf and holds it out to her. This one he lets her take.

Oswin: "For after."

Gwen: "After what?"

Oswin: "You'll know. Or you'll drink it on Tuesday. Either way, I'd like the bottle back."

The bottle goes in the basket. It is the strongest heal in the act and the player may use it whenever they like.`,
        notes: `### Sets up

- **The kept bottle.** If it is still in the basket when the act ends, Oswin sees it at the last feast and says one line: "Ah. Not Tuesday, then." If it is gone, he says nothing at all. Neither is a judgement and the game does not score it.
- Nobody in this job tells Gwen to drink less. Oswin moves a bottle six inches. That is the whole conversation.

### Barks (Oswin, shop, after)

- "Healthy is a strong word. It's a hopeful word."
- "One. I can count, you know."`,
        learns: "How to brew Healthy Ale.",
        changes: "The Healthy Ale recipe. One bottle of Oswin's own, to use or keep.",
        draftCall: "The kept bottle is this draft's idea for handling Gwen's ale habit with no lecture. The ingredients (Whisken Root Ferment, Moonlit Dew, herbs) are from the Healthy Ale entry."
      }
    ]
  },
  {
    id: "gs-side-fifth-verse",
    title: "The Fifth Verse",
    subtitle: "Side job · The village · Opens after Full Plates",
    summary: "A child wants to know why the landing song stops before its tune does. Gwen asks three people who ought to know. She gets three answers and no words.",
    scope: "act1",
    side: true,
    reveal: "Hidden Truth",
    lore: ["Whisken People", "Tabby Island", "Lady Kiko", "Momon", "Tohm Kyatt", "Whisken Village"],
    beats: [
      {
        title: "Why does it stop",
        scene: `The crate stage, the morning after the play. The child who played the Human King is sitting on it, still in the paper crown, humming.

Child: "Chef Gwen. Why does the boat song stop?"

Gwen: "It doesn't stop. It ends."

Child: "No. The tune goes on. We hum the last bit. Why haven't we got words?"

Gwen opens her mouth to answer and finds she has been humming that part for two years without noticing.

Gwen: "...Huh."

The player asks three people. Each can be found at their work.

**Lady Kiko**, at the well. She hums the fifth verse through, perfectly, before she answers.

Lady Kiko: "My mother hummed it. I asked her once, as you are asking. She said some things you carry without unpacking."

**Momon**, in the field, not stopping.

Momon: "Landing song, they call it. My grandmother sang it on the island. Before anybody had landed anywhere. You explain that."

**Tohm**, in the kitchen.

Tohm: "I was not on the boats. Ask someone who was."

Gwen: "You know every song in this village."

Tohm: "I know the ones with words."`,
        notes: `### The world shows

- Lady Kiko's paws keep working the well rope in time with the tune, including the part with no words.
- Tohm is chopping to no rhythm at all, which he never does.

### Sets up

Momon's line is the important one and he does not know it: a landing song older than the landing. Let it go past as a farmer's grumble.`,
        learns: "The song is older than the journey it is supposed to be about."
      },
      {
        title: "Hum it louder",
        scene: `Back at the crate. The player chooses which answer to give the child. There is no right one, and the child takes any of them the same way.

Child: "So nobody knows."

Gwen: "Nobody knows."

The child thinks about this for some time.

Child: "Then I'll hum it louder."

From here on the village children hum all five verses as they play: at the well, in the market, under the tavern's legs. When it drifts in through the kitchen window, a shutter closes.`,
        notes: `### Sets up

- The job ends with no answer on purpose. The quest log entry closes as *Asked. Nobody knows.*
- The shutter is the only reward the player gets for doing this job, and they have to be standing in the right place to see it.

### Barks (children, ambient, after)

- Humming. Four bars with words, a fifth without.
- "That's the bit with no words. You have to do it LOUD."`,
        learns: "Nobody alive has the words.",
        changes: "Children hum the fifth verse around the village for the rest of the act.",
        secret: "The fifth verse named what the Whisken buried on Tabby Island and the promise to forget it. It was taken out on purpose, generations ago. Tohm has never heard the words either. He has guessed what they were about.",
        draftCall: "The song with a missing verse is this draft's addition. So is Momon's grandmother singing it on the island."
      }
    ]
  },
  {
    id: "gs-side-plate-for-her-lot",
    title: "A Plate for Her Lot",
    subtitle: "Side job · Momon's farm · Opens after Tohm's List",
    summary: "Momon's offering dish comes back frozen every morning with the scraps still on it. Gwen sits up to watch, and sees what the insects are doing with the village's plates.",
    scope: "act1",
    side: true,
    reveal: "Hidden Truth",
    lore: ["Momon", "Ant Queen", "Feast of Full Plates", "Blizzard Meal", "Whisker Woods", "Gwen"],
    beats: [
      {
        title: "The guests are rude",
        scene: `Momon's farm, the last one before the north trail. He is holding a dish. It is white with frost and the scraps are frozen to it.

Momon: "Comes back like this every morning. Nothing eaten. Just cold."

Gwen: "You're still leaving one out?"

Momon: "Every night since I could carry a dish. You don't stop because the guests are rude."

Gwen: "Let me sit up with it."

Night. The player waits in the barn loft with a view of the back step. Nothing to fight. The job is to watch.

Ants come out of the dark in a line. They reach the plate and do not eat. One of them sets something down in the middle of it, pale and glittering. The others move the scraps round it, carefully, into a ring.

Gwen (whispering): "They're not taking it."

Gwen: "They're serving."

A fox comes sniffing along the fence toward the step.`,
        notes: `### The world shows

- The ring of scraps is tidy. It looks like a laid table.
- The ants leave the way they came, in a straight line, north.
- The fox has no frost on it yet.

### Sets up

The player has to get to the plate before the fox does. The ants defend it. This is the first time workers attack without being blocked: she is spoiling the meal.`,
        learns: "The hive is using the village's own offering plates to hand the cold out."
      },
      {
        title: "Take it in",
        scene: `Morning. The fox is asleep under the cart, unfrosted. Gwen has the dish wrapped in her apron.

Gwen: "It's the plates, Momon. That's how it's getting into the animals."

Momon: "My mother left a plate out every night of her life."

Gwen: "I know."

Momon: "You're asking me to shut the door on them."

Gwen: "For now. Only for now."

He takes the dish from her and stands with it for a while. Then he carries it indoors, scrapes it clean, fills it, and sets it on his own table, in front of the empty chair.

Momon: "Then it stays set. In here. Till they can come and fetch it."`,
        notes: `### The world shows

- Over the next days the dishes vanish from back steps along the farm lane, one house at a time. Through each window: a filled plate at an empty chair.
- Fewer frosted animals near the farms.

### Barks (farm lane, after)

- "Momon took his in. Momon. So we have."
- "Feels like locking up on family."`,
        learns: "Why the animals near the village are turning, and what it costs a Whisken to stop leaving a plate.",
        changes: "The farms take their plates in. Frosted animals are rarer near the village. Momon sells farm ingredients.",
        secret: "The Queen is not poisoning anyone. A plate left out for a neighbour is the only way of sharing the bargain ever taught her, and she is sharing the best thing she has been given.",
        draftCall: "Offering plates, and the hive using them, are this draft's addition. Momon as the farmer who has to take his in follows his entry: food as survival and tradition."
      }
    ]
  },
  {
    id: "gs-side-kaps-new-boat",
    title: "Kap's New Boat",
    subtitle: "Side job · Kap's pond and the orchard · Opens after A Fish for the Chef",
    summary: "Kap is building a new boat and needs planks, pitch and a third thing he will not name. The third thing is a surprise for Gwen. The boat is not for the pond.",
    scope: "act1",
    side: true,
    lore: ["Kap", "Mona", "Kap's Pond", "Slime Gel", "Brambrake", "Gwen"],
    beats: [
      {
        title: "A third thing",
        scene: `The bank of the pond. Kap has the ribs of a boat laid out on the grass and is very pleased with them.

Kap: "I need planks, pitch, and a third thing."

Gwen: "What's the third thing?"

Kap: "A surprise. About this big. With a nose."

**Planks.** Brambrake has more timber than anyone in the woods, and all of it is behind his gate. Gwen shouts up at it.

Brambrake: "No."

Gwen: "It's for Kap."

A pause behind the wood.

Brambrake: "Six. The warped ones. Tell him they're the good ones."

Six planks come over the top of the gate, one at a time, without warning. The player dodges them.

**Pitch.** Nobody has any. Gwen looks at a jar of slime gel.

Gwen: "It reduces. If you're patient."

The player boils it down past glaze, past glass, to something black and sticky.

**The third thing.** Kap has sent her to the orchard for a piece of wood. **Mona** is up a ladder in an old pear tree and does not come down.

Mona: "It's for the front of the boat. He told me. He's not good at secrets."

Gwen: "What's he carving?"

Mona: "You."

Gwen: "Me."

Mona: "He showed me the drawing. I'd act surprised. I'd also act pleased."

She saws off a limb and lowers it on a rope.

Mona: "Is it a real boat? One that goes somewhere?"`,
        notes: `### The world shows

- Mona keeps a row of things on the orchard wall that have come down the stream from outside the woods: a blue bottle, a foreign coin, a knot nobody here ties.
- She asks her question to the tree, not to Gwen.

### Sets up

- Mona is reserved. She speaks rarely and exactly, and never about herself. Her one question here is the most she says in the act.
- The planks wait until the north trail is open (after Tohm's List). The pitch and the pear wood can be fetched before that. Brambrake stays a voice: this works whether or not his gate has been opened yet.`,
        learns: "Slime gel boils down to pitch. Who Mona is."
      },
      {
        title: "Not the pond",
        scene: `The boat is on the bank, tarred black. On the prow: Gwen, in pear wood, holding a fish, with a very large nose.

Kap: "It's you!"

Gwen: "It's got a fish."

Kap: "You were holding one when I thought of it."

Gwen (acting surprised, and pleased): "It's... really something, Kap."

Gwen: "The pond's ruined, though. Where are you going to sail her?"

Kap looks down the stream, to where it leaves the trees.

Kap: "Oh, not the pond."

Kap: "Not yet, either. But it's nice to have the boat."

He has painted a name on the side. **The Chef.**

Up on the bank, Mona has come to look. She is not looking at the boat. She is looking where Kap is looking.`,
        notes: `### Sets up

- Two villagers want to leave and have not said so to anyone. Kap says it cheerfully and Mona does not say it at all.
- The boat stays on the bank all act. After the thaw, there is a second seat in it.

### Barks (Kap, after)

- "She floats! I've not tried her. But she would."
- "The nose is so you can see her coming."`,
        learns: "Kap means to sail out of the woods one day. So, perhaps, does Mona.",
        changes: "Kap fishes the stream from the bank beside his boat, and sells different fish. The boat is named The Chef.",
        draftCall: "Mona in this job is written from her entry (a reserved orchardist who dreams of the world beyond the village). Pairing her with Kap's dream of sailing is this draft's idea."
      }
    ]
  },
  {
    id: "gs-side-bug-owes-me-lunch",
    title: "Bug Owes Me Lunch",
    subtitle: "Side job · The mill and the north woods · Opens after A Goblin Called Bug",
    summary: "The miller wants his lunch back. Bug ate it a week ago. What Bug has to offer in its place is a sack of things he lifted from the caverns, and one of them is the miller's.",
    scope: "act1",
    side: true,
    lore: ["Bug", "Frozen Caverns", "Whisken Village", "Ant Queen", "Gwen"],
    beats: [
      {
        title: "Cheese and pickle",
        scene: `The mill. The miller has a scorch mark on his hat and has clearly told this story to everyone.

Miller: "He hit me with lightning and took my lunch. Cheese and pickle. My wife made it."

Gwen: "I'll get it back."

Miller: "It's been a week."

Gwen: "I'll get something back."

Bug is living in a hollow under a rock, up by the cave that used to be his. He does not get up.

Bug: "Ate it. Obviously. Good pickle."

Gwen: "You owe the miller a lunch."

Bug: "Got no lunch. Got STUFF."

He upends a sack. Buttons, a spoon, a frozen frog, half a lantern. And a ladle, old, with three dots stamped in the handle.

Gwen: "Where did you get that?"

Bug: "Off the ants. While they weren't looking. They've got loads, all stacked up neat. Weird."`,
        notes: `### The world shows

- Bug's hollow is as close to his old cave as he can get without being seen from it. He can see the door from his bed.
- Everything in the sack is small enough for a goblin to run with.

### Barks (Bug, haggling)

- "That's a good frog. Still mostly frog."
- "I'm not giving it BACK. I'm giving it INSTEAD."`,
        learns: "Bug can get in and out of the caverns unseen. The hive has been taking Whisken things and keeping them."
      },
      {
        title: "Square",
        scene: `The miller turns the ladle over in his paws.

Miller: "That's not lunch."

He turns it over again. He goes quiet.

Miller: "That's my mother's. It went the night the hives walked off."

He does not ask for anything else.

Gwen cooks two lunches at the mill. One for the miller. The player carries the other back up the north trail and sets it down outside the hollow.

Bug (staring at it): "What's the catch?"

Gwen: "No catch. It's lunch."

Bug: "Nobody ever MADE me one before."

He eats it in four bites.

Bug (mouth full): "So we're square? 'Cause I got more stuff. For selling. To you. Special."`,
        notes: `### Sets up

- **Bug's shop.** Odd finds and, now and then, a village thing lifted back from the caverns. Returning those to their owners is a string of tiny errands.
- The Bug rumours in the village change. Before: "Bug stole my lunch." After: "Bug brought my kettle back. Wanted paying, mind."

### Barks (Bug, shop)

- "Found it. Finders. You know how it goes."
- "That one's hot. No, actually hot. Don't hold it there."
- "No refunds. I ate the money."`,
        learns: "The hive is not smashing what it takes. It is putting it away.",
        changes: "Bug's shop opens. He stops stealing lunches.",
        draftCall: "Bug as a seller of things recovered from the caverns is this draft's idea."
      }
    ]
  },
  {
    id: "gs-side-no-bugs-in-here",
    title: "No Bugs in Here",
    subtitle: "Side job · Brambrake's house · Opens after My Side of the Gate",
    summary: "Something is scratching in Brambrake's wall and Brambrake says it is the house settling. Gwen goes in to remove it without his seeing. The job ends when she decides not to.",
    scope: "act1",
    side: true,
    lore: ["Brambrake", "Brambrake's Gate", "Whisker Woods", "Gwen"],
    beats: [
      {
        title: "House settling",
        scene: `Brambrake's yard, behind the gate. He is hammering at something that does not need it. From inside his house: a scratching.

Gwen: "Brambrake. There's something in your wall."

Brambrake: "No."

Gwen: "It's scratching."

Brambrake: "House settling."

A small, clear chirp.

Gwen: "It just chirped."

Brambrake: "Old house."

The objective appears: **Remove the bug. Don't let Brambrake see.**

A short piece of comic stealth. He hammers with his back to the door, and looks round whenever the hammering stops. The player moves on the blows.

Behind the stove: a beetle, half the size of the ones on the road. No white bloom on its shell. It does not charge. It backs into the corner and looks at her.

Beside it, a saucer of scraps and a blanket, folded.

Gwen: "You're not frosted. You're just a beetle."

Gwen: "And somebody's been feeding you."

The hammering has stopped. Brambrake is in the doorway.`,
        notes: `### The world shows

- The beetle wanders when it moves: curves, stops, changes its mind. Nothing like the straight lines outside.
- The saucer is one of Brambrake's own. He owns four.
- A gap at the foot of the gate, just beetle-sized, with the splinters sanded off.`,
        learns: "Not every insect has been changed. Some are hiding from the cold as well."
      },
      {
        title: "Hinge",
        scene: `Brambrake: "There is no bug."

Gwen: "It has a blanket."

Brambrake: "That is a rag."

Gwen: "It's folded."

Brambrake: "I fold my rags."

Gwen: "Does it have a name?"

Brambrake: "No."

A long silence. The beetle chirps.

Brambrake: "Hinge."

The player is holding the beetle and has two prompts: carry it out, or put it down. If they carry it to the door, Brambrake does not stop them. He only watches, and it is the worst thing he does all act. Putting it down completes the job.

The objective changes: **There is no bug.**

Brambrake: "You saw nothing."

Gwen: "No bugs in here."`,
        notes: `### Sets up

- The wall is not only for keeping things out. This is the first sign of the Brambrake who opens the gate in The Oldest Story.
- If the player does carry Hinge out, it is back behind the stove next visit and nobody mentions it.

### Barks (Brambrake, after)

- "You saw nothing."
- "That saucer is for me."`,
        learns: "What Brambrake's gate is really for.",
        changes: "Brambrake sells timber and ironwork. His greeting becomes: You saw nothing.",
        draftCall: "Hinge is this draft's invention."
      }
    ]
  },
  {
    id: "gs-side-friends-price",
    title: "Friends Price",
    subtitle: "Side job · The Frozen Caverns · Opens after Management",
    summary: "Cedric will halve one price if Gwen posts his letter to Management. She finds the box. Every letter he has ever written is in it, unopened, under a fresh bag of wages.",
    scope: "act1",
    side: true,
    reveal: "Hidden Truth",
    lore: ["Cedric the Grunt", "Frozen Caverns", "Charms", "Gwen"],
    beats: [
      {
        title: "Management collects",
        scene: `Cedric's shop, such as it is: a blanket, a lantern, a hood.

Cedric: "Half off. One item. If you post my letter."

Gwen: "Post it where?"

Cedric: "The box. By the old stone, upper tunnel. Management collects."

Gwen: "Have they ever written back?"

Cedric: "They are very busy."

The upper tunnel. The old stone is a grave marker with the name worn off, and the earth in front of it has been disturbed from underneath. Beside it sits a tin box.

It is full. Every letter is sealed. The player may read three.

**Report. Hallway secure. Nothing to report. Will report again tomorrow.**

**Request. One chair. Standing is fine. But one chair.**

**Query. What is the hallway for?**

On top of them all, a small bag of coins, new, with a tag. One word in a careful, rounded hand.

**Wages.**

Gwen: "They come here to pay you. They never read a word."`,
        notes: `### The world shows

- The grave is Cedric's. Nothing says so. The helmet-shaped dent in the earth says so.
- The letters at the bottom are yellow. He has been writing for a long time.
- Footprints to the box in the frost: small, neat, a person's. One set in, one set out.

### Sets up

The player posts the letter or does not. The box takes it either way.`,
        learns: "Whoever employs Cedric pays him and has never once listened to him.",
        secret: "The rounded hand is Lillia's. The player cannot know that until the Blizzard Meal page at the end of the act. On a second play it is the first sight of her."
      },
      {
        title: "Then it's a job",
        scene: `Cedric: "Well? Delivered?"

The player chooses: tell him, or say it was delivered.

If she tells him:

Gwen: "Cedric. The box is full. Nobody's ever opened one."

Cedric (after a long pause): "Backlog. Big organisation."

Cedric (quieter): "They did leave the wages, though?"

Gwen: "They left the wages."

Cedric: "Then it's a job."

If she says it was delivered, he is delighted and tells her Management will be very pleased.

Either way the price is halved. He counts the coins twice and still gives her the wrong change, in her favour.`,
        notes: `### Sets up

- If she told him: next visit there is a chair in the shop. "Management approved it. I am Management now."
- If she did not: next visit he is writing another letter, and asks how to spell *recognition*.

### Barks (Cedric, after)

- "Half off is a one-time gesture. Like a funeral."
- "I'd offer you a seat. It's my seat."`,
        learns: "Cedric would rather have a bad job than none.",
        changes: "One charm at half price. A chair, or another letter.",
        draftCall: "The tag's handwriting is a planted link to Lillia. Cut it if Management should stay a complete blank until Act II."
      }
    ]
  },
  {
    id: "gs-side-wrong-smell",
    title: "Wrong Smell",
    subtitle: "Side job · Cedar and Lyra's camp · Opens after The Ones Who Hit First",
    summary: "Cedar wants proof that Tohm's cooking and the cold are different things. Gwen cooks the same stew twice, once with a pinch of residue. They are different, and not different enough.",
    scope: "act1",
    side: true,
    reveal: "Hidden Truth",
    lore: ["Cedar", "Lyra", "Tohm Kyatt", "Dark Culinary Arts", "Recipe Pages", "Gwen"],
    beats: [
      {
        title: "Cook it twice",
        scene: `The northerners' camp. Cedar is sitting upwind of Gwen's basket and has been since she arrived.

Cedar: "You smell like the cold stuff. Your basket does. Show me it's different."

Gwen: "How do I show you a smell?"

Lyra: "Cook it. Same dish, twice. Once your way. Once with a pinch of that."

Gwen: "You want me to cook with residue."

Cedar: "Nobody eats it. We just want to stand near it."

Two pots on one fire. The player makes a plain stew in each, step for step. Into the second goes a pinch from the jar.

The second pot keeps boiling. Frost creeps up its rim while it does.

Gwen: "That's not right. That's not anything."`,
        notes: `### The world shows

- The steam off the second pot falls instead of rising.
- Lyra has an arrow on the string the whole time, pointed at the pot.

### Barks (Gwen, cooking the second pot)

- "I've washed that spoon. I'm going to wash it again."
- "Tohm would kill me. Tohm would actually kill me."`,
        learns: "Residue can be cooked with. It takes over whatever it is put in."
      },
      {
        title: "Same kitchen",
        scene: `Cedar goes to each pot in turn and breathes in. Then Lyra does.

Lyra: "They're different."

Cedar: "They're not the same. That's not different."

Gwen: "Meaning what?"

Cedar: "Different cooks. Same kitchen."

Gwen (too fast): "Tohm's never been near that hive."

Lyra: "We didn't say Tohm."

Something moves in the brush. A beetle comes out in a dead straight line, toward the second pot. Then three more behind it.

Gwen: "It's calling them."

The player has a few seconds to set the pot alight before anything reaches it. It burns blue, and then it burns like stew.

Cedar watches until it is ash.

Cedar: "All right. You're not it."

Cedar: "Doesn't mean he isn't."`,
        notes: `### Sets up

- Gwen walks home with a thing she cannot unsay: whoever cooked the cold learned where Tohm learned. She does not bring it to him. It is one more reason she finally does in The Oldest Story.
- **Residue draws them.** The jar in the basket is now marked as a lure. Changed creatures come to it in a line.

### Barks (Cedar, after)

- "You're all right. Tell him I said nothing of the kind about him."`,
        learns: "The cook behind the cold was trained in the same way as Tohm. Residue draws changed creatures.",
        changes: "Cedar and Lyra mark hidden caches on the map. Residue can be used as a lure.",
        secret: "It is the same kitchen. Every torn page is a recipe from Tohm's own book.",
        draftCall: "Residue as a lure is this draft's idea for a use in play."
      }
    ]
  },
  {
    id: "gs-side-gentle-man",
    title: "The Gentle Man",
    subtitle: "Side job · The village · Opens after Until Sunrise",
    summary: "The man who was the night beast has a bed in the village now and does not sleep in it. Everyone keeps bringing him food. Gwen asks what nobody else has, and cooks him one small bowl.",
    scope: "act1",
    side: true,
    lore: ["Mas'eel Cult", "Mur'amar", "Gwen", "Whisken Village", "Dark Culinary Arts"],
    beats: [
      {
        title: "Before the heaps",
        scene: `The loft over the mill, where the village has put him. He is sitting on the edge of the bed, dressed, at midnight. The shutters are nailed.

Man: "I nailed them. I know that's foolish. The moon doesn't come in through shutters."

Gwen: "When did you last sleep?"

Man: "Before the cookies."

On the table: four plates from four households, heaped, cold, untouched.

Gwen: "Have you eaten?"

Man: "They keep bringing it. Great piles. They're being kind. I can't look at a pile."

Gwen: "What did you eat as a boy? Before the piles."

He has to think for a long time.

Man: "Barley. With an onion in it. My mother had one pot."`,
        notes: `### The world shows

- A pendant on a cord round his neck: one stretched dot. He keeps touching it and taking his hand away.
- The four plates. Whisken kindness and a Mas'eel table look the same to him, and he cannot tell them apart yet.

### Sets up

He is from the eastern kingdom. He does not say so and the Whisken have not asked.`,
        learns: "He grew up poor and plain, before the creed found him."
      },
      {
        title: "One pot",
        scene: `The simplest recipe in the game. Barley, an onion, water, salt. There is nothing to get wrong, and the player cooks it anyway.

Before the first cut:

Gwen (under her breath): "His table, my hands."

She brings up one small bowl, not filled to the brim.

Man: "That's not much."

Gwen: "It's enough. There's more if you want more."

He eats all of it, slowly. When he has finished he takes the cord off over his head and lays the pendant on the table, as if it had become heavy.

Man: "They told me I deserved to be strong."

Gwen: "You deserved supper."

He is asleep before she has washed the pot.

In the morning one shutter is open.`,
        notes: `### The world shows

- When she says her line, the candle on his table leans toward the bowl. The bowl does not glow. It is barley.
- He is the first Mas'eel the player sees stop.

### Sets up

- **The pendant** goes in the basket as an item. It does nothing in Act I. In Act II somebody recognises it.
- He becomes a quest giver, and sells the eastern spices the village has only ever had from the stall.

### Barks (the man, after)

- "I slept. I keep telling people. They're very patient about it."
- "One pot. I'd forgotten you could live out of one pot."`,
        learns: "How the Mas'eel speak to their own. That a plain meal can be a mercy.",
        changes: "The man sleeps. He sells eastern spices and gives jobs. The pendant is kept.",
        secret: "Whether that bowl was a true meal is not settled, and should not be. A true meal looks ordinary on the plate.",
        draftCall: "He has no name in the lore or in this draft. If he is staying in the village, he needs one."
      }
    ]
  }
];
