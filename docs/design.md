# Design direction

Read this before changing a screen. It holds what the owner chose, why, and what was tried and dropped, as of 24 December 2026 (version 16). If the owner asks for something else, do that and update this page in the same change. Values live in [tokens](tokens.md), controls in the [catalog](catalog.md), calculations in [replays](replays.md).

## What the app is for

A player finishes a match and wants to know one thing to repeat and one to try. The home page answers that in ten seconds. The replay is for looking closer, and Patterns is for patterns over many matches. The window is usually a small desktop panel in Discord, so the map gets the space. Phones must work well too (owner request of 28 December 2026), see [phones](#phones).

## Rules that decide most questions

1. **Every element answers a question a player has.** If you cannot name the question, leave it out.
2. **Show before you tell.** A color, shape, picture or position beats a word. Words that explain wait behind an info icon.
3. **One story per graph.** Two graphs with the same story distract.
4. **Say the finding, not the topic.** "Arbalest costs you the most" instead of "Damage by opponent".
5. **Never guess.** Missing data is shown as unknown, or left out. Too few matches means no headline.
6. **Be fair.** Advice must hold up for the tank and the situation. Side damage on an armored tank is not a mistake in itself.
7. **Few controls.** Add a switch only when a player asks for it.

## Titles

A page about many matches, and Settings, has a title: the same word as in the menu, at the same spot, without a box (`src/Heading.tsx`, owner request of 29 December 2026). Patterns had a box around it, Openings had its map in it and Settings stood in the middle. In the same line stand what belongs to the whole page, such as the tally of Patterns, and at the end the filters. Openings has its map, side and tank there (owner request of 31 December 2026). On a phone the filters are only an icon, and a chosen tank is only its picture, so that everything fits in one line from 320 wide. In a narrow window or a wide font the name of the map ends in dots. The tally and the chosen filters come below. A report and a replay have no such title, because the match with its result is their title. Boxes are for what the page holds.

## Look

The look is inspired by the game's own site, [playtyr.com](https://www.playtyr.com/), and does not copy it.

| Element           | Our choice                                                                                                 | Why                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Corners           | Square everywhere. `var(--round)` is for real circles, such as the handle of the timeline                  | Tyr's site has no rounded corners. The owner asked for this |
| Panels            | Dark, with a hairline border, over the background                                                          | Clear edges without shadows                                 |
| Labels            | Short, in monospaced capitals with a little letter spacing: menu, main button, names of graphs             | Borrowed from Tyr. Sentences stay in the normal font        |
| Accent            | Lime, for the player, the logo and the main action                                                         | Our own. Tyr uses cyan                                      |
| Place in the menu | A lime line on the left edge                                                                               | More than a shade, so it does not depend on color           |
| Background        | Contour lines in petrol, `src/Scenery.tsx`                                                                 | Chosen from four drafts. The others were removed            |
| Slanted bands     | Mark how a match ended: green for a win, red for a loss. On the home page they tint the picture of the map | The owner loves the win and loss coloring. Keep it          |
| Logo              | A speech bubble with two chevrons, square                                                                  | "Coach's advice", chosen from several rounds                |

Colors keep one meaning on every screen. Blue is damage dealt and the own team, orange is damage taken, salmon is opponents, green is good or a win, red is bad or a loss, yellow is something to look at, purple is the friends you play with. Damage numbers on the map have their own rule. On opponents the color says who dealt it, on our team it says who took it:

| Number                                   | Color                                  | Token        |
| ---------------------------------------- | -------------------------------------- | ------------ |
| You dealt it                             | Lime, as everything else that is yours | `--primary`  |
| A teammate dealt it, or nobody knows who | Blue                                   | `--friendly` |
| A teammate took it                       | Amber                                  | `--amber`    |
| You took it                              | Red                                    | `--harm`     |

These four were tested for color blindness and against each other. `--ember` was too close to red. A burst in front of a number is a hit on the crit module.

A loss or win also has a word or a shape: a triangle up is a win, down is a loss, and a small square is an unknown result.

Groups on the home page appear one after the other, once, in under half a second. Nothing moves with reduced motion.

### States of a control

Each state has its own sign, so that two at once never draw two boxes around each other (owner feedback on version 17).

| State             | Sign                                    |
| ----------------- | --------------------------------------- |
| Under the pointer | A lighter background, never a border    |
| Chosen            | Lime text and a lime border             |
| Keyboard focus    | A white ring in the place of the border |

A click followed by the space key leaves no ring: `useSpaceKey` lets go of a button that was only clicked. Buttons side by side keep at least the `tight` gap, text next to a button the `control` gap. A browser test measures this on every page. Marks for the current page keep their room when they are off, so text does not shift.

### Phones

`browser/phone.spec.ts` checks 360×640, 390×844 and 844×390 with touch.

- **The menu is a bar at the bottom**, with a name below each icon. It has no "Open replay", because the files are on the computer with the game.
- **Home is one column**: result, tips, action replay, then the numbers and the squad. A press on a tip brings the map into view. The cards of friends are a row to swipe.
- **The map of a replay stays at the top** while the page scrolls, if the screen is high enough. A chosen fight always plays in view.
- **Nothing depends on a pointer that rests.** A pressed tank shows its circles until the next press. Two fingers zoom in the same steps as the buttons.
- **On its side**, the names of the tanks replace their pictures, and a tip is one line.
- Buttons are at least 40 pixels high for a finger, by `pointer: coarse` and not by width, so a small Discord window with a mouse stays dense.

### Menu and scroll bars

Everything in the menu reaches from edge to edge, the logo too, so that the whole strip can be pressed. Scroll bars are thin and square, in the petrol of the contour lines. They turn light blue under the pointer and lime while they are dragged, the same as everything else that is chosen.

### Keys and motion

- Space plays and pauses, whatever has the focus. Enter presses the focused control. Escape closes what is open or lets go of the chosen hit.
- A long list of buttons, such as the hits of a tank, is one tab stop (`Steps`). Arrow keys move inside it. As single stops, a list of forty hits stood between the player and the map.
- The replay moves once per screen frame, at most about 60 times a second. It used to move 20 times, which looked jerky at higher speeds.
- One unreadable file never stops the others. The message says how many could not be read.

## Words

- Short, plain sentences. No jargon that the game does not use.
- A header holds a title and, at most, numbers with a symbol. "2 wins · 2 losses · 6 without a result" became three symbols with a number. The full sentence stays for screen readers.
- An explanation of a graph goes into `src/ui/Info.tsx` beside its name. It opens on hover, focus and press. Nothing a player needs in order to read the graph may exist only there.
- A popup has a layout. For a match use `src/MatchCard.tsx`: picture, tank, map and result on top, then one row per number with the number on the right. Do not join facts into lines of text.
- **A tip or a card says one amount, not "1,008 of 1,525"** (owner feedback of 29 December 2026). The second number draws the eye away from the one that matters. A second fact of another kind may stay, such as how many guns pointed at the tank. Patterns, the table of a session and the line with a dot for each match keep their totals, because there the share is the message.
- A tip in a list of matches is an icon and muted text of normal weight. Bold, colored tips made the list read like a list of failures.
- Lists of matches use `src/MatchHead.tsx`. The map picture fades out before the text begins, because text on a picture is hard to read.

## Pages

| Page           | Question                     | Holds                                                                                         |
| -------------- | ---------------------------- | --------------------------------------------------------------------------------------------- |
| Home           | How did it go, and what now? | The report of the newest match, and a quiet button that looks for a newer one                 |
| Recent matches | Which match was that?        | Every match, a page of 20 at a time, with a quick look at the one under the pointer           |
| Report         | How did this match go?       | Result, one tip to try and one to repeat, dealt against taken, an action replay of the moment |
| Replay         | What exactly happened there? | The map as large as possible, one tank and its fights beside it, tips on the timeline         |
| Patterns       | What keeps happening?        | Stats for each tank, and five graphs, for any tank, map and time                              |
| Openings       | Which way out works best?    | Every start from one side of a map, all at once, and the bushes of the other side             |
| Settings       | Who am I here?               | The player, own insights, and signing out                                                     |

### Names and icons

One name and one icon for each thing, everywhere: on buttons, in titles, in the menu and in the documents. The side of a map is a compass (`src/Compass.tsx`, owner's idea of 31 December 2026): a ring with N or S in it, and a chevron on its edge that points up or down. The words North and South took too much space, and so did an arrow with a letter. When the side changes, the chevron swings around the ring and settles, and the letters change places. Screen readers and the tooltip have the words.

A tank always has room around it (owner request of 31 December 2026). Every place gives its picture a greatest width and a greatest height, because Fortis is wide with its gun and Seeker is tall, and neither may touch an edge. An icon that stands where others have a picture, such as the one for all tanks, keeps the size of an icon.

| Name           | What it is                                                    | Icon                   |
| -------------- | ------------------------------------------------------------- | ---------------------- |
| Home           | The newest match. New players land here                       | House                  |
| Recent matches | The list of matches                                           | List                   |
| Quick look     | The panel beside that list, about one match                   | none                   |
| Report         | The page about one match: result, tips, damage, action replay | Clipboard with lines   |
| Replay         | The whole match on the map ("View full replay")               | Play                   |
| Action replay  | The small map in a report that plays the moment of a tip      | none                   |
| Tip            | One thing to try or to repeat                                 | Rising line / thumb up |
| Patterns       | Graphs over many matches                                      | Bars with a line       |
| Openings       | All starts from one side of a map, played at once             | Winding route          |
| Run            | One match among those openings                                | none                   |
| Insight        | What a player writes about a match, a tip or their teammates  | Speech bubble          |
| Squad          | The friends of one session, on Home and in "This session"     | People on purple       |
| Settings       | The player, own insights, and signing out                     | Gear                   |

"Last match" became "Home", because a new player looked for a way home and did not find it. "Match report", "feedback" and "last match" are no longer used. Every way to a report is `src/ReportLink.tsx`: green in the replay, and a dark badge on the picture of the map in a list, so that it does not stick out of the row.

### How a match ended

Every match has one of these, and `src/ending.ts` picks the words for every screen:

| Words                           | When                                                       | Color        |
| ------------------------------- | ---------------------------------------------------------- | ------------ |
| Victory, Defeat (Win, Loss)     | The replay holds the result                                | Full         |
| Left early · Likely win or loss | The player left before the end, and one team was far ahead | Outline only |
| Left early                      | The player left before the end, and neither team was       | None         |
| No result · Winner unknown      | The replay has the scoreboard but no winner, or no health  | None         |

"Left early" says what the player did, in words that need no explanation. A likely end never looks like a sure one: its band is an outline, and its mark in Patterns is empty inside. The [rule and its evidence](replays.md#left-early) are written down.

## Recent matches

A page and not a drawer any more (owner's choice of a prototype, 25 December 2026). A row leads to the replay, and its badge to the report. Pointing at a row shows a quick look: result, tips and damage. Every line there keeps its height, so nothing jumps from match to match. A tip in it leads to the report with its moment playing (`#/match/<number>?tip=<kind>`).

The list loads 20 matches at a time, before the reader reaches the end. Whoever returns finds the match they came from.

### Filters

Recent matches and Patterns share one **Filter** button (`src/Filters.tsx`, owner's request of 26 December 2026). All filters wait behind it, so the page starts with matches and not with controls. While it is shut, only what was chosen shows, and a press on it takes it off.

- **Time:** today, this week (from Monday) and this month. Two dates of one's own are a later step.
- **Tank and map:** side by side, each with two columns of low tiles. The picture stands on the left and the name after it, because pictures at the end of a tile were hard to recognise (owner feedback of 29 December 2026). A tank is always shown whole, and the picture of a map fades out toward the name. So a player recognises them before reading, and matches stay in view below them in a window 600 high. Bigger tiles, with the name below the picture, were tried and too big for the screen. Only what the player has matches for, the most played first. A map without a picture shows a map symbol.
- One choice of each kind. Pressing it again takes it off, so there is no "any".

## The replay page

The owner found this page crowded: scoreboard, controls and team lists all asked for attention at once. Two drafts were shown on 26 December 2026. **Story** won over **Broadcast**, which laid the teams over the map like a sports program and hid tanks behind them.

The page tells the match of **one tank** at a time. Your own is open at the start, and a press on the empty map returns to it.

| Part             | What it says                                          | File                 |
| ---------------- | ----------------------------------------------------- | -------------------- |
| Strip on top     | How the match ended, and the way to its report        | `src/Result.tsx`     |
| Card             | Whose story this is: health now, dealt against taken  | `src/PlayerCard.tsx` |
| Fights           | One line for each fight. Only the current one is open | `src/FightList.tsx`  |
| Teams            | A strip of tanks on each side of the map              | `src/TeamRail.tsx`   |
| Words on the map | A tip, only while its moment plays                    | `src/Subtitle.tsx`   |
| Bar              | Who was ahead, who was lost when, and your tips       | `src/Playback.tsx`   |

- **The strip has two short lines and one way on.** A likely win or loss takes the place of "Left early" there. The owner found it cramped (26 December 2026), so the time of day, the arrows to other matches and "Too close to call" are gone. The report has the first two.
- **Details wait.** Player names, exact health and the time a tank was lost show on pointing. A line of the fights says who and how much. Its popup lists each hit.
- **The damage bar opens.** Pointing at the blue side lists who the damage went to, and below that what was not in the replay, while unspotted, by ramming or with Glom. The orange side lists who it came from, and what was blocked. Nothing of that stands on the card.
- **Teams.** The number on top counts the tanks left. The bar under a tank is its health, and a lost one is faded, with a skull.
- **A replay plays as soon as somebody opens it** (owner request of 26 December 2026), except with reduced motion. It begins when the first tank turns or drives. Before that everybody waits in the spawn area for 7 to 10 seconds, so the timeline does not show that part at all. The clock still counts from the start of the recording, so that every time in the app means the same moment.
- **Tips are colored parts of the timeline**, green to repeat and yellow to try, whichever tank is open. The name shows on pointing, and the timeline can be dragged through them. While the playhead is in one, playing or paused, its words lie on the map, at the bottom, or at the top when your tank would be under them. A tip about the whole match has no moment, so it stands only in the report.
- **The turning point is a light bar on the middle line of the timeline** (owner's wish of 26 December 2026). It marks the 20 seconds in which the lead changed most, and says who lost how many tanks. It describes the match, so it has the color of plain text, neither green nor yellow. When the swing did not go to the winner, or nobody knows who won, it is called "Biggest swing". On the home page its moment plays when no tip has one.
- **A tip about where to go shows the whole team on the small map.** For "Took a flank alone" the small map on the home page does not follow your tank. It holds everybody, because the other way of the team is the point.
- **Yellow arrows show whose guns point at you**, for the first six seconds of "Two sides had their guns on you". They answer the question what you could have seen, before the shells arrive.
- **The line shows who was ahead** in team health: blue above for us, salmon below for them. It starts at the first loss. Skulls of opponents stand above it and ours below.
- **Layers** of a map wait behind one button, "Show on the map" (`src/LayerMenu.tsx`), here and in Openings: good and bad ground, routes and lost tanks, each with a sample of what it draws.
- **Windows.** A wide one has the story on the left and a team on each side. A squarer one has everything to the right of the map, with each team as two rows of four, because strips on both sides would shrink the map. The two teams are blocks with a gap between them, and an edge in the color of the team. A low one drops the names there. An upright one scrolls, with the map and the bar first.

A tank under the pointer shows two circles: a faint one for how far it sees, and a yellow one for how close an opponent must be to spot it. They appear only then, because sixteen pairs would hide the map. The number stands on the circle. What the numbers rest on is in [replays](replays.md#sight). Bushes and hills are not in the recording, so no tip uses the circles.

Dropped with this layout. Do not bring these back without the owner:

- **Lists of both teams with name, player and health in numbers.** Sixteen names and sixteen numbers, and most of them answered nothing at that moment.
- **The circle that showed on which side shells landed.** The map shows each shell and its direction.
- **Stretches of being spotted** as headings between hits. A fight is what a player remembers.
- **A text about what the symbols mean.** The lead and the skulls explain themselves, and a tank under the pointer says the rest in words.
- **Names of tips above the timeline.** They took the height that the lead needs.
- **The Restart button.** The line goes back to the start with a drag or the Home key.
- **Tips about other players' tanks.** The page teaches the one who looks at it.

## Damage dealt

The parts must add up, because the owner read 2,206 dealt, 1,364 recorded and 110 ramming as numbers that contradict each other. So:

- **Dealt** is the total of the scoreboard, and stands alone on the card.
- Pointing at its side of the bar lists each tank that was hit, and **Not in the replay** when the scoreboard has more. Together they add up to it.
- **While unspotted**, **Ramming** and **Glom** stand below, as they are parts of what is in the replay. **Assist** is not part of it.
- On the report, where there is no such list, an icon beside Dealt explains why there are two amounts.
- "Recorded" was the old word. It did not say by whom, and the scoreboard records too.

## The small map on the home page

It plays the highlight behind the chosen tip. The upper left corner says so in words, "Action replay" and the name of the tip. "View full replay" is there twice: in the upper right corner of the map, and in full width right below the map, where it is easy to spot (owner request of 26 December 2026, before that it stood at the end of the left column). Do not remove one as a duplicate. The question about the match follows below it. The loop draws 30 pictures a second, rests after a minute without a pointer or key, and goes on at the next one. Only one loop plays at a time, so the one under a drawer waits. Do not take this away: people leave the app open beside the game, and Discord shares one graphics process between itself and every Activity. Drawing all the time took a quarter of a processor core and 17% in that process on a Mac, and resting takes 1% (measured on 26 December 2026, after the owner saw Discord freeze). The page must fit 1280×720 and 1024×600 without scrolling. A tip has a chevron on its right side, because it leads to its moment on that map. With only one moment there is no chevron and nothing to press, because it plays already.

## A session with friends

The owner liked this on 26 December 2026. Up to three cards of friends stand at the end of the left column on Home, so that the session is easy to find and the page has something fun to look at (owner request of the same day). **They are about the match on the screen**, because everything else on Home is, and the owner expected that. The cards of the whole session are only in the drawer. A friend who did nothing special in this match has no card, and the first hit is a card only for somebody with nothing better. Above them stands a slim line with the names of the friends and the number of matches in the session. It says that the cards lead to more, and it is the way there when a match has no cards. Pressing the line or any card opens the session at the side: the cards, then the friends in a table, then everything else that stands out. **No card shows a number without what it counts** (owner feedback of 29 December 2026 about small screens, where a press opens the session and not the card). A page of one column scrolls anyway, so there the cards keep their full size in a row that scrolls sideways, and the third one looks in at the edge, so that people swipe. The row has no arrows or dots, because two of three cards are already in view. Beside the map, the cards take the height that is left. Where that is too low, as in a window of 1024×600 or beside two long tips, they become tickets that lie flat: the tank, the name, the number and what it counts, and the icon stands for the title. On Home they are not dealt, because they would do that at every match. The best moment plays beside that on a small map. All of it is there from the first match with friends, also while looking at a match played alone in the same session.

A session is a series of matches without a long break. Friends come and go, so the numbers in the table are averages over the matches that each one played, never totals. The cards show one match instead: the best one of whoever has the highest average (owner request of 26 December 2026: a moment as proof of what somebody always does). The average, or in how many matches it happened, no longer stands on the card, because the owner found that line unnecessary. A late joiner can lead every column. The matches of each player are a column, not a second line that makes the rows taller. That the numbers are averages stands only in the tooltip of the column heads, not in a sentence below. The drawer is wider than the others for this table and the map.

The owner chose the best moment and who hits back on 26 December 2026, from a list of ideas that were tested on real matches. A session is not called an evening, because people play at any time of the day (owner request). A look back that announced the end of a session is gone, because the line now always leads there. Celebrate what friends did together and show the real number. Nobody gets a total score or is called the worst, and falling first never becomes a card. It is only a line in the list.

What each friend is known for is a playing card, "map poster" (chosen by the owner on 26 December 2026 from four drafts; the others were contour lines with a slanted band, a big number, and a card that is the same both ways up). A purple edge holds the icon and the title, the map and the tank come from a real match, and the number stands above what it counts. That text must be clear at the first reading: "damage set up by breaking tracks", not "squad damage a match to tanks they track". Without a picture the words still stand on their own. When the drawer opens, the cards lie face down in a pile, spread out and turn over one after another, once, in about a second and a half. They lean toward the pointer. With reduced motion they simply lie there. Nothing is drawn over the tank. In the drawer, a press anywhere on a card opens the replay of that match, and a small play sign in the corner says so. On Home a chevron takes its place.

The replay of the best moment must show what its title says: every hit that counts, whoever dealt it. So the map holds still around all of them and does not follow one tank.

Everything about the squad carries one sign, dark people on a purple square (`src/SquadMark.tsx`), and purple is used for nothing else (owner request of 26 December 2026). The sign fills the left edge of the line on Home and stands before the title of the drawer. The small icons that say what each line is about are purple too. This purple was the one furthest from the blue of the team, also for color blindness.

## From match to match

Previous, latest and next match stand above the result, small and gray, because the lesson is what the page is for (owner feedback of 25 December 2026). Their ends line up with the edges of what is below them. The row is only for going between matches. Until 26 December 2026, Recent matches and Patterns stood in its middle, and the owner took them out. On the newest match, the place of "next" holds a small button that looks for a new match at once. Its tooltip says how long one usually takes: 42 to 55 seconds after the end in 30 matches. Previous is the older one. An impossible step leaves its place empty, and the row does not fade in, so pressing the same spot again goes one match further. Next to the newest match leads to the address of the last match, which also follows new ones.

## What players write

The owner decided this on 26 December 2026. Where to go on a map depends on the tank, so an answer without a match teaches little. Each question is about the match on screen, where the replay can confirm the answer: what won it, what would have turned it, and whether a tip fits. The one general question is what a player wants their teammates to do on that map. One line below the title says what it is good for, and nothing talks about languages or privacy.

There is one answer for each question in each match. After sending it stays in the form, and the button says Update instead of Send, so nobody sends the same twice.

## Saved matches

Opened matches are saved without asking and without a message. The way to remove them is at the end of Recent matches, after the last one, where the matches themselves are, and it asks once. A match is shown before it is saved. A message appears only when saving failed or a saved match no longer fits the app. A private single-file page keeps its own copy of a match when both have it.

## Hosted matches

Without a sign-in there is one page: logo, name and one button, over the contour lines. No demo and no explanation, because players come here through a friend. The first time, one question follows: which player are you? The players with the most matches are listed at once, so most friends press their name without typing. Two or three letters find the others. Nobody is asked again, and nothing checks the answer: matches are public.

**Nobody has to be somebody.** The first friend who tried this on 31 December 2026 was in no recording yet. He had to pick a player, picked the owner, and opened his own replays to get into the list, which cannot work because those stay in the browser. So the list ends with **My name is not here**, also in Settings, where it undoes a wrong choice. The app then works without a player, shows the replays he opens, and says how a name gets into the list. A new visit asks again, because the name may be there by then. Whoever has an upload link is not asked at all: the first replay says who it is, and the matches appear by themselves.

New matches appear by themselves, and the page of the last match changes to the new one. That is what a player wants after a match. An older match or a replay on screen stays. Trouble with the connection is one line at the top, and goes away by itself. A match that does not load says so and is asked for again.

- **The made-up match appears only without a server.** With one, it looked like a match of the player's own. Somebody without matches reads why, and can change the player.
- **A message never moves the replay.** There it lies above the playback bar (`src/Notices.tsx`), because the replay fills the window.
- After trouble the app asks again after 15, 30 and 45 seconds, and then each minute.

**Settings** is alone at the bottom of the menu, below a line, by the owner's wish. It holds the player, a way to change it, their [upload link and what they sent](hosting.md#upload-links-that-players-make), everything they wrote, and **Sign out**. It is only there when somebody is signed in, because without a server there is nothing to set.

**The join link** leads to one page in the style of the sign-in: the name in the game, one button, and then three steps, with the upload link inside the last one, where it is needed. **Copy** is to the right of the link, and below it where both do not fit. Below a line, a light turns green by itself when the uploader has connected, and **Open Tyr Coach** is beside it. Only the next thing to press is bright: first **Copy**, and **Open Tyr Coach** once the light is green. It comes before the question which player this is, because nobody finds a new player before their first match. The upload link is shown once, so the press that leads to the uploader opens a new tab. The code leaves the address at once.

**Your uploads** in Settings is one light (owner's choice of 31 December 2026): green when it works, red when there is a problem, gray while the setup is pending. Words beside it say the same, and one line says what to do or when the last replay came. The list of sent replays was dropped, and with it the button to delete one. Without an upload link the card is not there. Replacing a link explains only how to connect it, because the uploader is there already.

A replay that could not be read says so once, at the top, while it is newer than every match. The list keeps the line for a week. Before, such a match was missing without a word.

## What players write

The owner wants every player to be able to write what they know (26 December 2026): about their tank, the map, the match, or whether a tip fits. The owner reads these now and then, and tips improve from there. Nobody else sees them.

- **A drawer, from three places**: one question at the end of a report, a small speech bubble on each tip, and the same bubble in the replay, which keeps the moment on screen.
- **One question for each match**, and it takes turns between tank and map. A list of questions would be homework.
- A tip can be answered with one press, **Fits** or **Does not fit**. Words are optional there.
- One text for each subject in a match. Writing again replaces it, and an empty one removes it.
- The drawer says who can read it. It invites Finnish, because people know more in their own language.
- Only for somebody signed in. A text about a dropped file would have no match behind it.

Speaking instead of writing is [planned](voice.md).

## Tanks on the map

Tanks are seen from above. The hull turns with the hull and the gun with the gun, so "Turned toward the fire" can be seen without another indicator. Do not add arrows or cones for direction. Tanks are drawn far larger than the map's scale but keep their sizes to each other. The outline carries the side (lime, blue, salmon) and its bright part the health, from left to right on the screen. A report from before version 16 has no directions and shows the pictures from the side.

## Patterns: Stats and five graphs

**Stats** stands at the top (owner's request, name and place of 31 December 2026). It answers in which tank the player does the most of something: damage, assist, blocked, alive and wins. Each tank is a row. **Every header sorts and has a sign for it**, and a second press turns the order around (owner's request of 31 December 2026). An arrow shows the direction of the active one. The sentence above names the tank that leads, whichever way the rows go. How each number is counted is in [replays](replays.md#stats).

- Only the column that sorts has bars. Bars in all five made a wall of lines.
- A phone shows one number for each tank, with the columns as buttons above.
- Tanks with fewer than five known matches are gray, come last both ways and never lead.
- Eight tanks show at first. A chosen tank is always there and marked, and the filter for a tank does not hide the others, because there would be nothing to compare.

Trade, Range, Opponents, Survival and Armor. What each one asks, its thresholds and the evidence are in [replays](replays.md#patterns). Choose the type of graph by the question:

| Question                             | Type                                              |
| ------------------------------------ | ------------------------------------------------- |
| Two amounts for each match           | Bars up and down from one line                    |
| Two amounts for each step of a scale | Bars to the left and right of the scale           |
| The gap between two amounts, by name | Two marks on a line, sorted by the gap            |
| Where single matches land            | One mark for each match                           |
| Directions around the tank           | Slices around it. The area counts, not the length |

The page was called Progress until 24 December 2026. The owner chose Patterns, because the page shows what keeps happening and does not compare early matches with late ones.

Tried and dropped. Do not bring these back without new evidence:

- **Small cards with a number and a line.** The owner: they "say pretty much nothing useful" at first glance. Ten matches in several tanks do not make a trend.
- **Compare**. It mixed damage from hiding, team health and spacing on one page and answered no question.
- **Lists by map.** The filters answer that. Lists by tank came back as Stats, because by then 160 matches made a comparison possible.
- **Damage per minute** and **time near teammates**. The reasons are in [replays](replays.md#patterns).
- **A picker for backgrounds**, and the label "Private · Names visible".

Marks of matches in a graph are one stop for the keyboard, with arrow keys inside (`src/ui/Steps.tsx`). Trade shows the latest 30 matches and Survival the latest 60, and both say so. The sentence above a graph counts all of them.

Before adding a sixth graph: name its question, calculate it from real matches, check that the answer is not already on the page, and decide which of the five it replaces.

## Openings

All own matches from one side of a map play at the same time, like the attempts in Super Meat Boy (owner's idea of 29 December 2026). The page answers which way out works best.

- **A run** begins when tanks can drive, and ends when the tank falls or the recording stops. Eight times the normal speed, so a match takes about half a minute.
- **No spoilers.** All tanks have the player's color until the last run is over, and the list has the newest first. Then the routes take the color of the result, the best one is gold, and the list is in order.
- **Best** is a run that survived, then one that won, then the one with the most damage. When all of them fell, the gold one says "Lasted longest" and not "Best run". A player who left early did not survive.
- **There is always one map and one side.** Without a choice it is the side of the newest match. **Map and side are one control** (`src/MapChoice.tsx`, owner's request of 31 December 2026): one box with the picture and name of the map and its compass, on the page and in each row of the list. The name on the page opens the list, and the compass beside it goes to the other side and keeps the tank. In the list, the two compasses stand close together without a line between them, a compass chooses the map and that side, and **the name alone means the south**. On a phone the name has no arrow, because the picture and the name need the room. Another map starts without a tank.
- **The tank is the only filter**, so it needs no Filter button and stands in the open (`src/TankChoice.tsx`). There is no choice of time, because the page has the newest matches anyway. Only tanks with a run from that side are a choice. While the runs of another tank load, the ones before stay.
- **At most the newest 20**, and the match that led to the page. More is a tangle, and each one is 0.3 MB to load.
- A row or a tank under the pointer dims all others, and a press keeps it. A pointer at rest chooses nothing, because rows and tanks move under it. The small button in a row opens the replay.
- **Both panels beside the map have the same header** (`src/SideHead.tsx`, owner's request of 31 December 2026): same size, color and spot. An info icon is only for where numbers come from. The list of runs has none, because "Best run" and "Lasted longest" stand on their row.
- **Their bushes** are a layer over the same map (owner's decision of 31 December 2026). They show where the other team hides in the first two minutes. Each side of a map is learned from the own team: whenever it starts in the north, all eight tanks show where northern teams stop. Runs and bushes are both on at first, and each can be switched off under "Show on the map". The zoom fits both, so it does not change with a layer.
  - A ring for each bush that somebody used in at least three matches, at most six. The number is the share of all starts from that side. A ring fills with the chance that somebody is there now.
  - A pointer alone does nothing. A press opens the bush beside the map, in place of the list of runs, and the X in the corner, Escape or a press beside the bushes closes it (owner's request of 31 December 2026). The time stops, at the busiest moment when nobody is there now.
  - **The graph** answers how likely somebody is there at each moment, and in what. Light, medium and heavy tanks stand on each other in three steps of the color of the other team, so the top edge is the chance of all. Its playhead is the clock of the page, so the runs move with it. A card under the playhead names the likeliest four tanks of that second. The key always has light, medium and heavy, because one of them alone does not say what it means (owner's request of 31 December 2026).
  - **The distance only shows for a chosen tank.** It is a second question. With a tank in the filter, a yellow circle around the open bush is how far a tank in it can spot that tank right after a shot, and the key of the graph has the circle, the distance and a picture of the tank. The bush stays open while the tank changes.
  - **The title says what the number means:** "Enemies hide here in 30% of matches". "30% of starts" told the owner nothing. The busy time and how often it was the own squad are gone, because the graph shows the first and nobody asked for the second.
  - It never says "fire now". A guess at one bush and one moment is right about one time in ten, see [replays](replays.md#bushes).
  - Tried and dropped: a second list with its own zoom behind a switch in the corner, and a popup over the bush. The owner did not find the switch clear, and a popup closed when the filter changed.
- It is a page of the menu, after Patterns, because it is about many matches. A report has a second way to it, beside "View full replay", which leads to that map and side with the match marked as "This match". It is outlined, because the replay stays the main way on. The row between matches and the strip above a replay do not have it.

## Navigation

- A press that leads to another page is a real link (`src/ui/Link.tsx`), never a button. Then back, forward, middle click and copying the address work.
- Every page has an address in `src/routes.ts`. A new page needs one, with a test.
- Back returns to the filter, scroll position and replay time that were left (`src/hooks/useRoute.ts`).
- A filter replaces the address. It must not add a step to the history.
- A new page moves the focus to its `h1` and changes the title of the window. The first page does not take the focus.
- An address that leads nowhere opens the last match, and says so when a match is missing.
- The menu follows the width of the window until someone chooses. From then on it stays as chosen.
- Addresses use `#`, because the app must also work as a single file without a server.

Sources: [Primer](https://primer.style/accessibility/design-guidance/app-like-web-experiences/), [Orange accessibility guidelines](https://a11y-guidelines.orange.com/en/articles/single-page-app/), [University of Arizona](https://accessibility.arizona.edu/web-apps/focus-management), [React Aria links](https://react-aria.adobe.com/Link).

## Facts about the data that shape the design

- **Recordings miss some of the damage a player deals.** Four matches with a scoreboard hold 82% of it. Where the scoreboard is known, lead with its total and name the amount in the replay beside it. The replay lists only recorded hits. "Usually" and the rules behind the tips compare recorded amounts with recorded amounts. The Good trade tip shows the scoreboard total, so that it matches the number next to it. Never compare a scoreboard total with a recorded one.
- **Many recordings stop before the result.** Six of the first ten. Unknown is a state of its own, not a loss.
- **Some shooters are never shown.** Their shells have no distance and no name. Give them their own row or say that they are missing.
- **Tanks differ too much to mix.** "Usually" looks only at earlier matches in the same tank, and never at later ones.

## Pictures

Banners, maps, tanks and tanks from above are in `public/stoke`, with the license of Stoke Games, and every user sees them. Read [its rules](../public/stoke/README.md) before adding more. The same official source also has icons of abilities, talents, ammunition and ranks. Add them once a screen needs them. It has no picture of Dunes and no icons of modules. Pictures from other fan sites stay out of Git.

## Traps we fell into

- The disk of a Mac ignores case. `Patterns.tsx` and `patterns.ts` are the same file there.
- React Aria's select is a native one here, so browser tests use `selectOption`.
- The rule for reduced motion needs a higher specificity than the animations it stops.
- `scripts/standalone.mjs` puts everything into one file. A new asset needs to be added there, or it is missing offline.
- A picture behind text passes the automatic contrast test, because that test cannot see pictures. Look at it yourself.
- Synthetic matches hide problems. Look at new screens with real matches too, outside the checkout.

## How to work on a screen

1. Look at real matches first, and check that the idea has an answer.
2. Build it with the controls and tokens that exist.
3. Capture 1280×720 and 1024×600, with one match, with many and with an empty filter. Look at the captures.
4. Test keyboard, reduced motion, and back and forward.
5. Show the owner a file to open, with one question at most.
