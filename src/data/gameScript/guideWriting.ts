import type { ScriptGuideCollection } from "./format";

// The part of the World Guide that is about writing the game: the house style, the quest list and template,
// and the ledgers a quest writer checks before writing a line.

export const writersRoomCollection: ScriptGuideCollection = {
  id: "writers-room",
  title: "Writers' Room",
  description: "How this journal is written, so new quests and dialogue match it. Start here.",
  pages: [
    {
      title: "House style",
      kind: "Start here",
      summary: "Eight rules for writing Tales of the Tavern as a game. Every page of this journal follows them.",
      tags: ["style", "writing"],
      body: `## 1. Write what the player does, sees and hears

The Original journal tells the story like a novel: what Gwen felt, what the moment meant. A game cannot show a thought. Before you keep a sentence, ask who performs it: the player's hands, the level, or a voice. If nobody does, it is a note for you, and it goes under Full detail.

- Novel: *Gwen realised the forest she loved had changed.*
- Game: a dish of scraps on a back step, full and untouched. Gwen: "Huh. Somebody's not hungry."

## 2. Present tense, short paragraphs

"Gwen knocks. Nothing." It reads like a scene being played, and it stops you narrating the past.

## 3. One thought per bubble

A line of dialogue is one thought, about twenty words at most. If a character needs to say three things, that is three bubbles, and the other person gets to react between them. Nobody makes a speech unless making speeches is who they are.

## 4. Every scene has a goal, an obstacle, a turn and a change

- **Goal:** what the player is trying to do when it starts.
- **Obstacle:** who or what is in the way.
- **Turn:** the moment it stops being what the player thought it was.
- **Change:** what is different in the game afterwards: an ability, a route, a shop, a relationship.

If a scene has no change, it is a conversation. Cut it or fold it into a scene that has one.

## 5. Lore is found, not told

Nothing from the history book is read to the player. It reaches them in three layers, and a careful player meets all three:

- **The world shows it.** A plate, a carving, a locked door.
- **People half-know it.** A villager gets it slightly wrong.
- **Something written confirms it.** A page, a plaque, a name in a margin.

## 6. Food is the verb

This is a game about a cook. Gwen reads a boss like a carcass ("shell's thick on top, soft underneath"). Kindness is a plate handed over. An insult is a note on seasoning. When a scene is flat, ask what somebody could be cooking, serving, eating or refusing in it.

## 7. Jokes come from character

The humour is dry and it comes from people being exactly themselves: Tohm cannot say a kind thing straight, Gwen deflects, Brambrake says no, Cedric invoices. Nobody winks at the player. The same people have to carry the sad scenes.

## 8. Keep the secrets

Before you write a line, check the Secrets ledger (in Lore). A character can only say what they know, and the player can only learn what the act allows. Most of this story's power is in what Tohm does not say.`
    },
    {
      title: "How to write a script line",
      kind: "Format",
      summary: "The format this journal uses for dialogue. Written this way, the reader draws each line as that speaker's bubble.",
      tags: ["format", "dialogue"],
      body: `## The format

Put each spoken line in its own paragraph, as the speaker's name, a colon, and the line in double quotes:

- Tohm: "You are late."

Add an acting note in brackets after the name when the line needs one:

- Tohm (not turning round): "You are late."

The reader shows these as dialogue bubbles with the right portrait. Any name works, including one-off speakers such as *Examiner* or *Villager*.

## What goes around the lines

Plain paragraphs between lines are stage direction: what the player does, what the camera or the level shows. Keep them short.

Bold marks a thing the player must register: a name on first meeting (**Juno**), an on-screen prompt (**Eat.**), text in the world.

## Three kinds of spoken text

- **Scene line.** Part of a conversation. Written in order, in the format above.
- **Bark.** A one-off line a character says during play: in a fight, walking, in a shop. Write them as a list of five to ten per situation, any order. They must make sense alone and survive being heard twice.
- **World text.** A banner, a plaque, a note. Write exactly what is on it, in bold, and say who wrote it.

## Acting notes worth using

Use a note only when the words could be read two ways. Good notes are physical: *not looking up*, *already leaving*, *holding the fish*. Avoid notes that name a feeling (*sadly*, *angrily*). If the line needs it, rewrite the line.

## Things the reader will not treat as a line

- Two quotes in one paragraph. Split them.
- A line with no speaker. The reader will guess, and may guess wrong.`
    },
    {
      title: "How each chapter is laid out",
      kind: "Format",
      summary: "What the three reading depths and the coloured notes mean in this journal.",
      tags: ["format"],
      body: `## Books

- **Before the game:** the history, told the way people in the world tell it, with where the player can find each piece.
- **Act I:** fifteen main quests in play order, then eleven side jobs. A side job says *Side job* under its title, with where it is and when it opens.
- **Acts II and III:** direction only. One chapter each, to write toward.

## Reading depths

- **Summary:** two or three sentences per quest. Use it to check the shape of the act.
- **Story:** the scene as played, with script lines.
- **Full detail:** adds the writer's notes for each beat: *The world shows*, *Barks*, *Sets up*.

## Notes on a beat

- **The player learns:** what the player knows when the beat ends. If you cannot fill this in, the beat may not be needed.
- **What changes:** what is different in the game afterwards.
- **Writers only:** the truth underneath. The player must not learn it here.
- **New in this draft: your call:** something this journal decided or added that the Original did not settle. Each one is listed again under Open canon calls.`
    },
    {
      title: "Open canon calls",
      kind: "Your decisions",
      summary: "Everything this journal decided, added or changed against the Original. Accept, change or strike each one.",
      tags: ["canon", "decisions"],
      body: `## Spellings used throughout

- **Ovenhold** (some pages say Unhold).
- **Whisker Woods** (some say Whisper Woods).
- **Whisken** (some say Whiskin).
- **Tohm Kyatt** (some say Tom).
- **Mas'eel** (recent pages say Masil).
- **Mur'amar** (also written Mu'Ramar).
- **Brambrake** (first draft: Bramrik).
- **Cedric** (first draft: Cedrick).
- **Prawnhusk** (the first draft's boss fight says Crayhusk).

## Decisions where two versions disagreed

- **Gwen and the faith.** She does not call herself a believer, but has always said her grandmother's kitchen line. That line is the dedication.
- **The Fire Meal.** Gwen cooks it. Nothing shows. It takes hold when she eats it that night with Tohm and Lel Kai.
- **Two exoduses.** The first brought the Whisken to Whisker Woods long ago, where they met the Ant Queen; they went home and forgot. The second brought them back in Tohm's lifetime.
- **Bug.** The lightning thief and the goblin are one character. He steals Gwen's basket.
- **Kap.** He is stranded on a rock mid-pond, and the Prawnhusk comes up from underground.

## Things this journal added

- **"His table, my hands."** The words of Gwen's kitchen line.
- **Ressa at the examination.** One wordless look before the Cook Battle.
- **Offering plates.** Every house leaves a dish out for the insects. They are full and untouched in the first hour, frosted later, and used to spread the Blizzard Meal.
- **The grace "No empty plates."**
- **The empty chair** at Whisken tables.
- **The fifth verse** of the landing song, hummed without words.
- **The pillar puzzle** at Brambrake's gate is kept from the first draft.
- **Oswin was on Tabby Island** and noticed when Tohm left.
- **Cedric's cookies are a second page**, not the Queen's.
- **Lady Kiko** as the default teller of the oldest story.

## Added by the side jobs

- **Ressa in the empty chair**, and the three answers for who the chair is for.
- **The thirteenth Purfox** as the sweet note only Tohm can taste, and a bonus for cooking a recipe to the exact count.
- **The kept bottle** of Healthy Ale: Oswin gives Gwen one, and notices at the end whether she still has it.
- **Momon's grandmother** sang the landing song on the island, before any landing.
- **Momon takes his plate in** and sets it at his own table's empty chair.
- **Mona and Kap's boat.** She asks if it goes somewhere. The boat is named The Chef.
- **Bug's shop**, selling village things lifted back from the caverns.
- **Hinge**, the unfrosted beetle Brambrake is hiding.
- **Cedric's letters**, unopened, under a wages tag in a rounded hand.
- **Residue as a lure.**
- **The gentle man's barley**, and the pendant he takes off. He still has no name.

## Villagers checked against their entries

- **Momon** is the farmer and **Mona** the orchardist who dreams of leaving, as their entries say.
- **Lady Kiko** is written warm and hands-on (she takes Gwen's face in both paws). Her entry calls her a mysterious but trusted presence. Change her lines in Full Plates and The Empty Chair if she should be more distant.

## Left open on purpose

- **Does the Ant Queen die?** Written as in the first draft (she does). See the last quest.
- **Why was there snow** the day young Lillia found the cave?
- **What the Tablemaker was.**
- **Ressa Vale's name** (still a working name).
- **Mur'amar's camp and the night beast** (soft canon; written in full to be judged).
- **Acts II and III** are direction only.`
    }
  ]
};

