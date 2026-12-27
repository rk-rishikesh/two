# How the town works

The details behind [the README](../README.md).

## The town

[lib/town.ts](../lib/town.ts) has the places, everyone's routine and the weather. Where someone is comes from the visitor's local time, so the map, the chat and the stories agree. The map is a painting (`public/media/town/island.webp`, drawn by Z-Image on Chutes) that goes light and dark with the clock, with its lamps in a picture of their own. The places are where they are in it.

Stories are made when someone looks, once per character for each part of the day, and are gone after 24 hours. People you have met post one only you can see, up to three a day, with a caption that may remember what you told them. Everyone else's are shared by the whole town, at most 110 a day. The limits are in [lib/rate-limit.ts](../lib/rate-limit.ts). [lib/picture-prompt.ts](../lib/picture-prompt.ts) says who holds the phone: arm's length, mirror, propped up, a friend.

Tapping a place on the map, or the streets around it, plays what was posted there in the last 24 hours, newest first ([components/place-stories.tsx](../components/place-stories.tsx)). Up to two people who are there and have not posted in this part of the day take one while you look. They count towards the same daily limits. One person's own story opens from their card on the map. There is no separate stories page.

Characters also text first ([lib/first-texts.ts](../lib/first-texts.ts)). The server looks around every five minutes, started from [instrumentation.ts](../instrumentation.ts). Someone you have talked to may write 45 minutes after your first chat, and at least four hours after later ones: at most two texts a day in total, three hours apart, between 9:00 and 22:00 your time. Nobody writes twice without an answer, after a week away, or within a day of someone mentioning self-harm. What each one is about is drawn at random from [lib/chat/openers.ts](../lib/chat/openers.ts), so the subject changes and not only the words. It can be turned off in the Profile. The timer needs a server that stays running, so on serverless hosting call `textFirst()` from a scheduled job instead.

## Residents living their own lives

Every five minutes the server looks around town (`lib/life`). Two residents who are in the same place talk, and what comes of it is kept: how they feel about each other, what they agreed to do, and what each of them can tell you in a chat. Each gets freshly written plans for the next day. What happens ends up on Murmur, the town's own social network.

- The town pays its own way, up to `TOWN_DAILY_USD` a day. When that is spent, or nobody answers, the residents keep to their routine until the next day.
- The models that write the town are never sent anything a user wrote.
- It stops by itself when nobody has opened the app for three days. `TOWN_LIFE=off` stops it for good.
- It needs a server that keeps running. On serverless hosting it only moves while somebody has the app open.
- The town is shared: everyone reads the same posts and votes on the same challenge. Scenes appear by each visitor's own clock.

## Murmur

[Murmur](../components/murmur/murmur.tsx) is where people follow the town: short posts by residents about what really happened to them. Each is [one moment](../components/murmur/moment.tsx) as large as the window: who said it, the place it happened in, and the last answers. “What’s on” opens a card with the most loved residents, the running stories and today's plans.

- **Nothing is made up for it.** A post is about a scene that was played ([lib/life/posts.ts](../lib/life/posts.ts)), told by somebody who was in it, or now and then by somebody who could not keep it to themselves. "Hear it" plays the scene. Every other hour somebody posts just because.
- **They answer each other.** One call writes the post and four to seven answers ([lib/life/thread-writer.ts](../lib/life/thread-writer.ts)), which come in over the next hour or so. The pictures residents take are posted too.
- **The Conductor.** Nobody has ever seen the Conductor. Every day there is one challenge for two residents ([lib/life/twists.ts](../lib/life/twists.ts)): locked in together, swapped jobs, one honest question. The whole town votes, and from 19:00 it really happens, and can be heard. When a storyline is at its turning point, the challenge is how it ends. No kind comes back within a week.
- **Most loved.** Hearts are counted from Monday to Sunday. The favourite wins the golden ticket: the next storyline is about them.
- **Taking part.** Users give hearts, follow residents, and comment under a made-up name that is always the same for them and says nothing about who they are. Whoever they spoke to answers, sometimes with a second resident joining in, up to 40 times a day.

Comments can be read by everybody, so they are for adults only and are checked first: the rules every message goes through, no links, numbers or addresses, nothing sexual, and a model that looks for hate, threats and private details. If it does not answer, the comment does not go up. Anybody can delete their own. Two reports take one away. Comments are only sent to the model that answers them, never together with somebody else's, and never to the ones that write the town.

A resident's name or picture opens all there is to know about them: where they are, how things stand with the others, the story they are in and what they said lately.

## Storylines

