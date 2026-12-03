import type { ScriptGuideCollection } from "./format";

// Voice sheets. One per speaking character: what they want, what they hide, how they talk, lines to copy the
// rhythm from, and what they would never say. A dialogue writer should be able to work from the sheet alone.

export const charactersCollection: ScriptGuideCollection = {
  id: "characters",
  title: "Characters",
  description: "A voice sheet for everyone who speaks in Act I: what they want, what they hide, and how they sound.",
  pages: [
    {
      title: "Gwen",
      kind: "Player character",
      summary: "Twenty-three, from Osul, a fighter who became a chef. Practical, sarcastic, protective, and at home somewhere she has not admitted is home.",
      tags: ["gwen", "main"],
      body: `## Who she is

A soldier's daughter who got into the Academy too young and was handed to its hardest teacher. She has spent two years digging her own turnips and being told the sear was uneven. She is very good and does not quite believe it, because the one person whose opinion she wants has never said so.

## Wants

For Tohm to tell her the truth. Under that: for him to say she is good.

## Hides

How much the village matters to her. That she drinks a little more ale than she should. That the nickname stings because she is afraid it is all she is.

## Does not know

Why her cooking works.

## Voice

- Short sentences. Starts in the middle of a thought.
- Deflects feeling with a practical remark or a joke at her own expense.
- Talks to herself when alone, the way people do on a road they know.
- Describes fights as kitchen work: joints, string, shell, sear.
- Swears by vegetables, if at all.

## Lines

- "I'm off duty. I'm holding a potato."
- "It's an ingredient that used to be a monster."
- "Shell's thick on top. Soft underneath. Same as any prawn."
- "Can we do the part where we talk now?"
- "It's medicinal."

## Never

- Makes a speech about what she believes.
- Calls herself the Young Flame.
- Says "I love you" to Tohm. She brings him a seal and puts it by his knife.`
    },
    {
      title: "Tohm Kyatt",
      kind: "Mentor",
      summary: "The most famous chef alive and a hard, proud teacher. He has done two terrible things, been thanked for one of them, and raised a student to do what he is afraid to.",
      tags: ["tohm", "main", "whisken"],
      body: `## Who he is

A Whisken who can taste sweetness, which no other cat can, and who has spent his life chasing a flavour nobody has tasted. Critic, teacher, legend. He lives in a tavern that walks, cooks in a pot with a face, and has not cooked a magical dish since the night a princess ate one.

## Wants

To know whether what he made that night could ever have been good. He wrote the Fire Meal to find out and cannot bring himself to cook it.

## Hides

He cooked Lillia's meal. He dug up the Cat Cauldron and cost his people their island. He is proud of Gwen past bearing.

## Voice

- No contractions. "You are late", never "You're late".
- States facts and gives orders. Almost never asks a question he does not know the answer to.
- Praise arrives as an instruction, a lowered standard, or a thing done when nobody is looking.
- When he is frightened he gets shorter. When he is lying he tells the truth and stops early.
- Criticism is exact: the cut, the heat, the minute it came off.

## Lines

- "You are late."
- "Those people judged it. These people will eat it. Find out which is harder."
- "It is seasoned correctly."
- "I knew what was needed. The forest provided. Do not make it mystical."
- "You fight badly hungry."
- "One day."

## How he says he cares

- Her apron, pressed, on its hook.
- "My student is a chef", said to the square and not to her.
- Every blanket in the tavern.
- A shopping list in place of an apology.

## Never

- Says "well done", "sorry" or "I was afraid".
- Explains himself unasked.
- Drinks from the big cauldron.`
    },
    {
      title: "Juno",
      kind: "Friend",
      summary: "Gwen's oldest friend and sparring partner from Lel Kai's training yard. Finds everything exciting, including the dangerous parts.",
      tags: ["juno", "ally"],
      body: `## Who she is

Trained to fight alongside Gwen. Arrives late, over a fence, with a weapon. She is the one person Gwen does not have to manage.

## Wants

A good fight and her friend back.

## Job in the story

She is who Gwen thinks out loud to. When Gwen needs to work something out, put Juno in the scene and have her ask the obvious question.

## Voice

- Fast, delighted, physical. Teaches by hitting.
- Turns worry into a dare.
- Asks the blunt question Gwen is avoiding.

## Lines

- "Kap says you set yourself on fire at dinner. Do it again."
- "Good. That's the best time to hit things."
- "You've got a magic power that runs on dinner. Of course you have."
- "Does fighting an ice ballerina count as dance training? I'm asking seriously."

## Never

- Is frightened for herself.
- Lets Gwen sulk.`
    },
    {
      title: "Kap",
      kind: "Villager",
      summary: "A Whisken fisherman who gives things away and dreams of sailing somewhere. The kindest person in the game, with no sense of danger at all.",
      tags: ["kap", "whisken", "villager"],
      body: `## Wants

To give Gwen a fish. Then, one day, to see what is past the horizon.

## Job in the story

He is what the village is at its best, and the first thing the cold spoils. His pond stays ruined after the act.

## Voice

- Cheerful understatement. The worst news comes in the same tone as the weather.
- Talks about insects as old acquaintances.
- Gets quiet exactly once, and it should frighten the player.

## Lines

- "Gwen! You're back! Don't come in!"
- "I was getting you a fish. Then something ate the boat."
- "They never used to bite. They used to sit on my hat."
- "That's not from here."

## Never

- Blames anyone.
- Puts down the fish.`
    },
    {
      title: "Lel Kai",
      kind: "Ally",
      summary: "A faery general who trained Gwen and Juno and once sent boats for the Whisken. Formal, exact, and an old friend of Tohm's who knows less than he thinks.",
      tags: ["lel kai", "faery", "ally"],
      body: `## Wants

Order, and the safety of people he has taken responsibility for.

## Hides

Nothing. He believes he saved the Whisken at a friend's request and has never asked why the friend knew to ask.

## Voice

- Complete, courteous sentences. A soldier's dryness.
- Compliments by comparison to his own troops.
- Sits to eat. Always.

## Lines

- "Your student fights like one of mine and cooks like one of yours. I am not sure which of us should apologise."
- "In our telling, our king ate first. I do not insist on it."

## Never

- Raises his voice.
- Eats standing.`
    },
    {
      title: "Ressa Vale",
      kind: "Rival",
      summary: "The Academy's other prodigy: precise where Gwen is instinctive. She is what Gwen would be without Tohm. Working name.",
      tags: ["ressa", "rival"],
      body: `## Wants

To understand why Gwen got the distinction. She is not jealous. She cannot stand not knowing.

## Voice

- Full sentences, correct terms, no jokes.
- Never unkind. Says what she means and is surprised when it lands hard.
- Questions end flat, without a question mark's lift: "Where is that in the syllabus."

## Lines

- "They gave you the distinction. I'd like to see why."
- "You are not."
- "That is a monster."
- "I want a rematch. That is a compliment. I'm told I should say so."

## Never

- Cheats, gloats or sulks.
- Cooks something she has not practised.`
    },
    {
      title: "Brambrake",
      kind: "Villager",
      summary: "A sour Whisken builder who walled off the north and calls it his side. A voice behind a gate until he chooses to open it.",
      tags: ["brambrake", "whisken", "villager"],
      body: `## Wants

To be left alone. Under that: for nothing to get past him.

## Job in the story

He saw it coming first and did the one thing he knows how to do. He is right about the danger, wrong about the answer, and he opens the gate when it counts.

## Voice

- The shortest lines in the game. "No." is a full reply.
- Wins arguments by repeating the last thing he said.
- Never concedes. Does the decent thing while insisting he is not.

## Lines

- "Go away."
- "My side of the gate."
- "I appear to have done exactly that."
- "Different bug."
- "Go get eaten."
- "Well? In! All of you! Wipe your feet!"

## Never

- Says please, thank you or "you were right".
- Is seen before the gate opens.`
    },
    {
      title: "Bug",
      kind: "Nuisance",
      summary: "A small goblin who throws lightning and steals lunch. Half the village thinks he is an insect because of his name. He is just hungry.",
      tags: ["bug", "goblin"],
      body: `## Wants

Something to eat that is not frozen. His cave back.

## Voice

- Answers in one word when he can: "Yeah." "No."
- Cocky until hit, then loudly wronged.
- Says "finders" as if it were law.

## Lines

- "So are we fighting or what?"
- "That's MY basket now. Finders."
- "I was HUNGRY. You try eating a frozen frog."
- "Yeah. Go poke it."

## Never

- Explains his name. He does not see what there is to explain.`
    },
    {
      title: "Cedric the Grunt",
      kind: "Merchant",
      summary: "A skeleton with a spear, a helmet and, unfortunately, employment. Surrenders quickly and sells charms at prices he sincerely thinks are fair.",
      tags: ["cedric", "merchant", "skeleton"],
      body: `## Wants

To keep his job, whatever it is. To make a sale.

## Hides

He has never met Management. He is frightened most of the time.

## Voice

- Guard-post formality that collapses under one question.
- Sales patter with the confidence taken out.
- Honest about everything a moment too late.

## Lines

- "I am guarding this hallway."
- "Management."
- "I'm a grunt. It's practically in the title."
- "For a reasonable fee. A substantial fee."
- "They were promotional."
- "I knew afterward."

## Never

- Lowers a price without being threatened.
- Means any harm.`
    },
    {
      title: "Oswin",
      kind: "Elder",
      summary: "An old Whisken alchemist in the far north who brews Healthy Ale and worked out what the cold is before anyone. He has been watching Tohm for twenty-five years.",
      tags: ["oswin", "whisken", "elder"],
      body: `## Wants

To know what Tohm Kyatt did. He would rather be wrong.

## Voice

- Unhurried. Lets a silence do the work.
- Answers a question with a better question.
- Dry about his own ale.

## Lines

- "It isn't a curse. Nobody is casting anything. They are eating it."
- "And before he wrote it?"
- "Not everyone has Tohm Kyatt's history."
- "Ask him."
- "You look like you need one, which is the wrong reason to drink it."

## Never

- Accuses. He only asks.`
    },
    {
      title: "Cedar and Lyra",
      kind: "Allies",
      summary: "Two northerners who have been fighting the cold for weeks and attack Gwen on sight. Cedar is blunt, Lyra is quick. They are right to be suspicious.",
      tags: ["cedar", "lyra", "allies"],
      body: `## Want

To stop people vanishing off the north road.

## Voice

- **Cedar:** few words, flat statements, says the uncomfortable thing.
- **Lyra:** quick, watchful, calls instructions.
- One finishes the other's reasoning, never the other's sentence.

## Lines

- Lyra: "Basket on the ground! Step away from it!"
- Cedar: "That's what worries us."
- Lyra: "That's not the cold kind."
- Cedar: "No. That's something else."

## Never

- Apologise for the arrow.`
    },
    {
      title: "Mur'amar",
      kind: "Antagonist",
      summary: "A gentle, beautiful Mas'eel envoy the village knows as a spice trader. He never forbids, never hurries and never stops giving. He is here for Tohm's cauldron.",
      tags: ["muramar", "mas'eel", "antagonist"],
      body: `## Wants

The Cat Cauldron and the rest of the book. He would much prefer to be given them.

## Voice

- Soft, warm, slow. Uses Gwen's name and title.
- His word is "deserve".
- Serves and never eats.
- Never lies. Chooses which true thing to say.

## Lines

- "You've worked hard. You deserve to rest."
- "Things are only things."
- "Your teacher. Does he still cook in that great pot of his?"
- "He tells you so little. Does that seem fair to you?"

## Never

- Threatens.
- Says no.`
    },
    {
      title: "Princess Lillia",
      kind: "Antagonist",
      summary: "The princess of Ovenhold who wanted wings. Seen in Act I only as a child in a cave and a young woman with a covered dish. She believes she has never hurt anyone.",
      tags: ["lillia", "antagonist", "spoilers"],
      body: `## Wants

To be magic. To give the people she loves what she was given.

## Believes

That what she ate was a gift, and that what she cooks is one.

## Voice

- Gentle, bright, a little formal: a lonely child who learned to talk from adults.
- Says "let me" and "for you".
- Never raises her voice. Never needs to.

## Lines

- "You saved me. Let me do something for you."
- "I've read about you. I hoped you'd come."
- "Nobody asked me if I wanted it either. And look."

## Never

- Gloats or threatens.
- Thinks of herself as the villain. Write her so the player would have fed her too.`
    },
    {
      title: "The Village",
      kind: "Voices",
      summary: "Lady Kiko, Momon, Mona and the unnamed Whisken of the square. How villagers talk, for barks and small scenes.",
      tags: ["villagers", "whisken", "barks"],
      body: `## How Whisken villagers talk

- About food first. "Have you eaten?" is hello.
- About insects as neighbours: "the beetles", "her lot", never "monsters".
- Teasing is affection. Nobody is praised without being told off for something.
- Bad news is passed sideways, at the table, between songs.

## Named

- **Lady Kiko.** The village's leader and protector. Sets every table herself. Takes your face in both paws. Hums a verse she has no words for. She does not ask; she tells you to ask.
- **Momon.** Farmer. Rooted in the land and the harvest, and in doing things the way his mother did. Will tell you which army burned the old trees. Calls Gwen "Chef" to annoy her.
- **Mona.** Orchardist, young, reserved. Speaks rarely and exactly, and never about herself. Loves her family and watches the stream where it leaves the woods. Her lines are short and end early: "You." "I'd act surprised. I'd also act pleased."

## Barks

- "You're thin. Did they feed you in that city?"
- "No empty plates."
- "Something's frightened them. That's all it is."
- "She's ours." "She's from Osul." "She's ours."
- "He put your apron out. Don't tell him I saw."`
    }
  ]
};
