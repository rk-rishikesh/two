# Spirits.world

A small town of AI residents who live, argue and make plans all day, whether or not anyone is watching. Friends text you on The Corner, card readers sit up at The Observatory. For adults, and friendly throughout. Next.js, Postgres, Prisma and open-weight models.

## Run it

Needs Node 24, pnpm and Docker.

```bash
pnpm install
pnpm setup:local   # fills in .env, starts Postgres, migrates, seeds
pnpm dev
```

Put `ANTSEED_GATEWAY` and `ANTSEED_API_KEY` in `.env` for real replies. Without them, replies are scripted and the app says so. [.env.example](.env.example) lists every setting.

## The pictures

Portraits, stories and places in `public/media` were drawn with an image model. The pictures people send in a chat are not in the repository: without them, a request is answered with a portrait. `pnpm placeholders` draws simple ones in code, and `pnpm art` draws them with an Antseed image model (`SNAP_IMAGE_MODELS=z-image-turbo SNAP_IMAGE_MAX_USD=0.0061 pnpm art --once`, about half a cent each). To use your own, `pnpm art --slots` shows where they go and `pnpm art --publish` puts them in place.

For now people are only heard in chats. `VOICE_OUTSIDE_CHATS` in [lib/voices.ts](lib/voices.ts) brings back the voice button on Discover and the sound of the news.

Everyone speaks with Inworld TTS through Antseed, about $0.63 per 1,000 short notes. [lib/voices.ts](lib/voices.ts) says who has which voice. `pnpm voices` records the intro lines that changed; run `pnpm db:seed` after it.

In chat, a character answers with a voice note when asked, when something heavy comes up, and about every eighth message, at most three a day per person. The text passes the same safety check first. If the voice is slow or down, the reply arrives as text. `VOICE_NOTES=off` turns them off.

Anyone can be asked for a picture in chat ("show me what you're eating"). The character answers, and a button under the reply sends it for 5 credits. What was typed only chooses what kind of picture it is; it never reaches an image model. A cheap text model then makes up the scene ([lib/imagine.ts](lib/imagine.ts)), with the fixed scenes in [lib/snap-scenes.ts](lib/snap-scenes.ts) as the fallback. Every scene is clothed, and asking for less gets a no and no button. While the two of them are together, the picture is of that place, with the coat off if it came off ([lib/chat/setting.ts](lib/chat/setting.ts)); if it cannot be drawn, the credits come back.

With `SNAP_IMAGE_MODELS` set, each picture is made up and drawn fresh, up to ten a day per person. Without it, past that, or when the model is down, it comes from the character's `pool` pictures.

**Clothes.** Anyone can be asked to wear something ("wear a pink top"), and it lasts for the next few hours of pictures. The outfit is put together from the lists in [lib/wardrobe.ts](lib/wardrobe.ts), so what was typed still never reaches an image model.

**Every drawn picture is looked at before anyone sees it** ([lib/picture-check.ts](lib/picture-check.ts)): nudity, underwear, anyone who could be under 18 and blurred pictures are thrown away and drawn once more. After that a ready-made picture is sent or the credits come back. When nobody can look, it counts as a no. Never use an uncensored model for `safety` or `look` in [lib/llm/jobs.ts](lib/llm/jobs.ts).

### The town

[lib/town.ts](lib/town.ts) has the places, everyone's routine and the weather. Where someone is comes from the visitor's local time, so the map, the chat and the stories agree. The map itself is drawn by [components/map/city.tsx](components/map/city.tsx).

Stories are made when someone looks, once per character for each part of the day, and are gone after 24 hours. People you have met post one only you can see, up to three a day, with a caption that may remember what you told them. Everyone else's are shared by the whole town, at most 110 a day. The limits are in [lib/rate-limit.ts](lib/rate-limit.ts). [lib/picture-prompt.ts](lib/picture-prompt.ts) says who holds the phone: arm's length, mirror, propped up, a friend.