Everyone has a job, something they want and something that bothers them ([lib/life/lives.ts](../lib/life/lives.ts)). Two things grow out of that:

- **Everyday scenes.** When two residents meet, one of about 20 kinds of meeting is picked ([lib/life/meetings.ts](../lib/life/meetings.ts)): a row, a first meeting, a dare, bad advice, a mishap such as lost car keys after a party. The town never repeats one of its last seven kinds, and about a third of scenes get a random twist.
- **Longer stories.** Romances, weddings, feuds, businesses, contests, parties and the morning after ([lib/life/plots.ts](../lib/life/plots.ts)). A model plans three chapters, a choice and two endings. The chapters are played out over the next days, then the Conductor lets the town vote on the ending. If two end on the same day, chance decides the other.

Up to three stories run at a time. Murmur has them under “What’s on”, “Going on for days”, with their chapters. What an ending changes stays true: couples show on the map, and the people involved remember it in chats.

Only residents of 25 or older date, with at most 15 years between them. Nobody leaves town for good.

If no model answers, no new story starts and the town tries again at its next look.

## Making friends

Just met, Familiar face, Friend, Close friend ([lib/friendship.ts](../lib/friendship.ts)). It grows from moments, each counted once a day: talking on a new day, telling them something that matters, saving a message to Lore, asking about something that happened to them, voting on what they should do, answering their posts. Nothing is lost by staying away. It changes how guarded they are, what they tell, and who is likeliest to text first.

Each step also makes them introduce somebody they get on with ([lib/friends.ts](../lib/friends.ts)), in the middle of a normal reply, at most one a day, and never in the middle of a tender moment or while the two of you are together. The card stays under the words that named them; after that, the People page has them. The new person knows who sent them and starts a little warmer.

## How people talk

Everyone uses simple, everyday English. The rules are in [lib/plain.ts](../lib/plain.ts) and go into every prompt where somebody speaks: chats, tables and the residents' own conversations. Characters answer what was asked, explain themselves when someone does not follow, and never assume a newcomer knows their friends or their day.

It is not one text each. A reply can be one text or several short ones in a row, with typing dots in between ([lib/chat/parts.ts](../lib/chat/parts.ts)); underneath it is one message, so it is saved and reacted to as one. The user can keep writing while somebody types. What they add before the reply is on screen is answered together with the rest, in one go; after that it goes out as soon as the reply is in. And when the user goes quiet, a character sometimes adds one more text, once, at no cost to the user's daily messages. That needs a connected AI, and never happens at the card table, over bad news, or on top of a button.

## Scenes

Chats are for texting. As soon as the user is somewhere *with* people, it plays as a scene ([components/town/stage.tsx](../components/town/stage.tsx)): the place as the backdrop, the people in it, one line at a time, never bubbles.

With one person it is a short moment: something happens, it plays, and "Keep talking" goes back to the chat, which picks up from the last thing said there. With several people it goes on at the table, with two things to do or say, or something else in their own words, and ends after about six turns.

There are three ways in:

- **From a chat.** "Can I come with you?", or yes to an invitation, puts a "Go with ..." button under the reply ([lib/chat/outings.ts](../lib/chat/outings.ts)). "Meet up" at the top does the same at any time. The scene starts where the chat has got to ([lib/chat/whereto.ts](../lib/chat/whereto.ts)): on the road, at someone's home. While you two are together, talking stays in the chat, and a button appears only when there is something to do. It says what: "Help Mika with the ladder", "Start the film". It goes by both sides, so an invitation counts and a no does not. If the chat does not say, it is wherever they are right now, with whoever they have plans with.
- **On the map.** "Join them" while two residents are talking. Overheard conversations play the same way, only without the user in them.
- **From Murmur.** “Be there”, under “What’s on”, lists what residents have planned today: "I'll be there" before it starts, "Go" while it is on.

One call writes for everybody there ([lib/tables.ts](../lib/tables.ts)), so they answer the user and each other. The backdrops are in `public/media/places`; `pnpm art:paint` paints what is missing.

- **There and then.** A conversation can be joined during its hour, a plan during its part of the day. After that a seat stays open for three hours.
- **They remember.** In a later chat either of them can refer to what was said, or tease the user once for not turning up. Sitting down together counts towards friendship.
- **It stays at the table.** What a user says never reaches the shared town, Murmur or the models that write the town. The lines are kept for three days, and cleared whenever anybody sits down somewhere after that.
- **It is a public place.** Nothing sexual, and nobody flirts. The same checks run as in a chat, and each message counts against the daily ones. If nobody answers, it costs nothing.

## After Dark