export const questsCollection: ScriptGuideCollection = {
  id: "quests",
  title: "Quests",
  description: "Act I at a glance: the main quests, the side jobs, and the card to fill in before writing a new one.",
  pages: [
    {
      title: "Act I quest list",
      kind: "Main quests",
      summary: "The fifteen main quests in order, with what each one teaches and what it leaves changed.",
      tags: ["act 1", "structure"],
      body: `## The opening (linear)

- **1. The Final Plate.** Ovenhold. Teaches cooking. *Gwen is a chef.*
- **2. The Road Home.** South road. Teaches movement and combat. *The insects are not themselves.*
- **3. A Fish for the Chef.** Kap's pond. First boss. *Prawnhusk meat; the pond is spoiled.*
- **4. Full Plates.** The village. Opens the hub. *Rumours begin.*
- **5. Cook Battle: Ressa Vale.** The square. Teaches Cook Battles. *Slime gel recipes.*
- **6. The Fire Meal.** The tavern. *Gwen eats a true Magical Meal.*
- **7. A Blizzard in Spring.** The trance. Teaches fire. *Fire and the meal meter.*

## The middle (opens up)

- **8. Tohm's List.** The near woods. Teaches gathering and field recipes. *Residue; frozen brush burns.*
- **9. My Side of the Gate.** North trail. First puzzle. *The north opens.*
- **10. A Goblin Called Bug.** North woods. Two fights. *The caverns open.*
- **11. Management.** Frozen Caverns. First dungeon. *Cedric's charm shop.*
- **12. The Ones Who Hit First.** Far north. *Oswin's shop; "Ask him."*
- **13. Until Sunrise.** Traders' camp. A boss to outlast. *Meals can change people.*

## The end (linear)

- **14. The Oldest Story.** The village under ice. *Lillia's name; the hive opens.*
- **15. The Queen Beneath the Frost.** The hive. Two-phase boss. *The Blizzard Meal page.*

## Side jobs

Eleven, written out after the main quests in the Act I book. See *Act I side jobs* for where each is and when it opens.

## The line through all of it

Each quest hands Gwen one piece of the same sentence: *the cold is a meal, someone cooked it, my teacher knows who.* Check any new quest against that. If it does not move one of those three clauses, it is a side job.`
    },
    {
      title: "Quest card",
      kind: "Template",
      summary: "Fill this in before writing any quest, main or side. If a box stays empty, the quest is not ready.",
      tags: ["template"],
      body: `## The card

- **Name.** Something a villager would call it.
- **Giver and place.** Who asks, where they stand.
- **Why they ask Gwen.** She is a chef and a fighter. Use one or both.
- **Goal.** What the player sets out to do, in one line.
- **Obstacle.** Who or what is in the way.
- **Turn.** The moment it is not what it looked like.
- **Food.** What gets cooked, served, eaten, stolen or refused.
- **The world shows.** Two or three things in the level that tell the story with no words.
- **Lines.** The scene, in script format. Then barks.
- **The player learns.** One fact about the world or a person.
- **What changes.** A recipe, an item, a route, a shop, how someone greets her.
- **Secret touched.** Which entry in the Secrets ledger this goes near, and how close.

## A filled-in card: A Fish for the Chef

- **Giver and place.** Kap, on a rock in his pond.
- **Why Gwen.** He was fishing for her.
- **Goal.** Get Kap off the rock.
- **Obstacle.** Dappleflies; then the thing that ate his boat.
- **Turn.** It is a cave creature and it came up through the floor.
- **Food.** The fish he will not put down; Prawnhusk meat.
- **The world shows.** Bite marks in the hull. Grey water in the middle. Cold coming out of the hole.
- **The player learns.** Something is wrong under the woods.
- **What changes.** A rare ingredient. A ruined pond. Kap gives side jobs.
- **Secret touched.** The caves are freezing. Not said.`
    },
    {
      title: "Act I side jobs",
      kind: "Side quests",
      summary: "The eleven side jobs, where each one is, when it opens, and the one thing it shows. They are written out in the Act I book, after the main quests.",
      tags: ["act 1", "side quests", "structure"],
      body: `## Village

- **The Empty Chair.** Lady Kiko, the square. Opens after the Cook Battle. *What the free chair is for.*
- **Thirteen, Not Twelve.** Tohm, the tavern. Opens after Tohm's List. *He can taste one missing Purfox. Exact recipes last longer.*
- **The Fifth Verse.** A child, the crate stage. Opens after Full Plates. *The landing song is older than the landing.*
- **The Gentle Man.** The loft over the mill. Opens after Until Sunrise. *One small bowl; a pendant taken off.*

## Woods

- **A Plate for Her Lot.** Momon, the farm. Opens after Tohm's List. *The hive is serving the cold on the village's plates.*
- **Kap's New Boat.** Kap and Mona, the pond and the orchard. Opens after A Fish for the Chef. *The boat is not for the pond.*
- **Bug Owes Me Lunch.** The miller and Bug. Opens after A Goblin Called Bug. *Bug's shop.*
- **No Bugs in Here.** Brambrake's house. Opens after My Side of the Gate. *Hinge.*

## North

- **Friends Price.** Cedric, the caverns. Opens after Management. *Nobody reads his letters.*
- **Healthy Ale.** Oswin's workshop. Opens after The Ones Who Hit First. *A recipe, and one bottle to keep.*
- **Wrong Smell.** Cedar and Lyra's camp. Opens after The Ones Who Hit First. *Different cooks, same kitchen.*

## What a side job is for

A side job does not move the main line. It shows one corner of the world the main quests walk past, and it leaves something small behind: a recipe, a shop, a greeting, a plate taken indoors.

## Rules these follow

- Two beats: the ask, and the turn.
- The turn is never a bigger fight. It is the job becoming something other than what was asked.
- Three of them end by not doing the thing: the chair stays taken, the bug stays, the song stays unfinished.
- Each goes near one entry in the Secrets ledger and stops short of it.`
    }
  ]
};