Tapping a place on the map, or the streets around it, plays what was posted there in the last 24 hours, newest first ([components/place-stories.tsx](components/place-stories.tsx)). Up to two people who are there and have not posted in this part of the day take one while you look. They count towards the same daily limits. One person's own story opens from their card on the map. There is no separate stories page.

Characters also text first ([lib/first-texts.ts](lib/first-texts.ts)). The server looks around every five minutes, started from [instrumentation.ts](instrumentation.ts). Someone you have talked to may write 45 minutes after your first chat, and at least four hours after later ones: at most two texts a day in total, three hours apart, between 9:00 and 22:00 your time. Nobody writes twice without an answer, after a week away, or within a day of someone mentioning self-harm. What each one is about is drawn at random from [lib/chat/openers.ts](lib/chat/openers.ts), so the subject changes and not only the words. It can be turned off in the Vault. The timer needs a server that stays running, so on serverless hosting call `textFirst()` from a scheduled job instead.

### Residents living their own lives

Every five minutes the server looks around town (`lib/life`). Two residents who are in the same place talk, and what comes of it is kept: how they feel about each other, what they agreed to do, and what each of them can tell you in a chat. Each gets freshly written plans for the next day. In the morning there is a paper, with one question for the readers. The votes are counted from 19:00, and the resident then does what won.

- It only uses Antseed sellers who charge $0, pinned, so the writing can never cost anything. They have daily limits (40 to 250 requests each), and a day needs roughly 60. When the best writer (GLM 5.3 Flash) is busy, the others in `LIFE` in `lib/llm/jobs.ts` take over. When nobody answers, the residents keep their routine.
- Free sellers are never sent anything a user wrote. Chats stay on the paid models.
- It stops by itself when nobody has opened the app for three days. `TOWN_LIFE=off` stops it for good.
- It needs a server that keeps running. On serverless hosting it only moves while somebody has the app open.
- The town is shared: everyone reads the same paper and votes on the same question. Scenes appear by each visitor's own clock.

**Channel Six** (`lib/life/news.ts`) turns the same events into a news programme at 8, 13, 18 and 22, by each visitor's own clock. Omar reads it, Ash does the weather, and residents are heard saying lines they really said. Free models write it. It plays with captions and no sound while `VOICE_OUTSIDE_CHATS` is off. On, each programme is recorded once for everybody, about two to three cents a day in all.

### Storylines

Everyone has a job, something they want and something that bothers them ([lib/life/lives.ts](lib/life/lives.ts)). Two things grow out of that:

- **Everyday scenes.** When two residents meet, one of about 20 kinds of meeting is picked ([lib/life/meetings.ts](lib/life/meetings.ts)): a row, a first meeting, a dare, bad advice, a mishap such as lost car keys after a party. The town never repeats one of its last seven kinds, and about a third of scenes get a random twist.
- **Longer stories.** Romances, weddings, feuds, businesses, contests, parties and the morning after ([lib/life/plots.ts](lib/life/plots.ts)). A free model plans three chapters, a choice and two endings. The chapters are played out over the next days, then the paper lets users vote on the ending. If the paper has another question that day, chance decides.

Up to three stories run at a time. The Storylines button on the map lists them, with their chapters so far. What an ending changes stays true: couples show on the map, and the people involved remember it in chats.

Only residents of 25 or older date, with at most 15 years between them. Nobody leaves town for good.

If the free models are out of requests, no new story starts and the town tries again at its next look.

### Making friends

Just met, Familiar face, Friend, Close friend ([lib/friendship.ts](lib/friendship.ts)). It grows from moments, each counted once a day: talking on a new day, telling them something that matters, saving a message to Lore, asking about something that happened to them, voting on what they should do. Nothing is lost by staying away. It changes how guarded they are, what they tell, and who is likeliest to text first.