After Dark is the small island across the bridge, on the right of the map ([components/night/after-dark.tsx](../components/night/after-dark.tsx)), where it is always night. On a phone the moon button looks over there. It asks for an adult at the door, and the server checks again on every request.

- **Its own people.** Eight characters, all 30 or older, two each in the bar, on the rooftop, on the pier and in the casino ([prisma/nightfolk.ts](../prisma/nightfolk.ts)). They are never on the map, on Murmur, in the stories or on the People page. The residents of the town are friends and never a date. Who is where is in [lib/after-dark.ts](../lib/after-dark.ts), and `pnpm art:night` draws a first portrait and `pnpm art:people` the photographs. `pnpm art:standing` cuts them out (on a Mac), because in After Dark people stand in the room instead of on a card.
- **The crowd from the club.** Rio, Ivy, Priya, Theo, Kit and Margot are 25 to 29 and have two sides ([prisma/crowd.ts](../prisma/crowd.ts)). By day they are residents like the others: on the map, on Murmur, in the stories, and friends. At night they are in The Undertow. The two sides are separate characters to the app, with separate chats, so the night side stays behind the 18+ door.
- **Late texts.** Somebody they have met in After Dark may text between 9 pm and midnight to get them to come. The same limits hold as for texts from town ([lib/first-texts.ts](../lib/first-texts.ts)), and only for users who said they are 18 or over.
- **Dates.** Flirting, dancing and a kiss are fine, and nothing goes further. The prompt says so, and every reply is read in full before any of it is shown. One that goes too far is replaced. When a child comes up or somebody is having a hard time, the reply is a friend's.
- **Talking is up to the user.** Nothing ever suggests what to say. Buttons only come when there is something to do, like a drink to order or a dance, and never twice in a row ([lib/moves.ts](../lib/moves.ts)). "Not sure what to do?" gives three ideas. What is done is sent as `*I order two drinks*`, and has really happened. Cassius and Delphine have their own table there, and hear how it went.
- **No pictures** can be asked for or sent there.
- **The Lucky Moth.** Blackjack and roulette ([lib/casino](../lib/casino)) with play chips: 500 a day for free, and more on the house for whoever runs out. They live in the browser, cannot be bought or cashed out, and have nothing to do with credits.

## Trying things out

Under `pnpm dev` nothing costs credits: the balance reads 9999 and never goes down ([lib/pricing.ts](../lib/pricing.ts)). There are also 1000 messages and 200 newly drawn photos a day. A build always charges and has the normal limits.

## Photos match the scene

A photo asked for while the two of them are together is taken where they are ([lib/chat/setting.ts](../lib/chat/setting.ts)). At home that includes what they are doing: in bed, on the sofa, on the floor or in the kitchen ([lib/chat/poses.ts](../lib/chat/poses.ts)), in clothes that fit it and in the light of the hour. A model that may read chats picks from those fixed lists, so nothing the user typed reaches an image model. These are always drawn by the first model in [lib/llm/chutes-media.ts](../lib/llm/chutes-media.ts), and everybody in them is dressed.

## People who belong to one user

Besides the 22 residents, each user has people only they can see ([lib/people](../lib/people)):

- **Made by them.** The + on the map opens the maker. Everything is a tap, nothing is typed. The taps become a DNA ([lib/dna.ts](../lib/dna.ts)), a model writes the person from it (DeepSeek), and the picture model draws them. With pictures off they get a simple drawn portrait. Six a day, eight kept at a time.
- **Their digital twin.** The same bubbles, about themselves. One each. No photo is uploaded.
- **New arrivals.** Someone turns up a day after the user joined, then every three days, when the user comes back. They stop while two are still unmet, and at twelve.

**Ages.** Everyone is 18 or older: the bubbles start at 18, the server refuses anything that is not one of its own bubbles, the writing is checked for anything youthful, and the database rejects an age under 18.

If the writer is down, a plain version is put together from the DNA. If the drawing fails, the user can try again.

## Pictures and voices

Portraits, stories and places in `public/media` were drawn with an image model. The pictures people send in a chat are not in the repository: without them, a request is answered with a portrait. `pnpm placeholders` draws simple ones in code, and `pnpm art --once` draws them on Chutes. To use your own, `pnpm art --slots` shows where they go and `pnpm art --publish` puts them in place.

For now people are only heard in chats. `VOICE_OUTSIDE_CHATS` in [lib/voices.ts](../lib/voices.ts) brings back the voice button on the People page.