export const loreCollection: ScriptGuideCollection = {
  id: "lore",
  title: "Lore & Secrets",
  description: "The ledgers: who knows what, which objects carry the story, and the history on one page.",
  pages: [
    {
      title: "Secrets ledger",
      kind: "Writers only",
      summary: "Every secret in the story: who knows it at the start, what the player sees of it in Act I, and when it comes out.",
      tags: ["secrets", "spoilers"],
      body: `## Why Gwen's meal is true

- **Truth.** A Magical Meal is true when the cook turns to the Tablemaker for it. Gwen does, in six words, without knowing.
- **Who knows.** Nobody.
- **Act I shows.** The line before every cook. Tohm's ear turning. The cauldron's face.
- **Comes out.** End of Act III.

## What Tohm cooked

- **Truth.** Tohm made the Dark Magical Meal that Lillia ate.
- **Who knows.** Tohm. Lillia. Oswin suspects something near it.
- **Act I shows.** "Have you made it?" unanswered. "It does not matter who."
- **Comes out.** Middle of Act II, from someone else's mouth.

## The second exodus

- **Truth.** Tohm dug up the Cat Cauldron and cooked in it. That drew the Mas'eel to Tabby Island.
- **Who knows.** Tohm. The Cauldron.
- **Act I shows.** The locked door. The pot he never drinks from. A tavern that can leave.
- **Comes out.** Act III. Tohm tells it himself.

## The first exodus

- **Truth.** The Whisken built the Cauldron long ago, lost the island to it once already, buried it and chose to forget.
- **Who knows.** The Cauldron. Nobody living.
- **Act I shows.** The fifth verse. Old pillars under a new gate. "It was always called that."
- **Comes out.** Act III, on Tabby Island.

## The Queen

- **Truth.** The Ice Queen is the Ant Queen, the village's oldest ally, fed the Blizzard Meal by a girl she once sheltered.
- **Who knows.** Lillia.
- **Act I shows.** The whole act is this secret coming out.
- **Comes out.** Last quest of Act I.

## The traders

- **Truth.** Mur'amar and the spice stall are Mas'eel, here for the Cauldron.
- **Who knows.** Mur'amar. Tohm recognises the mark and says nothing. The old Whisken leave the room.
- **Act I shows.** One stretched dot. Questions about the pot.
- **Comes out.** Early Act II.

## Management

- **Truth.** Cedric is paid by someone he has never seen, and handed out cookies made from a second page.
- **Who knows.** Lillia's people.
- **Act I shows.** "Management." The man who becomes a beast.
- **Comes out.** Act II.

## The winged woman

- **Truth.** The thing that gave the first Mas'eel his creed is still under the ground.
- **Who knows.** The Mas'eel's inner circle.
- **Act I shows.** Nothing.
- **Comes out.** Late, if at all.`
    },
    {
      title: "Objects that carry the story",
      kind: "Environmental storytelling",
      summary: "The recurring things in the world that tell the story without a word. Use them again before inventing new ones.",
      tags: ["environment", "motifs"],
      body: `## In every level

- **Offering plates.** A dish of scraps at each back step, left for the insects. *Full and untouched* means the neighbours have stopped coming. *Frosted* means something else is using them. *Empty again* is the last image of the act.
- **Three dots.** The Triad. On door frames, ladles, the Academy seal, Gwen's knife roll.
- **One stretched dot.** The Mas'eel. Where it appears, somebody has been given a gift.
- **The white bloom.** Frost on a shell or a hide. The creature has eaten the Blizzard Meal.
- **Straight lines.** Changed creatures walk north in a line. Ordinary ones wander.

## In the village

- **The empty chair.** One free seat at every table.
- **The banner.** Painted by three people. It is still up, frozen, in quest fourteen.
- **The crate stage.** Where the children act the Tablemaker story.
- **The plate at the forest's edge.** The village's own offering. Watch it across the act.

## In the tavern

- **Gwen's apron on its hook.** Pressed.
- **The big cauldron's iron face.** It moves when nobody is looking: at Gwen's line, at the page.
- **The locked door.**
- **Four spoons.** Tohm tastes everything except the pot.

## Lillia's

- **The lullaby.** Four bars. A child hums it; a boss dances to it.
- **The faery doll.** One wing gone.
- **The purple nightgown.** A strip of it was a bandage.
- **Rounded handwriting.** On every torn page.

## Old Whisken

- **Stone pillars and the kitchen rhyme.** Older than the village.
- **Rope rails and cut steps** in insect tunnels. People used to visit.
- **Cat and ant holding one bowl.** In the hive, the cat is scratched out.`
    },
    {
      title: "History on one page",
      kind: "Timeline",
      summary: "The order things happened in, for checking a line of dialogue against. The player never sees it laid out like this.",
      tags: ["timeline"],
      body: `## Long ago

- Ovenhold and the Faery Realm go to war. It lasts three hundred years.
- Whisken cooks on Tabby Island build the Cat Cauldron. The island rots. **First exodus.**
- Whisken refugees reach a mainland forest, help the Ant Queen seal the Mad Ant King, and are given a share of Whisker Woods.
- The island heals. The Whisken go home, bury the Cauldron, and choose to forget it.

## Year 333

- The Tablemaker cooks between the armies and dies. Both kings eat. The war ends.
- The Triad is taught: Passion, Taste, Love. The Academy is founded.

## Later

- A failed merchant climbs into a hole and comes out with the word FEAST. The Mas'eel begin and take the eastern human kingdom.

## Within living memory

- Young Lillia, lost in Whisker Woods, tends the wounded Ant Queen.
- Tohm Kyatt finds the Cat Cauldron and cooks in it. Tabby Island begins to rot again. He leaves with it in the walking tavern.
- The Mas'eel arrive on the island as traders, then as masters.
- The King of Ovenhold takes the Dragon Knife from the dwarves.
- Tohm wins the royal contest and cooks a glowing meal with the knife. Lillia eats it and tears pages from his book.
- **Second exodus.** Tohm has Lel Kai send boats. The survivors found Whisken Village.
- Tohm writes the Fire Meal and does not cook it.

## Two years ago

- Gwen is placed with Tohm in Whisker Woods.

## Just before the game

- Lillia returns to the Ant Queen with a covered dish.

## Day one

- Gwen passes her examination and takes the cart north.`
    }
  ]
};