Each step also makes them introduce somebody they get on with ([lib/friends.ts](lib/friends.ts)), in the middle of a normal reply, at most one a day, and never in the middle of a tender moment or while the two of you are together. The card stays under the words that named them; after that, Discover has them. The new person knows who sent them and starts a little warmer.

### How people talk

Everyone uses simple, everyday English. The rules are in [lib/plain.ts](lib/plain.ts) and go into every prompt where somebody speaks: chats, tables and the residents' own conversations. Characters answer what was asked, explain themselves when someone does not follow, and never assume a newcomer knows their friends or their day.

It is not one text each. A reply can be one text or several short ones in a row, with typing dots in between ([lib/chat/parts.ts](lib/chat/parts.ts)); underneath it is one message, so it is saved and reacted to as one. The user can keep writing while somebody types. What they add before the reply is on screen is answered together with the rest, in one go; after that it goes out as soon as the reply is in. And when the user goes quiet, a character sometimes adds one more text, once, at no cost to the user's daily messages. That needs a connected AI, and never happens at the card table, over bad news, or on top of a button.

### Scenes

Chats are for texting. As soon as the user is somewhere *with* people, it plays as a scene ([components/town/stage.tsx](components/town/stage.tsx)): the place as the backdrop, the people in it, one line at a time, never bubbles.

With one person it is a short moment: something happens, it plays, and "Keep talking" goes back to the chat, which picks up from the last thing said there. With several people it goes on at the table, with two things to do or say, or something else in their own words, and ends after about six turns.

There are three ways in:

- **From a chat.** "Can I come with you?", or yes to an invitation, puts a "Go with ..." button under the reply ([lib/chat/outings.ts](lib/chat/outings.ts)). "Meet up" at the top does the same at any time. The scene starts where the chat has got to ([lib/chat/whereto.ts](lib/chat/whereto.ts)): on the road, at someone's home. While you two are together, talking stays in the chat, and a button appears only when there is something to do. It says what: "Help Mika with the ladder", "Start the film". It goes by both sides, so an invitation counts and a no does not. If the chat does not say, it is wherever they are right now, with whoever they have plans with.
- **On the map.** "Join them" while two residents are talking. Overheard conversations play the same way, only without the user in them.
- **From the paper.** It lists what residents have planned today: "I'll be there" before it starts, "Go" while it is on.

One call writes for everybody there ([lib/tables.ts](lib/tables.ts)), so they answer the user and each other. The backdrops are in `public/media/places`; `pnpm art:places` draws the missing ones.

- **There and then.** A conversation can be joined during its hour, a plan during its part of the day. After that a seat stays open for three hours.
- **They remember.** In a later chat either of them can refer to what was said, or tease the user once for not turning up. Sitting down together counts towards friendship.
- **It stays at the table.** What a user says never reaches the shared town, the paper, the news or the free models. The lines are kept for three days, and cleared whenever anybody sits down somewhere after that.
- **It is a public place.** Nothing sexual, and nobody flirts. The same checks run as in a chat, and each message counts against the daily ones. If nobody answers, it costs nothing.

### Trying things out

Under `pnpm dev` nothing costs credits: the balance reads 9999 and never goes down ([lib/pricing.ts](lib/pricing.ts)). There are also 1000 messages and 200 newly drawn photos a day. A build always charges and has the normal limits.

### Photos match the scene

A photo asked for while the two of them are together is taken where they are ([lib/chat/setting.ts](lib/chat/setting.ts)). At home that includes what they are doing: in bed, on the sofa, on the floor or in the kitchen ([lib/chat/poses.ts](lib/chat/poses.ts)), in clothes that fit it and in the light of the hour. A model that may read chats picks from those fixed lists, so nothing the user typed reaches an image model. These are always drawn by the first of `SNAP_IMAGE_MODELS`, and everybody in them is dressed.

### People who belong to one user

Besides the 16 residents, each user has people only they can see ([lib/people](lib/people)):

