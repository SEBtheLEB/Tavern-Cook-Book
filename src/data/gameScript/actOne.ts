import type { ScriptChapter } from "./format";

// Act I as the player plays it: fifteen main quests (the side jobs are in sideJobs.ts), each cut into beats. A beat's scene is what the player does, sees
// and hears. Its notes say what the level shows without words, the barks to write, and what the beat sets up.

export const actOneChapters: ScriptChapter[] = [
  {
    id: "gs-act1-final-plate",
    title: "The Final Plate",
    subtitle: "Prologue · Ovenhold, the Academy · Teaches cooking",
    summary: "Gwen sits her final examination alone, in a hall built to make cooks feel small. She passes. Nobody she cares about is there to see it.",
    scope: "act1",
    lore: ["Gwen", "Imperial Culinary Academy of Ovenhold", "Ressa Vale", "Ovenhold"],
    beats: [
      {
        title: "One station, one hour",
        scene: `Open on Gwen's hands. A knife roll being untied. Three dots stamped in the leather.

Pull back: the examination hall of the Academy. Forty stations, thirty-nine of them empty and covered. A long table of examiners in grey. A sand clock taller than a person.

The player cooks Gwen's exam dish, start to finish. This is the cooking tutorial, and Gwen does not need it, so the prompts are the examiner's dry remarks and never a lesson.

Examiner (reading from a list): "Candidate Gwen of Osul. Field placement, two years. Supervising chef..."

Examiner (a pause, the smallest sigh): "Kyatt."

Examiner: "You may begin. We are not here to be impressed."

Before the first cut, Gwen mutters something too quiet for the hall to hear. The player hears it.

Gwen (under her breath): "His table, my hands."

She cooks boar. It is not a clever choice and she knows it. It is the first thing Tohm ever let her serve.`,
        notes: `### The world shows

- Portraits of past graduates up the walls. One frame near the top holds a cat in a chef's coat, the only one not smiling.
- The examiners eat seated. One of them is a faery and has brought his own chair.
- Gwen's station is scarred from use. The others are polished.

### Barks (examiner, during cooking)

- "The sear is even. Someone has been shouting at you."
- "You taste as you go. Good. Most of them pray instead."
- "Boar. In the capital. Brave."

### Sets up

The muttered line. It must be heard here, treated as nothing, and heard again at every cook she does all game.`,
        learns: "How cooking works. That Gwen is good, that her teacher is famous, and that the Academy does not like him.",
        draftCall: "Gwen's kitchen line. The lore says she dedicates her cooking in the Tablemaker's name but gives no words. This draft writes it as 'His table, my hands.', handed down from her grandmother. Gwen has always assumed 'his' meant her grandfather. Replace the wording freely; what matters is that it is short, said every time, and that she does not know what it is."
      },
      {
        title: "The seal",
        scene: `The examiners taste in silence. One of them goes back for a second bite and pretends he has not.

Examiner: "Passed. With distinction, which I am required to say aloud."

A seal is pressed into her palm: three dots in bronze. Somebody at the back says the nickname.

Voice from the gallery: "The Young Flame!"

Gwen (not turning round): "Please don't."

She walks out through a corridor of students who want to be her. The player is free to stop and talk. Nobody here knows her well enough to say anything real.

At the gate a cart is waiting for the road north. Gwen looks at the seal, puts it in her basket under a turnip, and climbs on.

Gwen (to the driver): "Whisker Woods. If we make it by the feast I'll cook for you."`,
        notes: `### The world shows

- Her basket. It is the inventory, and the first thing she puts in it is the most important object she owns, under a vegetable.
- A second candidate is waiting to go in as she leaves: sharp uniform, knives laid out by size. They look at each other. Neither speaks.

### Sets up

The other candidate is Ressa Vale. No name yet.`,
        changes: "Gwen is now a qualified chef. Cooking is unlocked everywhere.",
        draftCall: "Ressa at the exam. The earlier writing introduces Ressa at the Cook Battle. This draft gives the player one wordless look at her here so the rivalry has a start."
      }
    ]
  },
  {
    id: "gs-act1-road-home",
    title: "The Road Home",
    subtitle: "Main quest · Whisker Woods, south road · Teaches movement and combat",
    summary: "Gwen walks the last mile home through a forest she knows by heart, and it is wrong in small ways. Then a beetle she has stepped around for two years tries to kill her.",
    scope: "act1",
    lore: ["Whisker Woods", "Gwen", "Dappleflies", "Feast of Full Plates"],
    beats: [
      {
        title: "Small wrong things",
        scene: `The cart leaves her at the forest's edge. Late afternoon. Feast lanterns are already strung between the trees, unlit.

The player walks. Nothing attacks. The path is safe and Gwen talks to herself the way people do on a road they know.

Gwen: "Two years and nobody's fixed that bridge."

Then the forest starts handing her things to notice.

A back step with a chipped dish of scraps on it. Full. Untouched.

Gwen: "Huh. Somebody's not hungry."

A cluster of pale eggs under a log, each the size of a fist. Then another, in the open, on the path.

Gwen: "That's... a lot of those."

Dappleflies over the stream, hanging in the air in a tight ball when they ought to be spread along the water.`,
        notes: `### The world shows

- Offering plates full at three houses in a row. Do not explain them. The Feast explains them later.
- Egg clusters get closer to the path the nearer she is to the village.
- No birdsong after the bridge. The player may not notice. The sound mix should.

### Barks (Gwen, walking)

- "If Tohm asks, the exam was easy."
- "Home. Well. The placement. Home."
- "I'm going to eat a potato the size of my head."

### Sets up

Every interactable here is optional. A player who reads them all arrives at the first fight already uneasy.`,
        learns: "Movement, interacting, the basket. That Gwen knows this place, so when she is puzzled the player should be."
      },
      {
        title: "They don't do that",
        scene: `A stag beetle the size of a dog is sitting in the road. Gwen sighs and goes to step round it, the way she has a hundred times.

It charges.

Combat tutorial: dodge, light attack, heavy attack. Gwen's lines carry the teaching.

Gwen (dodging): "Hey! We KNOW each other!"

Gwen (after the first hit lands): "All right. All right. Sword it is."

Two more come out of the brush. When the last one drops, it does not die like an animal. It shudders, gets up slowly, and walks off into the trees in a straight line, heading north.

Gwen watches it go.

Gwen: "...They don't do that."`,
        notes: `### The world shows

- The beetles' shells have a thin white bloom on them, like frost on a window. It is the first frost in the game and nobody remarks on it.
- All three leave in the same direction.

### Sets up

The Whisken way of talking about insects: "we know each other". Enemies in this act are neighbours behaving wrongly.`,
        learns: "Combat basics. The insects are not themselves.",
        secret: "They are being called north, to the hive, to carry food. The straight line is the Queen."
      }
    ]
  },
  {
    id: "gs-act1-fish-for-the-chef",
    title: "A Fish for the Chef",
    subtitle: "Main quest · Kap's pond · First boss: the Prawnhusk",
    summary: "Kap went out on the pond to catch Gwen a welcome-home fish and cannot get back. Something that belongs in the deep caves comes up through the pond floor.",
    scope: "act1",
    lore: ["Kap", "Kap's Pond", "Prawnhusk", "Dappleflies", "Gwen"],
    beats: [
      {
        title: "Stuck",
        scene: `Shouting from off the path. Kap's pond: a wide green pool with one flat rock in the middle, and Kap standing on it with a fishing pole and no boat. The boat is in pieces along the bank.

Kap (waving, delighted): "Gwen! You're back! Don't come in!"

Gwen: "Kap. Why are you on a rock."

Kap: "I was getting you a fish. For the feast. Then something ate the boat."

Gwen: "Something ate the..."

Kap: "It's fine! I've still got the fish!"

He holds it up. It is a very good fish.

Dappleflies boil up off the water between them. The player clears them from the bank, then crosses on the wreckage.`,
        notes: `### The world shows

- Bite marks in the boat's hull, far too big for anything that lives in a pond.
- The water is cloudy grey at the middle, clear at the edges. The mud has been pushed up from below.

### Barks (Kap, during the fight)

- "Behind you! No, the other behind!"
- "I'd help but I'm holding the fish!"
- "They never used to bite. They used to sit on my hat."`,
        learns: "Ranged enemies, crossing water. Kap is the kindest person in the game and has no sense of danger."
      },
      {
        title: "What came up",
        scene: `Gwen reaches the rock. The pond goes still. Then the floor of it lifts.

A **Prawnhusk** breaks the surface: armoured, pale, blind-eyed, a cave thing blinking in daylight. It should be a mile underground.

Kap (quietly, for once): "That's not from here."

Boss fight. It burrows and erupts; the player reads the mud. Gwen talks through it the way a cook would.

Gwen: "Shell's thick on top. Soft underneath. Same as any prawn."

When it falls, it does not walk away like the beetles. It is simply dead, and enormous.

Kap: "Is it true what they say about the meat?"

Gwen (already taking out her knife): "Let's find out."

Kap gives her the fish anyway. She takes both.`,
        notes: `### The world shows

- The hole it came through stays open at the bottom of the pond. Cold comes up out of it. Kap's breath fogs when he leans over.
- Its shell has the same white bloom as the beetles, thicker.

### Sets up

- **Prawnhusk meat** goes in the basket as a rare ingredient. The Fire Meal needs it.
- The pond is damaged and stays damaged until after the act. Kap fishes from the bank from now on and is sad about it.`,
        learns: "Boss patterns. Rare ingredients come from bosses.",
        changes: "Kap's pond is spoiled. Kap becomes the first villager who gives side jobs.",
        secret: "Nothing drove the Prawnhusk up. The caves below are freezing and it was looking for warm water."
      }
    ]
  },
  {
    id: "gs-act1-full-plates",
    title: "Full Plates",
    subtitle: "Main quest · Whisken Village · The feast and the hub",
    summary: "The village has hung a banner. Tohm has not come out of the kitchen. Gwen cooks her exam dish for everyone she loves, and under the music people are swapping bad news.",
    scope: "act1",
    lore: ["Whisken Village", "Feast of Full Plates", "Tohm Kyatt", "Living Tavern", "Gwen", "Kap"],
    beats: [
      {
        title: "The banner",
        scene: `Dusk. The lanterns are lit. Long tables run the length of the village, and over them hangs a banner painted by at least three different people:

**WELCOME HOME, CHEF GWEN**

**AND HAPPY FEAST**

**TO EVERYONE, NOT JUST GWEN**

The village mobs her. This is the hub introduction: the player is walked past every stall and face by people who are pleased to see her.

Momon: "Chef! We have to call you Chef now. It's the law."

Gwen: "It is not the law."

Lady Kiko (taking her face in both paws): "You're thin. Did they feed you in that city?"

At the far end of the square stands a tavern on two enormous chicken legs, folded under it like a hen on a nest. Smoke from the chimney. The sound of chopping.`,
        notes: `### The world shows

- A crate set up as a stage. Children in paper crowns rehearsing a play with a table in it.
- One free chair at every table.
- A plate on the ground at the forest's edge, heaped, with a lantern beside it. Nothing has touched it.
- At the edge of the market, a neat little spice stall nobody remembers being there last year. The stallholder wears a pendant: one stretched dot.

### Barks (villagers)

- "Not just Gwen! We were very clear on the banner!"
- "Tohm's been at that stove since noon. Won't say what for."
- "He put your apron out. Don't tell him I saw."`,
        learns: "The hub: who lives here, who sells what, where the tavern is. Gwen is loved."
      },
      {
        title: "You are late",
        scene: `Inside the tavern. Low beams, hanging herbs, one great cauldron at the back with a face worked into the iron. Tohm Kyatt at the board, chopping. He does not turn round.

Tohm: "You are late."

Gwen: "The exam ran long."

Tohm: "The exam does not run long. Candidates run long."

Gwen sets the bronze seal on the board beside his knife. The chopping stops for exactly one stroke. Then it goes on.

Tohm: "Hm."

Gwen: "That's it? Hm?"

Tohm: "Your apron is on the hook. The village is hungry. Cook what you cooked for them."

Gwen: "The exam dish? Out there? Tonight?"

Tohm (finally looking at her): "Those people judged it. These people will eat it. Find out which is harder."`,
        notes: `### The world shows

- Her apron is pressed. It has been hanging there a while.
- Tohm tastes from four pots while they talk, a spoon for each. He never goes near the big cauldron.
- A door at the back of the kitchen with a heavy lock. It does not open this act.

### Sets up

Tohm's voice. He gives orders, corrections and facts. Warmth shows only in what he does: the apron, the missed stroke.`,
        learns: "Who Tohm is, in one conversation.",
        secret: "He has been cooking since noon because he could not sit still."
      },
      {
        title: "Serving the square",
        scene: `The player cooks the exam dish again, bigger, with villagers handing over ingredients and opinions. Then carries plates. Each table is a short conversation.

When the last plate is down, Tohm comes to the tavern door, wiping his paws, and says to nobody in particular, loud enough for the whole square:

Tohm: "My student is a chef."

Cheering. He goes back inside before anyone can look at him.

The feast runs. The children's play. Kap telling the Prawnhusk story with his arms. And between the songs, at one table after another, people lean in and lower their voices.

Villager: "Road north's got frost on it. In spring."

Villager: "My cousin's hives walked off. Walked. In a line."

Villager: "Something's frightened them. That's all it is."

Gwen carries the last of it into the kitchen.

Gwen: "They're saying there's frost on the north road."

Tohm's knife stops. This time it does not start again.

Tohm: "Who is saying."`,
        notes: `### The world shows

- The play: a child Tablemaker cooks at a crate, a child king kneels far too hard. Every adult mouths the last line with them.
- The plate at the forest's edge is still full when the lanterns burn down.

### Sets up

- Rumours as the quest board. Each whispered line is a lead the player can follow tomorrow.
- Tohm stopping. He does it twice in this quest. The first time is pride. The second time is fear.`,
        learns: "Serving, the village's faces. Something is wrong to the north and Tohm knows what frost means.",
        changes: "The village hub is open. Rumours begin."
      }
    ]
  },
  {
    id: "gs-act1-cook-battle",
    title: "Cook Battle: Ressa Vale",
    subtitle: "Main quest · The square · Teaches Cook Battles",
    summary: "The Academy's other prodigy arrives uninvited and challenges Gwen in front of her own village. Gwen wins with an ingredient no trained chef would touch.",
    scope: "act1",
    lore: ["Ressa Vale", "Gwen", "Cook Battle", "Slime Gel", "Tohm Kyatt"],
    beats: [
      {
        title: "Uninvited",
        scene: `Second night of the feast. A stranger walks into the square in a spotless Academy coat with a knife case under one arm. The player has seen her once, at a door in Ovenhold.

Ressa: "Gwen of Osul. I sat the examination an hour after you."

Gwen: "Congratulations?"

Ressa: "They gave you the distinction. I'd like to see why."

Gwen: "I'm off duty. I'm holding a potato."

Ressa: "Three rounds. Taste, technique, presentation. Unless your teacher only taught you one."

From the tavern door, without looking up from the bowl he is drying:

Tohm: "She will do it."

Gwen: "I didn't say..."

Tohm: "You were going to."`,
        notes: `### Barks (crowd)

- "Is this allowed at a feast?" "It is now."
- "My money's on ours." "She's not ours, she's from Osul." "She's ours."

### Sets up

Ressa's voice: complete sentences, no jokes, never unkind. She is not a villain. She is what Gwen would be without Tohm.`,
        draftCall: "Ressa Vale is still marked as a working name in the lore. This draft keeps it. If she gets a new name, it changes here and in the World Guide."
      },
      {
        title: "Three rounds",
        scene: `The Cook Battle system, taught round by round. The village judges.

**Taste.** Ressa's plate is perfect. Gwen's is good. Ressa takes it.

**Technique.** Timing and knife work. The player can win this one cleanly. One all.

**Presentation.** Ressa plates like a painting. Gwen looks at her own board and has nothing that will beat it.

She looks in her basket instead. Under the seal, under the turnip: a jar of **slime gel** from the road.

Ressa: "You are not."

Gwen: "It reduces. If you're patient."

Ressa: "That is a monster."

Gwen: "It's an ingredient that used to be a monster."

The player cooks a slime reduction: a glaze, glass-clear, that holds the light. The square goes quiet when the plate goes down.

Ressa tastes it. She says nothing for a long moment.

Ressa: "Where is that in the syllabus."

Gwen: "It isn't. He made me eat what I killed."`,
        notes: `### The world shows

- Tohm watches the whole battle from the door and leaves before the result, so that he is not seen to care about it.

### Barks (Tohm, if the player loses a round)

- "Do not look at me. I am not cooking."

### Sets up

- Monster parts are ingredients. This is the game's whole loop, taught as a joke.
- Ressa leaves in the morning and tells Gwen she wants a rematch. She means it kindly and does not know how to say so.`,
        learns: "Cook Battles: three scores, and that the basket can turn one.",
        changes: "Slime gel recipes unlock. Ressa becomes a recurring rival."
      }
    ]
  },
  {
    id: "gs-act1-fire-meal",
    title: "The Fire Meal",
    subtitle: "Main quest · Tohm's tavern · The recipe he would not cook",
    summary: "Tohm gives Gwen a recipe in his own hand and tells her it is a final lesson. She cooks it. Nothing happens. Later that night she takes one bite, and the room goes away.",
    scope: "act1",
    reveal: "Hidden Truth",
    lore: ["Fire Meal", "Tohm Kyatt", "Gwen", "Prawnhusk", "Lel Kai", "Cat Cauldron", "Magical Meals"],
    beats: [
      {
        title: "One more lesson",
        scene: `After the square empties. Tohm is waiting in the kitchen with a single sheet of paper, folded small, soft at the creases.

Tohm: "A chef with a seal thinks she is finished. So. One more."

He holds it out. He does not let go at once.

Gwen (reading): "Fire Meal. This is your writing. I've never seen this one."

Tohm: "No."

Gwen: "It wants Prawnhusk. You couldn't have known I'd..."

Tohm: "I knew what was needed. The forest provided. Do not make it mystical."

Gwen: "Have you made it?"

Tohm: "I wrote it."

Gwen: "That's not what I asked."

Tohm: "Then cook it, and you will know something I do not."`,
        notes: `### The world shows

- The paper has been folded and unfolded many times. There is an old scorch mark at one corner.
- Tohm's other paw is flat on the board, pressing down, the whole conversation.

### Sets up

"Have you made it?" He never answers this question. Gwen asks it three times across the act.`,
        secret: "Tohm wrote the Fire Meal after the night with Lillia, trying to work out on paper what he got wrong. He has been too afraid to cook it. He believes the recipe is the dangerous part."
      },
      {
        title: "Nothing happens",
        scene: `The player cooks the Fire Meal. It is the hardest cook so far and Tohm does not help. He sits on a stool by the door with his back half to her.

Before the first cut:

Gwen (under her breath): "His table, my hands."

Tohm's ear turns. That is all.

The dish comes together. It is red and gold and smells of smoke and something sweet. Gwen sets it on the board.

It sits there. It does not glow.

Gwen: "Was it meant to do something?"

Tohm looks at the plate for a long time.

Tohm: "It is seasoned correctly."

Gwen: "Tohm."

Tohm: "It is late. Cover it. We eat with Lel Kai."

He goes out to fetch more wood. There is plenty of wood.`,
        notes: `### The world shows

- When Gwen says her line, the iron face on the big cauldron is, for two frames, looking at her. Do not draw attention to it.
- Tohm, outside, standing with one paw on the tavern wall. The player can see him through the window if they look.

### Sets up

Play his disappointment as relief and grief at once. He thinks it failed. He is glad it failed. He wanted it to work more than anything.`,
        learns: "Recipe cooking with rare ingredients.",
        secret: "It worked. This is the first true Magical Meal in living memory, and the reason is the six words she said before she picked up the knife. Nobody in the room knows.",
        draftCall: "When the meal shows itself. Earlier versions differ on whether Gwen cooks the Fire Meal and when the trance comes. This draft: she cooks it, nothing visible happens, Tohm hides what he feels, and it takes hold only when she eats it at the table. A plain-looking plate makes his mistake believable."
      },
      {
        title: "One bite",
        scene: `The long table inside the tavern, late. Three places. **Lel Kai**, a faery officer with grey in his hair, has come for the feast and sits very straight, as he always does.

Lel Kai: "Your student fights like one of mine and cooks like one of yours. I am not sure which of us should apologise."

Tohm: "Neither. She is insufferable already."

They talk over her head about roads and the north. The covered dish is in front of Gwen. The player is given one prompt, and no reason not to.

**Eat.**

Gwen takes a bite.

Gwen: "Oh. That's actually..."

The sound drops out of the room. Lel Kai's mouth is moving. Tohm has stood up so fast his chair is falling, and it is falling very slowly.

Tohm (from a long way off): "Gwen. Gwen! What did you..."

Snow is coming down across the table. Then there is no table.`,
        notes: `### The world shows

- The candle flames lean toward her the moment before she bites.
- Tohm's face as the chair falls: the only time in Act I the player sees him openly afraid.

### Sets up

Cut straight to the trance. No fade, no loading screen if it can be helped.`,
        changes: "Gwen has eaten a true Magical Meal. Fire is unlocked from here on.",
        secret: "Tohm thinks this is Lillia happening again. Everything he does for the rest of the act comes from that."
      }
    ]
  },
  {
    id: "gs-act1-blizzard-in-spring",
    title: "A Blizzard in Spring",
    subtitle: "Main quest · The trance, then the tavern · Teaches fire",
    summary: "Gwen is in somebody else's memory: a snowstorm, a cave, a child and something huge and hurt. She wakes with fire in her hands, a teacher who will not explain, and a friend who thinks it is brilliant.",
    scope: "act1",
    reveal: "Hidden Truth",
    lore: ["Fire Meal", "Princess Lillia", "Ant Queen", "Juno", "Tohm Kyatt", "Gwen"],
    beats: [
      {
        title: "Somebody else's snow",
        scene: `White. Wind. Gwen up to her knees in snow, in Whisker Woods, with blossom still on the trees under the ice.

Gwen: "It's spring. It was spring an hour ago."

Her hands are warm. Then they are alight.

Fire tutorial, played inside the memory: burn through a frozen thicket, light dead braziers to find the path, hold a flame to keep the cold meter from filling. There are no enemies. The storm is the enemy.

The path leads to a cave mouth. Inside, the wind stops, and somebody small is humming.

A child in a purple nightgown kneels in the dark with her back to the player, a stuffed faery doll beside her. She is tearing a strip off her hem. In front of her, filling the cave, something huge is breathing. The player sees a curve of shell, a long split in it, a leg thick as a tree.

The child ties the strip over the wound, clumsily, still humming.

From outside, men's voices, far off and frightened:

Voices: "Princess! Princess!"

The child turns round. The player never sees her face.`,
        notes: `### The world shows

- A mark scratched on the cave wall by the entrance: a child's drawing of a winged figure. It will be in the hive at the end of the act, under ice.
- The lullaby. Four bars. It must be simple enough to recognise when a boss hums it ten hours later.

### Sets up

Everything here is evidence. Gwen can describe it afterwards and does not understand any of it: a girl, an insect, a nightgown, a word.`,
        learns: "Fire: burning obstacles, lighting, warmth.",
        secret: "The memory is the Queen's, held in the food chain of the forest. Gwen saw it because a true Magical Meal shows what is real. The Prawnhusk in the dish came up from the Queen's own caves."
      },
      {
        title: "Tohm does not explain",
        scene: `Morning. Gwen wakes on the bench by the hearth under every blanket in the tavern. Tohm is in a chair he has plainly not left.

Gwen: "There was snow. There was a girl in a cave with a... Tohm, my hands were on fire."

Tohm: "You fainted. Rich food, a long road."

Gwen: "I didn't faint. Somebody shouted 'Princess'."

His whole body goes still.

Tohm: "You will not cook that recipe again without telling me."

Gwen: "So it did do something."

Tohm: "I said what I said."

Gwen: "Have you made it? Is this what happened when you..."

Tohm: "Eat your breakfast."

He leaves. On the table where he was sitting: a breakfast, and beside it, a list in his handwriting.`,
        notes: `### The world shows

- The blankets. He carried them down himself; one is from his own bed.
- The Fire Meal page is gone from the board. He has taken it back.

### Barks (Tohm, if the player presses the dialogue again)

- "No."
- "I am busy."
- "Ask me when I am less busy." (He is polishing a clean pot.)`,
        learns: "Tohm knows what the word 'princess' means and will not say.",
        changes: "The list becomes the next quest."
      },
      {
        title: "Juno thinks it's brilliant",
        scene: `Behind the tavern. **Juno** vaults the fence with a practice sword over one shoulder, a day late for the feast and not sorry.

Juno: "Kap says you set yourself on fire at dinner. Do it again."

Gwen: "I didn't set myself... I don't know how I did it."

Juno: "Good. That's the best time to hit things. Come on."

Fire in combat, taught as a sparring match. Juno calls the lesson as she attacks.

Juno: "Hold it and swing! No, HOLD it. You're letting go like it's hot."

Gwen: "It IS hot!"

Juno: "Not to you, apparently!"

When the meter runs out mid-swing the flame dies and Juno puts her on the ground.

Juno (offering a hand): "So it runs out. What fills it back up?"

Gwen looks at the tavern.

Gwen: "...Eating."

Juno: "You've got a magic power that runs on dinner. Of course you have."`,
        notes: `### Sets up

- The loop: Fire Meal portions fuel fire. Portions need ingredients. Ingredients are out there.
- Juno is the one person Gwen can say anything to. Use her whenever Gwen needs to think out loud.`,
        learns: "Fire in combat, and that it is fuelled by eating Fire Meal portions.",
        changes: "Fire attacks and the Fire Meal meter are unlocked."
      }
    ]
  },
  {
    id: "gs-act1-tohms-list",
    title: "Tohm's List",
    subtitle: "Main quest · The woods around the village · The gathering loop",
    summary: "Tohm will not talk, but he has written a shopping list, which is as close as he gets. Gwen spends a day finding it all and comes back with something that was not on it.",
    scope: "act1",
    lore: ["Tohm Kyatt", "Purfox", "Sunchee", "Slime Gel", "Healthy Ale", "Fire Meal", "Whisker Woods"],
    beats: [
      {
        title: "Two boar, thirteen Purfox, four Sunchee",
        scene: `The list, in Tohm's small hard handwriting:

- Boar meat, two cuts. *Not the shoulder.*
- Purfox, thirteen. *Thirteen. Count.*
- Sunchee, four. *From the east hill, in the morning.*
- Turnips.
- Herbs. *You know which.*
- Slime gel. *Since you are so proud of it.*

Nothing else. No explanation.

Gwen: "He took the recipe away and gave me the ingredients for it. That's him saying sorry. That's as good as it gets."

The open loop of the game, in one quest. The woods are the larder: the player hunts, digs, picks and fights for each line, in any order.

Each find teaches a small recipe at the nearest fire. Slime gel and herbs brew a **healing ale**. A crushed Purfox with honey and Sunchee makes a **battle snack** that hits harder for a minute.

Gwen (drinking): "It's medicinal."`,
        notes: `### The world shows

- Sunchee only where morning light reaches the hill. Come at noon and they are shut.
- Purfox in the thorn brakes. Something has been eating them before her: stems bitten clean, tiny scorch marks on the leaves.
- Offering plates at the outlying farms: full, and now rimed white.

### Barks (Gwen, gathering)

- "Thirteen. Not twelve. He'll count."
- "Not the shoulder, he says. As if I'd bring the shoulder."
- "One ale. For health. Oswin says it's healthy, it's in the name."`,
        learns: "Gathering, hunting, field recipes: ales heal, snacks boost.",
        changes: "Field cooking is unlocked at any campfire."
      },
      {
        title: "The boar that wasn't right",
        scene: `The second boar is the wrong size. It is the wrong colour too: bristles tipped white, breath smoking in warm air. When it charges, the ground it crosses frosts over behind it.

Mini-boss. Ordinary hits slide off the frost on its hide. Fire does not.

When it is down, Gwen crouches to butcher it and stops. Lodged in its jaw is a smear of something half-eaten, glittering, cold enough to burn her fingers.

Gwen: "That's not snow. That's... sauce?"

She smells it. Her face changes: she knows this the way you know a voice.

Gwen: "Somebody cooked this."

She scrapes the residue into an empty jar and it frosts the glass from the inside.

North of here the brush is frozen solid across the path, a wall of white thorn. Fire clears it. Behind it, the trail runs on toward a part of the woods she knows well, and there is something built across it that was not there two years ago.`,
        notes: `### The world shows

- The boar's tracks come from the north in a straight line.
- Around the place it fed: a ring of dead frozen grass, and in the middle a few crumbs of something pale. An offering plate, licked clean, upside down.

### Sets up

- **Residue** as an item. It is evidence now and a crafting material later.
- The smell. Gwen recognises a cook's hand in it and cannot place whose. It is close to Tohm's and she does not let herself think that yet.`,
        learns: "Some enemies need fire. The cold is something creatures have eaten.",
        changes: "Frozen brush can be burned. The northern trail opens as far as the gate.",
        secret: "The residue is the Blizzard Meal, carried out of the hive on the feet of insects and left where animals feed. The Queen is spreading it, and her workers are using the Whisken's own offering plates to do it."
      }
    ]
  },
  {
    id: "gs-act1-my-side-of-the-gate",
    title: "My Side of the Gate",
    subtitle: "Main quest · The north trail · Brambrake, a thief and a very old lock",
    summary: "A villager has walled off half the forest and will not come out. While Gwen is arguing with a gate, something small and fast robs her and goes under it.",
    scope: "act1",
    lore: ["Brambrake", "Brambrake's Gate", "Bug", "Triadic Faith", "Whisker Woods", "Gwen"],
    beats: [
      {
        title: "Go away",
        scene: `A gate. It is ridiculous: twice the height of the trees, timber and stone and iron, across a road Gwen has walked a hundred times.

She knocks. Nothing. She knocks harder.

Gwen: "Brambrake! I know you're in there!"

A voice from somewhere behind the wood. The player cannot find where.

Brambrake: "Go away."

Gwen: "Brambrake?"

Brambrake: "No."

Gwen: "That is very obviously you."

Brambrake: "Then you should recognise when I don't want to talk."

Gwen: "The bugs are attacking people."

Brambrake: "Not in here."

Gwen: "Kap's pond is ruined."

Brambrake: "Kap should move."

Gwen: "I need to get into the north woods."

Brambrake: "My gate."

Gwen: "Not your forest."

Brambrake: "My side of the gate."

Gwen: "You can't claim half of Whisker Woods by putting a door in front of it!"

Brambrake: "I appear to have done exactly that."

Silence. He has gone.`,
        notes: `### The world shows

- No gap, knothole or window gives a view of him. The player should try. He stays a voice until he chooses otherwise.
- The gate is new work bolted onto something much older: three weathered stone pillars stand beside it, half swallowed by the timber.
- A dish of scraps outside the gate. Even Brambrake leaves a plate out.

### Sets up

Brambrake is not a coward and not a villain. He saw what was coming before anyone and built the only thing he knows how to build.`,
        learns: "The north is shut, and by whom."
      },
      {
        title: "The thing called Bug",
        scene: `Back in the village the rumour has changed. Everyone is talking about **Bug**.

Villager: "Bug hit the miller."

Villager: "Bug's throwing lightning again."

Villager: "Bug stole my lunch. Laughed at me."

Gwen (gripping her sword): "So now they're using lightning."

Villager: "Who?"

Gwen: "The bugs!"

Villager: "What bugs?"

Gwen leaves before the conversation can become useful.

She tracks scorch marks and bitten Purfox stems back toward the gate, basket on her arm. A flash of blue between the trees. Something small hits the basket at a run, and it is gone from her arm.

Gwen: "HEY!"

A small shape with her basket over its head goes flat and slides under Brambrake's gate, through a gap a cat could not use.

Gwen (at the gate): "Brambrake! Something just went under your gate with my basket!"

Brambrake: "No bugs in here."

Gwen: "I watched it!"

Brambrake: "Different bug."`,
        notes: `### Barks (villagers, the Bug rumour)

- "Bug blew a tree in half. Nice tree, too."
- "Don't leave food out. Well. Do, for the feast. But not for Bug."
- "Somebody ought to have a word with Bug's mother."

### Sets up

The player loses the basket: no inventory, no ale, no snacks, until the next quest. Keep it short. It makes them want it back as much as Gwen does.`,
        changes: "The basket is stolen. The Fire Meal ingredients are in it.",
        draftCall: "Two versions of this thief exist: a lightning insect that steals the magic ingredients and runs north, and a goblin named Bug whom Gwen mistakes for an insect. This draft makes them one. Bug the goblin steals the basket, and the rumours do the rest."
      },
      {
        title: "First, Passion",
        scene: `Gwen stops shouting at the gate and looks at what it is built on.

Three stone pillars, each carved with a worn mark, each able to turn. Faded ribbons in the branches above: one red, one green, one blue. A carving of a pot under three dots. A cracked plaque she has to scrape the moss from.

**First, Passion.**

**Then, Taste.**

**Lastly, Love.**

Gwen: "It's the rhyme. It's just the kitchen rhyme."

The first puzzle. Turn the pillars to red, then green, then blue. The marks light. Under the ground something very old groans, and the gate, all of Brambrake's timber with it, swings open.

Brambrake is standing right behind it: a broad, sour Whisken with a hammer in his belt, staring at his own gate.

Gwen: "You put a puzzle on your gate?"

Brambrake: "I didn't build that part."

Gwen: "Then it isn't your gate."

Brambrake: "It is on my side."

Gwen: "Nobody owns Whisker Woods."

He steps out of her way and points north.

Brambrake: "Go get eaten."

Gwen: "Thank you."`,
        notes: `### The world shows

- The pillars are Whisken work, far older than a village founded twenty-five years ago. Nobody in the scene remarks on it.
- Beyond the gate, six paces in: an egg cluster. So much for no bugs.

### Sets up

The Triad order as a key. It opens old Whisken doors for the rest of the game, and one day it is the wrong answer.`,
        learns: "Environmental puzzles. The Triad's order opens old doors.",
        changes: "The north woods are open. Brambrake can now be seen and spoken to.",
        secret: "The pillars date from the first Whisken settlement here, the one nobody remembers. Brambrake built his gate on that spot because it felt like where a gate should be.",
        draftCall: "The pillar puzzle is in the first Act I draft and missing from the revised opening. This draft keeps it, because it is the one place the player uses the Triad with their hands. Drop this beat if you cut it on purpose."
      }
    ]
  },
  {
    id: "gs-act1-goblin-called-bug",
    title: "A Goblin Called Bug",
    subtitle: "Main quest · The north woods · Bug, then Thairrott",
    summary: "Gwen corners the lightning-throwing horror she has been hunting for days and it is a small goblin with her basket. What he was running from is standing in front of a cave.",
    scope: "act1",
    lore: ["Bug", "Thairrott", "Gwen", "Whisker Woods", "Frozen Caverns"],
    beats: [
      {
        title: "You're not a bug",
        scene: `Blue light through the trees. Gwen has no basket and no ale and is in no mood.

Gwen: "Got you. All right, you horrible little..."

A goblin jumps out from behind a rock. Short. Green. Armour that does not match. Lightning crawling between his fingers. Her basket on his back like a pack.

They look at each other.

Gwen: "...You're a goblin."

Bug (offended): "Yeah."

Gwen: "Are you Bug?"

Bug: "Yeah."

Gwen: "Your name is Bug."

Bug: "Yeah."

Gwen: "You're not a bug."

Bug: "No."

Gwen shuts her eyes.

Bug: "So are we fighting or what?"

Gwen: "Give me a second. I'm going back over several conversations."

Bug attacks.`,
        notes: `### Sets up

Play the fight fast and a bit silly: he teleports in short crackling hops and taunts. He is the first enemy who talks.

### Barks (Bug, fighting)

- "Too slow, chef lady!"
- "That's MY basket now. Finders."
- "Ow. OW. That one was rude."`,
        learns: "Fast enemies, lightning tells."
      },
      {
        title: "What Bug was running from",
        scene: `Bug goes down on his backside and throws the basket at her.

Bug: "Fine! Take it! It's all weird cold meat anyway!"

Gwen (checking it): "You ate my Purfox."

Bug: "I was HUNGRY. Everything up here's frozen. You try eating a frozen frog."

Gwen: "Why not go somewhere that isn't frozen?"

Bug points. Through the trees: a cave mouth, and snow drifting out of it into the spring air.

Bug: "'Cause that's my cave. Was my cave. Then the cold ones moved in, and they put THAT on the door."

In front of the cave, a heap of bones and dead roots.

Gwen: "It's a pile of bones."

Bug (already leaving): "Yeah. Go poke it."`,
        notes: `### The world shows

- The insects in this clearing walk in a wide curve around the bone pile. Even they do not go near it.
- Snow on the wind. Gwen stops. She has stood in this snow before, in a memory that was not hers.

### Sets up

Bug becomes a recurring nuisance and, later, a seller of things he has stolen. He is not evil. He is hungry, like everything else in the north.`,
        changes: "The basket is back. Bug will turn up again."
      },
      {
        title: "Thairrott",
        scene: `The bones stand up.

**Thairrott**: the skeleton of some great beast, roots threaded through its ribs and knotted at every joint, skull crowned with broken branches. It was dead and at rest. Something has grown into it and is wearing it.

Boss fight. It hits like a falling building. Its joints are held by frozen root: burn a joint and it sags, burn them all and the spine is bare.

Gwen (rolling clear): "Roots at the knees. Roots at the neck. It's a roast. Find the string."

When the last knot burns through, the whole thing comes apart and is only bones again. The roots that held it pull back into the cave like something drawing in a breath.

Cold pours out of the entrance. Gwen stands in it.

Gwen: "The cave. The snow. I've been here."

Gwen: "No. She's been here."`,
        notes: `### The world shows

- The roots are not rotten. They are healthy, frozen, and purposeful, like rope.
- Old Whisken rope rails at the cave mouth, rotted through, and steps cut to Whisken size. People used to visit.

### Sets up

Gwen reads fights as butchery and cooking. Write her combat lines that way throughout: joints, string, shell, sear.`,
        learns: "Target weak points with fire.",
        changes: "The Frozen Caverns are open.",
        secret: "Thairrott was raised by a scrap of the Blizzard Meal fed to the roots. The Queen did not make a monster. She posted a door guard, the way a household would."
      }
    ]
  },
  {
    id: "gs-act1-management",
    title: "Management",
    subtitle: "Main quest · The Frozen Caverns · Cedric the Grunt",
    summary: "Under the forest is a kingdom at work, and nothing in it is eating. In a side passage a skeleton with a spear and a job stops Gwen and asks her business.",
    scope: "act1",
    lore: ["Frozen Caverns", "Cedric the Grunt", "Ant Queen", "Charms", "Gwen"],
    beats: [
      {
        title: "This is a kitchen",
        scene: `The first dungeon. Tunnels of ice-sheathed root. Chambers stacked with eggs to the roof. Lines of insects going one way, every one of them carrying something: seed, meat, fruit, a whole frozen fish.

None of them stops to eat.

Gwen (watching a line go past): "They're not raiding. They're stocking."

The player follows the supply lines deeper. Fire melts doors of ice and has to be kept fed. Side rooms hold stores sorted like a pantry: grain here, meat there, each heap dusted white.

Gwen: "Somebody's running this. Somebody's running this like a kitchen."`,
        notes: `### The world shows

- Whisken things, carried off: a feast banner, offering dishes stacked neatly, a child's paper crown. Nothing is smashed. It has been tidied away.
- Workers that pass Gwen do not attack unless she blocks the line. They have a job.
- A carving in the ice beside one doorway: a cat and an ant holding a bowl. Someone has scratched the cat out.

### Sets up

The horror of this place is order. Write it as a well-run household whose owner has changed.`,
        learns: "Dungeon rules: follow the lines, keep the fire fed.",
        secret: "The Queen is doing what she has always done, feeding her people. The Blizzard Meal turned 'her people' into 'only her people'."
      },
      {
        title: "State your business",
        scene: `A side passage. A skeleton in a dented helmet steps out and levels a spear.

Cedric: "Halt! State your business!"

Gwen: "I'm looking for whatever's freezing the forest."

Cedric: "Unauthorised."

Gwen: "Are you guarding it?"

Cedric (a pause): "I am guarding this hallway."

Gwen: "Why?"

Cedric: "Orders."

Gwen: "Whose?"

Cedric (a longer pause): "Management."

Gwen draws her sword. Cedric sighs.

Cedric: "Right."

Short fight. He is trying very hard. When the spear goes skittering off into the dark:

Cedric: "WAIT! I surrender."

Gwen: "You attacked me."

Cedric: "I'm a grunt. It's practically in the title."

Cedric (hands up): "I can be useful. Charms. Upgrades. Very powerful upgrades."

Gwen lowers the sword.

Cedric: "For a reasonable fee."

Gwen raises the sword.

Cedric: "A substantial fee."

Gwen: "CEDRIC."`,
        notes: `### Sets up

- Cedric becomes the charm merchant. He swaps the helmet for a hood and sets up wherever Gwen least wants him. His prices are insulting and he believes they are fair.
- He knows the tunnels. He is the first to say it plainly: the bugs have a Queen, and lately the Queen has gone cold.

### Barks (Cedric, shop)

- "That's the friends price. You'd hate the other one."
- "No refunds. I checked with Management. I am Management now."
- "Careful with that. I'm mostly sure what it does."`,
        learns: "Charms and upgrades. There is a Queen, and she has changed.",
        changes: "Cedric's charm shop opens.",
        secret: "Cedric has never met Management. A note and a bag of coins were left on his grave. He is afraid, like half of what Gwen has fought.",
        draftCall: "Spelling. The first draft writes 'Cedrick', the lore entries 'Cedric'. This draft uses Cedric."
      }
    ]
  },
  {
    id: "gs-act1-ones-who-hit-first",
    title: "The Ones Who Hit First",
    subtitle: "Main quest · The far north woods · Cedar, Lyra and Oswin",
    summary: "Two strangers attack Gwen on sight because she smells of Tohm's cooking. Their elder tells her what the cold really is, and then asks more about her teacher than about the Queen.",
    scope: "act1",
    lore: ["Cedar", "Lyra", "Oswin", "Tohm Kyatt", "Dark Culinary Arts", "Healthy Ale", "Gwen"],
    beats: [
      {
        title: "Wrong smell",
        scene: `Beyond the caverns the woods are worse: animals with frost in their fur, a road with a cart left standing on it and nobody near.

An arrow hits the tree beside Gwen's head.

Lyra (from cover): "Basket on the ground! Step away from it!"

Gwen: "I'm from the village! I'm a chef!"

Cedar (coming in from the side, blade out): "That's what worries us."

Two-on-one fight. It cannot be won and is not meant to be: it ends when Gwen, out of patience, sets her own sword alight to make them back off, and they do, very fast.

Lyra: "That's not the cold kind."

Cedar: "No. That's something else."

Gwen (breathing hard): "Can we do the part where we talk now?"`,
        notes: `### The world shows

- Their camp has no offering plate. They have stopped leaving food out, and they are the only people in the act who have.
- Cedar's arm is bandaged with a strip that has frosted stiff.

### Sets up

Cedar is blunt, Lyra is quick. They finish each other's reasoning, not each other's sentences. They are right to be suspicious and wrong about Gwen.`,
        learns: "People up here have been fighting this for weeks."
      },
      {
        title: "Ask him",
        scene: `**Oswin**'s workshop: a hut full of stills, jars and labelled ale. An old Whisken alchemist, sharp-eyed, in no hurry.

Gwen tells him all of it. The pond. The boar. The caverns. Last, and unwillingly, the Fire Meal and the girl in the snow. She puts the jar of residue on his bench.

He does not laugh. He opens the jar, smells it, and closes it.

Oswin: "It isn't a curse. Nobody is casting anything. They are eating it."

Gwen: "Eating what?"

Oswin: "A meal. Scraps of one. It goes in at the mouth and it changes what it feeds."

Gwen: "I said that. I said somebody cooked this."

Oswin: "Yes. You would know the hand, wouldn't you. Where did Kyatt learn that recipe of yours?"

Gwen: "He wrote it."

Oswin: "And before he wrote it?"

Gwen: "What's that supposed to mean?"

Oswin: "Your teacher knows more than he says."

Gwen: "Everyone knows more than they say."

Oswin: "Not everyone has Tohm Kyatt's history."

Gwen: "What history?"

Oswin (a smile with nothing in it): "Ask him."

He pushes a bottle across the bench.

Oswin: "Healthy Ale. On the house. You look like you need one, which is the wrong reason to drink it."`,
        notes: `### The world shows

- A shelf of residue jars, dated, going back two months. He was on to this long before the village.
- A sketch pinned over the bench: a pot with a face. He turns it to the wall when he sees her look.

### Sets up

- Oswin's ale and tonics as a shop.
- "Ask him." Gwen now carries the question home. She hates the answer almost as much as she hates Tohm's.`,
        learns: "The corruption is food. Whoever is behind this is a cook.",
        changes: "Oswin's shop opens. Cedar and Lyra mark routes on the map.",
        secret: "Oswin was on Tabby Island. He does not know what Tohm did. He knows Tohm left the night before it started, and he has had twenty-five years to think about that."
      }
    ]
  },
  {
    id: "gs-act1-until-sunrise",
    title: "Until Sunrise",
    subtitle: "Main quest · The traders' camp · A boss you must not kill",
    summary: "A camp of friendly eastern traders has been torn apart by something with paws. Gwen fights it through the night and works out, late, that there is a person in there.",
    scope: "act1",
    lore: ["Mur'amar", "Mas'eel Cult", "Cedric the Grunt", "Dark Culinary Arts", "Gwen"],
    beats: [
      {
        title: "The camp",
        scene: `The traders who kept the spice stall had a camp out here. The tents are in ribbons. Crates of spice are split across the ground, and the trees are scored to the height of Gwen's head.

Gwen: "Bugs don't do this."

Footprints in the frost. Too big. Four toes and a pad.

Gwen: "Dogs don't do this either."

In the one tent still standing, **Mur'amar** is sitting calmly among the wreck, pouring tea. He is beautiful, soft-voiced, dressed in white.

Mur'amar: "Chef Gwen. They speak of you in the village. Sit. You've worked hard. You deserve to rest."

Gwen: "Your camp's been destroyed."

Mur'amar: "Things are only things. One of ours is missing. A gentle man. He ate something he was given, and he has not been himself."

He hands her a cup.

Mur'amar: "Your teacher. Does he still cook in that great pot of his?"`,
        notes: `### The world shows

- Every crate is marked with one stretched dot.
- The traders' table: plates heaped, half of it uneaten, left out.
- Mur'amar never eats or drinks in the scene. He only serves.

### Sets up

Mur'amar's voice: never forbids, never hurries, always gives. His word is "deserve". The player should like him.`,
        learns: "Someone here ate something and changed. The traders are curious about Tohm's cauldron.",
        secret: "Mur'amar is Mas'eel, sent to find the Cat Cauldron. The camp is here because Tohm is.",
        draftCall: "This whole quest is marked soft canon in the lore (the camp, the night boss, who Mur'amar is here). It is written in full so you can judge it. It is the only place Act I shows that the cold is not the only meal going round."
      },
      {
        title: "Not like an animal",
        scene: `Night comes before she finds it. It finds her.

A huge dog-shaped thing, upright when it wants to be, comes through the trees. Boss fight, by moonlight.

It is too strong. Fire drives it back and does not stop it. And partway in, the player is given things to notice: it flinches before it strikes. It pulls a blow that would have landed. Once it turns its head away and makes a sound that is not a growl.

Gwen (backing off, sword up): "You don't want to be doing this. Do you."

The goal changes on screen. It is no longer a health bar. It is the sky.

**Survive until sunrise.**

The player stops attacking and lasts: dodging, burning a line it will not cross, eating snacks to stay on her feet. When light comes through the trees the thing folds up and shrinks, and there is a thin, shaking man on the frost.

Gwen puts her coat over him.

Man: "I didn't hurt anyone? Tell me I didn't."

Gwen: "You didn't. What did you eat?"

Man: "Cookies. A fellow gave them out. Said they were free. Said they'd make me strong."

Gwen: "What fellow."

Man: "Skeleton. Helmet. Very keen."

A long silence.

Gwen: "Cedric."`,
        notes: `### Sets up

- The first boss the player wins by not killing. Remember it at the Queen.
- Back in the caverns:

Cedric: "Oh."

Gwen: "You gave someone magic cookies?"

Cedric: "They were promotional."

Gwen: "He turned into a monster."

Cedric: "There were side effects."

Gwen: "YOU KNEW?"

Cedric: "I knew afterward."

His prices are much more negotiable that afternoon.`,
        learns: "Meals can transform people. Not every enemy should be killed.",
        changes: "Cedric's prices drop. The man returns to the village as a quest giver.",
        secret: "The cookies came with Cedric's 'orders'. They are a second torn page at work, not the Queen's. Lillia is trying more than one recipe on Whisker Woods."
      }
    ]
  },
  {
    id: "gs-act1-oldest-story",
    title: "The Oldest Story",
    subtitle: "Main quest · The village under ice · Tohm tells part of it",
    summary: "Winter arrives in one night and walls off the north. The village elder tells Gwen what the feast is really for. Gwen puts the residue on Tohm's table and does not leave until he gives her a name.",
    scope: "act1",
    reveal: "Hidden Truth",
    lore: ["Ant Queen", "Feast of Full Plates", "Tohm Kyatt", "Princess Lillia", "Recipe Pages", "Dark Culinary Arts", "Whisken Village"],
    beats: [
      {
        title: "The wall of winter",
        scene: `Gwen wakes to shouting. The north sky is white. A front of ice is coming through the forest at walking pace: trees locking solid, the stream stopping mid-fall.

The village hub, changed. Families from the outlying farms crowding the square. Insects coming out of the treeline armoured in crystal.

A defence sequence: hold the north lane while people get through. Juno fights beside her. At the height of it, the great gate up the trail opens from inside and a sour voice shouts down the road.

Brambrake: "Well? In! All of you! Wipe your feet!"

When it is over, the ice has stopped at the edge of the village. It has not gone back.`,
        notes: `### The world shows

- The feast lanterns frozen mid-swing.
- The plate at the forest's edge, at last, empty. Something came for it in the night.

### Barks (villagers, after)

- "She's not hiding any more."
- "My mother left a plate out for that Queen every night of her life."
- "Brambrake let us in. Brambrake. Write that down."`,
        learns: "The Queen has stopped hiding. This ends in the hive.",
        changes: "The village is in winter until the act ends. Brambrake's side becomes a refuge."
      },
      {
        title: "What the feast is for",
        scene: `The elder finds Gwen by the frozen well and tells it the old way, plainly, with no play and no crate.

Elder: "You've seen the children do the table and the kings. That's the big story. Ours is smaller."

Elder: "When our people first came to these woods we were starving. So were the ants. They had a king who ate everything they carried home."

Elder: "Their Queen came up and asked for help. We gave it. Together we put him under the deepest root, and she said: share the woods."

Elder: "They turn the soil. We bring in what grows. Each leaves a plate out for the other. That's the feast. That's all it ever was."

Gwen: "And she's the one doing this."

Elder: "She has kept that promise longer than this village has stood. Whatever is in that hive, child, it is not her choice."

Gwen thinks of a split shell and a strip of purple cloth.

Gwen: "No. Somebody she trusted gave it to her."`,
        notes: `### Sets up

- The elder is deliberately unnamed here. Give the scene to whichever villager the player has spoken to most, if the game can track it; otherwise Lady Kiko.
- The elder says "longer than this village has stood" and does not hear what is odd about it.`,
        learns: "The Ant Queen is an old ally, and the feast is her feast too.",
        draftCall: "Who tells this. The earlier draft says 'the village elder' without a name. This draft suggests Lady Kiko as the default."
      },
      {
        title: "There was a princess",
        scene: `The tavern kitchen. Tohm is cooking for sixty refugees and has been all day. Gwen puts the jar of residue on his board, among the onions.

Gwen: "Who was she?"

He keeps chopping.

Gwen: "A girl in a purple nightgown. A doll with wings. Somebody shouting 'Princess'. Who was the girl, Tohm?"

His eyes are on the jar. The frost inside it.

Gwen: "Oswin says to ask you. So I'm asking."

He puts the knife down and sits on the stool by the door. He looks, for the first time, old.

Tohm: "There was a princess."

Gwen waits.

Tohm: "Lillia. Of Ovenhold. She wanted to be a faery more than she wanted to be alive."

Tohm: "Her family wanted to give her magic. A dish was made. It was... a mistake."

Tohm: "There was a book of recipes. Pages were torn from it. They went where she went."

Tohm: "What is cooked from them is not cooking. It takes. Whoever eats it belongs to the one who served it."

Gwen: "Who made the dish?"

Tohm: "It does not matter who."

Gwen: "It matters to me."

Tohm: "One of those pages is under this forest. Something has been fed from it. That is what you need."

He stands and picks up the knife.

Tohm: "Take every portion of the Fire Meal you have. And eat before you go in. You fight badly hungry."`,
        notes: `### The world shows

- The locked door at the back of the kitchen. He glances at it once, when he says "book".
- The big cauldron's iron face is turned to the wall.

### Sets up

Everything Tohm says here is true. Count what he leaves out: who cooked it, whose book it was, the knife, the island. Gwen can tell there is more. So should the player.`,
        learns: "Lillia's name. Recipe pages exist. One is in the hive.",
        changes: "The hive is open. Tohm cooks extra Fire Meal portions before the last quest.",
        secret: "He nearly tells her. If she had asked 'was it you' he would have said yes. She asks 'who', and he takes the way out."
      }
    ]
  },
  {
    id: "gs-act1-queen-beneath-the-frost",
    title: "The Queen Beneath the Frost",
    subtitle: "Final quest of Act I · The hive · The Ice Queen",
    summary: "Gwen goes down into a place she has already seen in someone else's memory and fights an old friend of the village twice: once as a queen, once as a dancer. Then she learns how it was done.",
    scope: "act1",
    reveal: "Major Spoiler",
    lore: ["Ant Queen", "Ice Queen", "Blizzard Meal", "Princess Lillia", "Recipe Pages", "Fire Meal", "Gwen", "Tohm Kyatt"],
    beats: [
      {
        title: "She has been here",
        scene: `The descent. The last dungeon uses everything: fire for the ice doors, the Triad order for an old Whisken lock, charms, ale, snacks.

The deeper it goes, the more it is the cave from the trance: the same roots, the same clicking echo. Then, under a pane of ice by a doorway, a child's scratched drawing of a figure with wings.

Gwen (her hand on the ice): "This is it. I didn't dream it."

Gwen: "She remembered it. I was just there."

Frozen into the wall a little further on: a stuffed faery doll, very old, one wing gone.`,
        notes: `### The world shows

- The pantry rooms are full now. Enough food for years. None of it touched.
- Workers stand aside for Gwen here. They do not attack. They watch.

### Sets up

No dialogue with anyone in this dungeon. It is the one place Gwen is alone, and the quiet is the point.`,
        learns: "The trance was a real memory of this place."
      },
      {
        title: "The Queen",
        scene: `The heart of the hive. She fills it: ancient, plated in ice, forelimbs frozen into blades, her body running back into the nest behind her. Thousands of small things move when she moves.

Along one side of her shell, an old split, long healed.

Gwen: "It was you. In the cave. It was you she..."

The Queen screams and the hive answers.

**Phase one.** The swarm. Beetles, Dappleflies, Prawnhusks coming up through the ice. She raises walls and cuts the arena into rooms. Blizzard wind puts out any ordinary flame.

The player eats a Fire Meal portion. The sword lights. For the first time she flinches.

Gwen: "Thick on top. There's always somewhere soft."

Burn the walls, break the bladed limbs, drive her to the centre. The last blow cracks the ice shell top to bottom.

She goes still. For one second it looks finished.`,
        notes: `### The world shows

- When her summoned insects die here, they stay dead. Outside, they got up and walked north. This is where north was.

### Sets up

Hold the stillness a beat longer than is comfortable before phase two.`,
        learns: "The Ice Queen is the Ant Queen, and the creature from the trance."
      },
      {
        title: "The dancer",
        scene: `The shell opens. What steps out is tall, thin and nearly elegant: a figure of clear ice with long crystal limbs, standing on its points.

**Phase two.** She does not fight like an insect. She dances. Every turn leaves a frozen trail, every landing a ring of spikes. The fight has a rhythm, and the player has to learn it before they can hit anything: spin, strike, pause, blizzard, leap.

Then, under the wind, a sound. Four bars, hummed.

Gwen stops.

Gwen: "That's her song. The girl's."

The Queen hits her. Gwen goes across the ice on her back and the sword goes the other way. The dancer comes to stand over her.

Gwen: "You remember her."

The Queen stops. One heartbeat.

The player gets one prompt: the last portion.

**Eat.**

Fire. The sword comes back to her hand. The ceiling turns to ice above them both, and Gwen goes straight through the middle of the dance.

Everything stops. One crack runs across the Queen's body, then another, then hundreds. The ice lets go.

Whisker Woods is quiet.`,
        notes: `### Sets up

- The lullaby's four bars are her attack rhythm. A player who hums along will dodge better. Do not say so anywhere.
- The pause when Gwen speaks is the only opening. If the player attacks without speaking, the fight continues.`,
        learns: "Pattern bosses. The Queen was still in there.",
        draftCall: "Does the Queen die? The first draft says she falls and Gwen stands over 'the dead Queen'. This draft keeps that. Given the were-dog quest teaches the player to spare someone, you may prefer that she survives, thawed and diminished. It is a large decision for Act II and it is yours."
      },
      {
        title: "You saved me",
        scene: `Something slides out from under the broken frost. A page. One side of it is warm and the other burns with cold. Across the top, in a careful, rounded hand:

**The Blizzard Meal**

Gwen touches it and the hive is gone.

A second memory, clearer than the first. The same cave, years on, with no snow. The Queen whole and unfrozen, enormous, calm. In front of her a young woman with torn pages turning slowly in the air behind her like moths. She holds out a covered dish. Frost creeps down the lid.

The Queen hesitates.

Lillia (smiling): "You saved me. Let me do something for you."

The Queen lowers her head to eat.

Back in the hive. Gwen is kneeling with the page in her hand.

Gwen: "She didn't beat you. She didn't have to."

Gwen: "You let her in."`,
        notes: `### The world shows

- In the memory, Lillia's face, for the first time. She is not gloating. She means it. That is what makes it frightening.
- A name in the margin of the page, written smaller: *Lillia*.

### Sets up

The Blizzard Meal page is a key item. Gwen will be tempted to cook from it. That is Act II.`,
        learns: "Lillia fed the Queen the meal herself, as a gift. The first recipe page.",
        changes: "The Blizzard Meal page is in the basket. Ice techniques become possible later.",
        secret: "Lillia believes she repaid a debt. In her own mind she has never hurt anyone."
      },
      {
        title: "One day",
        scene: `The thaw starts with one drop from the roof. Outside, branches crack as they warm. The insects stop marching. Some go back underground. Some just stand, like people waking up.

A short walk home through the hub, changed again. Not everything is mended and the game does not pretend it is.

Brambrake opens his gate before she can knock.

Brambrake: "My side survived."

Gwen: "Whisker Woods survived."

Brambrake: "My side especially."

Cedric offers a commemorative discount. It is three per cent. Juno wants to know if fighting an ice ballerina counts as dance training. Kap is back at the bank of his ruined pond with a line in the water.

Evening. The long tables are out again. At the forest's edge someone has set down a plate. Then, one by one, the whole village does.

Gwen sits on the tavern step with a bowl. Tohm comes out and sits beside her. For a long time neither speaks. She lays the Blizzard Meal page on the step between them.

Gwen: "You knew her."

Tohm (looking at the handwriting): "Yes."

Gwen: "You knew what those pages could do."

Tohm: "Yes."

Gwen: "You knew more than you told me."

Tohm: "Yes."

Gwen: "One day you're going to tell me everything."

He looks at the tavern, and the village, and the trees.

Tohm: "One day."

Behind them, through the open door, the iron face on the great cauldron is watching the page.`,
        notes: `### The world shows

- Kap's pond is still grey. The roots are still in Thairrott's cave. The man from the traders' camp still sleeps badly.
- The spice stall is gone from the market. So is Mur'amar.
- Oswin, at the far table, has not taken his eyes off Tohm all evening.

### Sets up

Act II: more pages, a princess in the Faery Realm, and a teacher who has now said "yes" three times and "one day" once.`,
        learns: "Winning cost something. Tohm admits he knew.",
        changes: "Act I ends. The feast now remembers a loss as well as a friendship."
      }
    ]
  }
];