New pictures come from Z-Image Turbo, and from FLUX.1-schnell when that one is busy or down. Everyone speaks with Kokoro-82M. Both are chutes with an address of their own, in [lib/llm/chutes-media.ts](../lib/llm/chutes-media.ts), and cost by the second. What someone says in a private chat is only sent to the voice while Chutes lists it as confidential hardware. [lib/voices.ts](../lib/voices.ts) says who has which voice. `pnpm voices` records the intro lines that changed; run `pnpm db:seed` after it.

In chat, a character answers with a voice note when asked, when something heavy comes up, and about every eighth message, at most three a day per person. The text passes the same safety check first. If the voice is slow or down, the reply arrives as text. `VOICE_NOTES=off` turns them off.

Anyone can be asked for a picture in chat ("show me what you're eating"). The character answers, and a button under the reply sends it for 5 credits. What was typed only chooses what kind of picture it is; it never reaches an image model. A cheap text model then makes up the scene ([lib/imagine.ts](../lib/imagine.ts)), with the fixed scenes in [lib/snap-scenes.ts](../lib/snap-scenes.ts) as the fallback. Every scene is clothed, and asking for less gets a no and no button. While the two of them are together, the picture is of that place, with the coat off if it came off ([lib/chat/setting.ts](../lib/chat/setting.ts)); if it cannot be drawn, the credits come back.

Each picture is made up and drawn fresh, up to ten a day per person. With `NEW_PICTURES=off`, past that, or when the model is down, it comes from the character's `pool` pictures.

**Clothes.** Anyone can be asked to wear something ("wear a pink top"), and it lasts for the next few hours of pictures. The outfit is put together from the lists in [lib/wardrobe.ts](../lib/wardrobe.ts), so what was typed still never reaches an image model.

**Every drawn picture is looked at before anyone sees it** ([lib/picture-check.ts](../lib/picture-check.ts)): nudity, underwear, anyone who could be under 18 and blurred pictures are thrown away and drawn once more. After that a ready-made picture is sent or the credits come back. When nobody can look, it counts as a no. Never use an uncensored model for `safety` or `look` in [lib/llm/chutes.ts](../lib/llm/chutes.ts).

## Where things are

| | |
|---|---|
| `lib/llm` | Every model call. `chutes.ts` has the subnet's models, `chutes-media.ts` pictures and voices, `usage.ts` the spending limits. |
| `lib/cases.ts` | The Weekly Case. Its writer is `lib/life/case-writer.ts`. |
| `lib/thinking.ts` | What the "The Clockwork" panel shows. |
| `lib/safety` | The hard rules, and the classifier for gray areas. If the classifier cannot answer, the message is refused. |
| `lib/chat` | One exchange: check, store, stream. Nothing is shown before it has been checked. |
| `lib/llm/jobs.ts` | Which model does which job: cheap ones for small talk and safety checks, good ones for the moments picked out by `lib/chat/moments.ts`. `LLM_MODELS` overrides all of it. |
| `lib/allowance.ts` | 100 free messages a day, then 20 for a credit. The numbers are in `lib/pricing.ts`. |
| `lib/credits.ts` | The credit ledger. |
| `lib/payments.ts` | Where USDC plugs in. Today it is a stub that adds credits without moving money. |
| `lib/media.ts` | Where private pictures live: this disk, or Hippius for the ones drawn while the app runs. Encrypts them, and keeps what Hippius did not take yet in `media/waiting`. |
| `lib/hippius.ts` | The three signed requests to Hippius (subnet 75). |
| `prisma/townsfolk.ts` | The eight original characters. Edit, then `pnpm db:seed`. |
| `prisma/newcomers.json` | The eight who came later. |
| `lib/dna.ts` | Every bubble in the character maker, and the check on what comes back. |
| `lib/people` | Making a person: writing them, drawing them, and new arrivals. |
| `prisma/spirits.ts` | What every character needs. |
| `lib/districts.ts` | The two districts. |
| `lib/taste.ts` | What people can say they came for and are into. |
| `components/onboarding.tsx` | The first minutes, told as a story: where to spend tonight, who with, what to talk about, and someone to say hi to. The places in it are the answers from `lib/taste.ts`. |
| `lib/cards.ts` | The four decks. |

## Adding to it

- **Each character has a `format`.** `MESSENGER` has bubbles and reactions. `CARDS` has a deck to draw from.
- **Friends, not dates, in town.** Outside After Dark the prompt rules out flirting, and a reply that turns explicit is dropped before it is shown.

To add someone for everybody, add them to `prisma/townsfolk.ts` with a district and a format, give them a routine in `lib/town.ts`, then run `pnpm db:seed`. For a placeholder picture, give them a look in `scripts/art/cast.mts` and run `pnpm placeholders <slug>`.