- **Made by them.** The + on the map opens the maker. Everything is a tap, nothing is typed. The taps become a DNA ([lib/dna.ts](lib/dna.ts)), Claude Sonnet 5.6 writes the person from it, and the image model draws them. It takes about 20 seconds and 2 to 3 cents. Six a day, eight kept at a time.
- **Their digital twin.** The same bubbles, about themselves. One each. No photo is uploaded.
- **New arrivals.** Someone turns up a day after the user joined, then every three days, when the user comes back. They stop while two are still unmet, and at twelve.

**Ages.** Everyone is 18 or older: the bubbles start at 18, the server refuses anything that is not one of its own bubbles, the writing is checked for anything youthful, and the database rejects an age under 18.

If the writer is down, a plain version is put together from the DNA. If the drawing fails, the user can try again.

## Test it

```bash
pnpm test        # unit and database tests (needs Postgres up)
pnpm test:e2e    # browser tests against a production build
```

Both use their own database and never call a real model.

## Where things are

| | |
|---|---|
| `lib/llm` | Every model call. Antseed, OpenRouter, Together and RunPod speak through one adapter. |
| `lib/safety` | The hard rules, and the classifier for gray areas. If the classifier cannot answer, the message is refused. |
| `lib/chat` | One exchange: check, store, stream. Nothing is shown before it has been checked. |
| `lib/llm/jobs.ts` | Which model does which job: cheap ones for small talk and safety checks, good ones for the moments picked out by `lib/chat/moments.ts`. `LLM_MODELS` overrides all of it. |
| `lib/allowance.ts` | 100 free messages a day, then 20 for a credit. The numbers are in `lib/pricing.ts`. |
| `lib/credits.ts` | The credit ledger. |
| `lib/payments.ts` | Where USDC plugs in. Today it is a stub that adds credits without moving money. |
| `lib/media.ts` | Where private pictures live. Local disk today; swap in R2 or S3 here. |
| `prisma/townsfolk.ts` | The eight original characters. Edit, then `pnpm db:seed`. |
| `prisma/newcomers.json` | The eight who came later. |
| `lib/dna.ts` | Every bubble in the character maker, and the check on what comes back. |
| `lib/people` | Making a person: writing them, drawing them, and new arrivals. |
| `prisma/spirits.ts` | What every character needs. |
| `lib/districts.ts` | The two districts. |
| `lib/taste.ts` | What people can say they came for and are into. |
| `components/onboarding.tsx` | The first minutes, told as a story: where to spend tonight, who with, what to talk about, and someone to say hi to. The places in it are the answers from `lib/taste.ts`. |
| `lib/cards.ts` | The four decks. |

## How the town works

- **Each character has a `format`.** `MESSENGER` has bubbles and reactions. `CARDS` has a deck to draw from.
- **Friends, not dates.** The prompt rules out flirting, and a reply that turns explicit is dropped before it is shown.

To add someone for everybody, add them to `prisma/townsfolk.ts` with a district and a format, give them a routine in `lib/town.ts`, then run `pnpm db:seed`. For a placeholder picture, give them a look in `scripts/art/cast.mts` and run `pnpm placeholders <slug>`.

## Before you launch

- **Payments:** wire a real provider into `lib/payments.ts`. Checkout is off in production until you do.
- **Email sign-in:** wire a mail provider into `sendCode` in `lib/auth.ts`. It is off in production until you do.
- **Media:** requested snaps are written to local disk, so more than one server needs object storage.
- **Age checks:** some places, including the UK and several US states, require more than a tap to confirm age. Get legal advice.
- **Guests:** a closed guest account can come back by clearing its cookies.
- **Proxy:** rate limits trust `x-forwarded-for`, so run behind a proxy that sets it.

## Licence

The code is under the [MIT licence](LICENSE). The pictures and voice recordings in `public/media`, and the residents themselves (their names, personas and looks), are not: see [LICENSE](LICENSE).
