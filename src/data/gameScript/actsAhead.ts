import type { ScriptChapter } from "./format";

// Acts II and III are not written yet in the Original journal. These two chapters are a direction to write toward,
// built only from what the lore already fixes. Every beat is marked as a draft for the owner to accept or change.

export const actsAheadChapters: ScriptChapter[] = [
  {
    id: "gs-act2-direction",
    title: "Act II: The Kitchen in the Faery Realm",
    subtitle: "Direction, not script · Where the pages lead",
    summary: "Gwen leaves Whisker Woods with one recipe page and a teacher who has promised her the truth later. The pages lead to the Faery Realm, where Lillia is cooking by the hundred and the Mas'eel are carrying the plates.",
    scope: "act2",
    reveal: "Major Spoiler",
    lore: ["Princess Lillia", "Faery Realm", "Mas'eel Cult", "Recipe Pages", "Dark Culinary Arts", "Lel Kai", "Tohm Kyatt", "Gwen"],
    beats: [
      {
        title: "What the lore already fixes",
        scene: `These are settled in the Cook Book and Act II has to respect them.

- **Lillia is in the Faery Realm.** She has a camp there because the land itself holds enough magic to make Dark Culinary dishes in quantity.
- **The Mas'eel supply her.** They want the Cat Cauldron and the rest of Tohm's recipe book in return.
- **Each torn page makes a boss.** One page, one meal, one creature or person changed by it. The Blizzard Meal was the first Gwen found.
- **Tohm thinks the two magics are one.** He believes Gwen's Fire Meal and Lillia's meal are the same thing in different hands.
- **Tohm travels.** The tavern has legs. When Gwen goes, home can come with her.
- **Lel Kai is a faery general** and Gwen's old instructor. The Faery Realm is his home and his responsibility.`,
        learns: "Nothing yet. This page is for writers."
      },
      {
        title: "A shape for the act",
        scene: `**The question of the act:** is what I can do the same as what she does?

**Opening.** The tavern stands up and walks. The village watches it go. Gwen has never seen it move and Tohm treats it as nothing.

**The road.** Each region between the woods and the Faery Realm has one page loose in it and one community that took a gift from a kind stranger. Gwen arrives after the gift every time. The player learns to read the signs before the boss does: heaped plates left uneaten, a single stretched dot, somebody saying "deserve".

**The temptation.** Gwen holds the Blizzard Meal page. It is a recipe and she is a cook. Sooner or later she is in a corner where cooking it would save someone. Let the player choose, and let Tohm's reaction tell them what he is afraid of.

**The Mas'eel.** Mur'amar again, gentler than ever, offering Gwen everything Tohm has withheld: answers, praise, rest. He never lies to her. He only tells her the parts that hurt.

**Midpoint.** Somebody says it to her face: Tohm cooked Lillia's meal. Tohm does not deny it.

**The camp.** Lillia's kitchen in the Faery Realm, at full production. Faeries are eating there. She is delighted to meet Gwen. She has read about her.

**Ending.** Gwen and Lillia cook against each other, and Gwen loses, or wins at a cost, and learns the one thing that matters: Lillia's power answers to Lillia. Gwen's never has answered to Gwen. She does not yet know what it answers to.`,
        notes: `### Scenes worth writing first

- The tavern standing up.
- Gwen alone with the Blizzard Meal page and a lit stove.
- Lillia and Gwen's first conversation. Lillia should be kind, a little lonely, and completely certain.
- Lel Kai finding faeries at Lillia's table.`,
        draftCall: "All of this beat is proposed. It follows from the lore but none of it is written in the Original journal. Keep, cut or replace any part."
      }
    ]
  },
  {
    id: "gs-act3-direction",
    title: "Act III: The Last Table",
    subtitle: "Direction, not script · The island, the pot and the answer",
    summary: "Everything Tohm buried comes up: the island, the Cauldron, the night with the knife. Gwen has to cook the one meal that matters knowing exactly who her teacher is, and finally learns why hers have worked.",
    scope: "act3",
    reveal: "Major Spoiler",
    lore: ["Tabby Island", "Cat Cauldron", "Tohm Kyatt", "Gwen", "Princess Lillia", "Mas'eel Cult", "The Tablemaker", "Triadic Faith", "Whisken People"],
    beats: [
      {
        title: "What has to be paid off",
        scene: `Everything below was planted in Act I. Act III owes the player an answer to each.

- **"Have you made it?"** Gwen asks three times. The answer is the night Lillia ate.
- **"One day."** Tohm's promise on the tavern step.
- **The locked door** at the back of the kitchen, and the pot he never drinks from.
- **The fifth verse** the Whisken hum and cannot sing.
- **Oswin**, who has been watching Tohm for twenty-five years.
- **"His table, my hands."** Six words she has said before every meal in the game.
- **The sealed root** under Whisker Woods, with the Mad Ant King behind it.`,
        learns: "Nothing yet. This page is for writers."
      },
      {
        title: "A shape for the act",
        scene: `**The question of the act:** can you forgive the person who made you, and can you cook for someone who has not earned it?

**The truth.** Tohm tells it himself, to the whole village, before Oswin or the Mas'eel can. The Cauldron. The pulse. The traders it called. The boats. He lets them thank him for twenty-five years and now he stops.

**Tabby Island.** The Whisken go home, or what is left of it. The Mas'eel hold it. The fifth verse is carved on a wall there. The Cauldron wants to go back in the ground and nobody is sure that is a good idea.

**The Cauldron speaks.** It holds every secret of every chef who ever used it, and it can teach anything except the one thing Tohm spent his life wanting. It never could. It tells Gwen so.

**The answer.** Gwen works out what the six words are. The Fire Meal was never the recipe. A Magical Meal is true when the cook gives the credit away. Tohm kept it, Lillia took it, and Gwen has been giving it away since she was a child without knowing to whom.

**The last table.** The final confrontation is a meal. Lillia is not beaten with a sword. She is offered a plate that asks nothing of her, by someone who has every reason to hate her. Whether she eats is the ending.

**Tohm.** He cooks a Magical Meal himself, once, at last, for someone else. It does not have to work. He has to try.`,
        notes: `### Rules for the ending

- Do not explain the Tablemaker. Gwen's answer is something she does, not a speech.
- Tohm is not excused. The village decides what to do with him and it should cost him.
- Lillia is the child in the purple nightgown the whole time. Write her so that the player would have given her the meal too.`,
        draftCall: "All of this beat is proposed. The lore fixes the secrets (Tabby Island, the Cauldron, why Gwen's meal is true). How they come out is open."
      }
    ]
  }
];
