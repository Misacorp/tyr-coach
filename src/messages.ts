// One thing that stands out in a squad. The numbers are ready to show.
type Counted = {
  you: boolean;
  whom: string;
  amount: string;
  more?: string;
  // The highest one of what an average is made of.
  best: string;
};
type Told = Counted & { who: string };
// What the best match of somebody shows.
type Shown = { amount: number };
const counted =
  (what: string) =>
  (_: Counted, { amount }: Shown, here: boolean) => [
    count(amount),
    what + (here ? "" : " in one match"),
  ];
const matches = (n: string) => n + (n === "1" ? " match" : " matches");
const average = (what: string, x: Counted) =>
  x.amount + " " + what + " a match, up to " + x.best + ".";
export const msg = {
  unknownTank: "Tank unknown",
  views: {
    hidden: "Fired while hidden and stayed hidden",
    revealed: "This shot gave the position away",
    spotted: "Fired while spotted",
  },
  blocked: "Blocked",
  miss: "Miss",
  minus: "−",
  sides: { front: "front", right: "right", rear: "rear", left: "left" },
  hitSide: (side: string) => "Hit on the " + side,
  summary: "Match summary",
  dealt: "Dealt",
  hiddenDealt: "While unspotted",
  rammed: "Ramming",
  glom: "Glom",
  taken: "Taken",
  assist: "Assist",
  about: "~",
  keep: "Keep doing this",
  change: "Try next time",
  // Each entry says what happened first, then what to do with it.
  advice: {
    flank: (n: string, of: string) => ({
      title: "Took a flank alone",
      detail:
        n +
        " damage. The nearest teammate was " +
        of +
        " m away when the first enemy showed up. Go with the team or stay hidden.",
    }),
    tracked: (n: string) => ({
      title: "Tracked in the open",
      detail:
        n +
        " damage after a shell broke your track in plain sight. Get behind cover before you move to a better spot.",
    }),
    between: (n: string, of: string) => ({
      title: "Two sides had their guns on you",
      detail:
        n +
        " damage after " +
        of +
        " guns pointed at you, all in plain view. Put a wall between you and one side.",
    }),
    pincer: (n: string, of: string) => ({
      title: "Team crossfire",
      detail:
        n +
        " times you and a teammate hit a tank from two sides. " +
        of +
        " fell soon after.",
    }),
    crossfire: (n: string) => ({
      title: "Crossfire",
      detail:
        n +
        " damage while shells came from two directions. Find a spot only one of them can see.",
    }),
    outnumbered: (n: string, of: string) => ({
      title: "Outnumbered",
      detail:
        n +
        " damage after " +
        of +
        " opponents came within 250 m. Break line of sight and fall back to teammates.",
    }),
    apart: () => ({
      title: "Fought your own battle",
      detail:
        "In most exchanges no teammate hit the same tank. Pick fights they can join.",
    }),
    turned: (n: string) => ({
      title: "Turned toward the fire",
      detail:
        "The first shell came from the side. The next " +
        n +
        " met your front.",
    }),
    alone: (n: string) => ({
      title: "Fought alone",
      detail:
        n +
        " damage with an enemy near and no teammate within 150 m. Get behind cover, then let one catch up.",
    }),
    side: (n: string) => ({
      title: "Side left open",
      detail:
        n +
        " damage on the side after a first hit from there. Turn the front that way or back up.",
    }),
    unseen: (n: string) => ({
      title: "Unseen shooters",
      detail:
        n +
        " damage from places where nobody had seen a tank. Get behind cover after the first hit.",
    }),
    revealed: (n: string) => ({
      title: "The shot gave you away",
      detail:
        "It got you spotted and cost " +
        n +
        " health in 10 seconds. Hold your fire when an enemy is within 200 m.",
    }),
    front: (n: string) => ({
      title: "Front to the enemy",
      detail: n + " shells met the front, your strongest side.",
    }),
    hidden: (n: string) => ({
      title: "Fired from hiding",
      detail: n + " damage dealt without being spotted.",
    }),
    focus: (n: string) => ({
      title: "Focused fire",
      detail: n + " hits were on tanks teammates also hit.",
    }),
    trade: (n: string) => ({
      title: "Good trade",
      detail: "Dealt " + n + " damage, more than your tank can take.",
    }),
    spotting: (n: string) => ({
      title: "Eyes for the team",
      detail: "Spotting for your team earned you " + n + " assist.",
    }),
  },
  swing: (x: {
    by: number;
    ours: number;
    theirs: number;
    decided: boolean;
  }) => {
    const tanks = (n: number) => n + (n === 1 ? " tank" : " tanks");
    const lost =
      x.ours && x.theirs
        ? `You lost ${tanks(x.ours)}, they lost ${x.theirs}. `
        : x.ours
          ? `You lost ${tanks(x.ours)}. `
          : x.theirs
            ? `They lost ${tanks(x.theirs)}. `
            : "";
    return {
      title: x.decided ? "Turning point" : "Biggest swing",
      detail: `${lost}The lead moved ${count(Math.abs(x.by))} health ${x.by > 0 ? "your" : "their"} way.`,
    };
  },
  recent: "Recent matches",
  // Where there is room for one word.
  matches: "Matches",
  otherMatches: "Other matches",
  report: "Report",
  reportOf: (match: string) => "Report: " + match,
  quickLook: "Quick look",
  lessons: "Your tips",
  today: "Today",
  yesterday: "Yesterday",
  previousMatch: "Previous match",
  nextMatch: "Next match",
  refresh: "Look for a new match",
  // Measured on 30 matches: 42 to 55 seconds.
  refreshTip:
    "Look for a new match. They usually arrive about 50 seconds after the end.",
  nothingNew: "Nothing new yet",
  latestMatch: "Latest match",
  viewReplay: "View full replay",
  actionReplay: "Action replay",
  wholeMatch: "The whole match",
  close: "Close",
  justNow: "Just now",
  times: "×",
  drove: (tank: string, map: string) => tank + " on " + map,
  usually: (n: string, tank: string) => "usually " + n + " in " + tank,
  habit: (n: number, of: number, tank: string) =>
    (n === 1 ? "Only this time" : "In " + n) +
    (n === 1 ? " in your last " : " of your last ") +
    [of, tank, "matches"].join(" "),
  nothing: "Nothing stood out in this match.",
  stage: "The moment on the map",
  ground: "Good and bad ground",
  goodGround: "We dealt more",
  badGround: "We took more",
  evidence: (n: number) => n + (n === 1 ? " match" : " matches"),
  // On a tank under the pointer, for what its looks already say.
  unspotted: "Unspotted",
  sees: (n: string) => "Sees " + n + " m",
  spottedWithin: (n: string) => "Spotted within " + n + " m",
  usuallyWithin: (n: string) => "Usually spotted within " + n + " m",
  outOfOrder: {
    ability: "Ability module",
    bonus: "Crit module",
    engine: "Engine",
    fire: "On fire",
    gun: "Gun module",
    track: "Tracked",
    turret: "Turret",
  },
  modules: {
    ability: "Ability",
    bonus: "Crit",
    engine: "Engine",
    fire: "Fire",
    gun: "Gun",
    track: "Track",
    turret: "Turret",
  },
  broke: (name: string) => name + " broken",
  distance: (n: string) => "Hit from " + n + " m",
  noLoss: "No health lost",
  unseenNote: "Shell from an enemy the recording does not show",
  fireNote: "Burning",
  crashNote: "Collision or fall",
  unknownNote: "The recording does not show the cause",
  zoomLevel: "Map zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  unseen: "Unseen",
  fire: "Fire",
  crash: "Crash",
  destroyed: "Destroyed",
  damagedBy: "comes from",
  damaged: "goes to",
  fights: "Fights",
  against: (tanks: string[]) =>
    tanks.length ? "against " + new Intl.ListFormat("en").format(tanks) : "",
  hits: (n: number) => n + " hits",
  tanksLeft: "tanks left,",
  healthLeft: (n: string) => n + " health",
  lostAt: (at: string) => "Destroyed at " + at,
  ahead: "Ahead",
  behind: "Behind",
  onMap: "Show on the map",
  noHits: "No damage taken or dealt",
  unknownSource: "Unknown",
  zoom: "Follow selected tank",
  title: "Tyr Coach",
  menu: "Menu",
  fold: "Show icons only",
  unfold: "Show the menu",
  home: "Home",
  patterns: "Patterns",
  openings: "Openings",
  openingsMap: "Every opening on the map",
  compareOpenings: (map: string, side: string) =>
    `Compare your openings on ${map}, ${side.toLowerCase()}`,
  sideOf: (map: string, side: string) => map + ", " + side.toLowerCase(),
  switchTo: (side: "north" | "south") => "Switch to the " + side + " side",
  spawns: { north: "North", south: "South" },
  runs: (n: number, all: number) =>
    (n < all ? "Newest " : "") + n + (n === 1 ? " run" : " runs"),
  // How a tank ended, and when.
  how: {
    survived: (_: string) => "Survived",
    fell: (at: string) => "Fell " + at,
    left: (at: string) => "Left " + at,
  },
  again: "Play again",
  bestRun: "Best run",
  longest: "Lasted longest",
  noOpenings: "No matches from this side fit.",
  noOpeningsYet: "No openings yet. They come with your matches.",
  notLoadedRuns: (n: number) => n + " did not load",
  // Where the other team hides at the start.
  ownRuns: "Your runs",
  bushes: "Their bushes",
  aboutBushes: (n: number) =>
    "Learned from your own team in " +
    n +
    (n === 1 ? " match" : " matches") +
    " that started on their side.",
  noBushes: (n: number) =>
    n < 5
      ? "Too few matches from the other side so far."
      : "No bush here is used again and again.",
  unknownBushes: "Nobody knows the bushes of this map yet.",
  hideHere: (share: string) => "Enemies hide here in " + share + " of matches",
  bushTime: "Time in the opening",
  weights: { light: "Light", medium: "Medium", heavy: "Heavy" },
  someoneThere: (share: string) => share + " chance",
  nobodyThere: "Nobody so far",
  opened: "The graph ends at 2:30",
  otherTanks: (n: number) => n + (n === 1 ? " other tank" : " other tanks"),
  safeFrom: (tank: string, range: string) =>
    "Shoot from more than " +
    range +
    " m away, outside the yellow circle, and nobody in this bush spots your " +
    tank +
    ".",
  metres: (n: string) => n + " m",
  filter: "Filter",
  filters: { since: "Time", tank: "Tank", map: "Map" },
  allTanks: "All tanks",
  spans: { today: "Today", week: "This week", month: "This month" },
  unfilter: (name: string) => "Remove filter: " + name,
  noneLike: "No matches fit this filter.",
  skip: "Skip to the page",
  replayOf: "Replay: ",
  notLoaded: "That match is not loaded here, so this is the last one.",
  explain: (name: string) => "About " + name,
  inReplay: "In replay",
  inReplayOf: (n: string, usual?: string) =>
    n + " in replay" + (usual ? ", usually " + usual : ""),
  aboutDealt:
    "The scoreboard counts every hit. The replay file misses some, so its hits add up to less.",
  notInReplay: "Not in the replay",
  tally: (
    wins: number,
    losses: number,
    ahead: number,
    behind: number,
    open: number,
  ) =>
    [
      wins + (wins === 1 ? " win" : " wins"),
      losses + (losses === 1 ? " loss" : " losses"),
      ahead && ahead + (ahead === 1 ? " likely win" : " likely wins"),
      behind && behind + (behind === 1 ? " likely loss" : " likely losses"),
      open && open + " without a result",
    ]
      .filter(Boolean)
      .join(" · "),
  // Nobody saw the end, but the health of both teams says who was winning.
  leftEarly: "Left early",
  standing: {
    ahead: "Likely win",
    behind: "Likely loss",
  },
  noOutcome: "No result",
  noWinner: "Winner unknown",
  early: "Not enough matches yet to say more",
  sort: "Sort by",
  sortBy: (name: string) => "Sort by " + name.toLowerCase(),
  reverse: "Reverse the order",
  orderOf: (name: string, reverse: boolean) =>
    name + (reverse ? ", lowest first" : ", highest first"),
  everyTank: (n: number) => "Show all " + n + " tanks",
  fewerTanks: "Show fewer tanks",
  // One headline for each graph. It says what the matches show, not why.
  stories: {
    stats: {
      name: "Stats",
      columns: {
        dealt: "Damage",
        assist: "Assist",
        blocked: "Blocked",
        lived: "Alive",
        wins: "Wins",
      },
      most: {
        dealt: (tank: string) => "You deal the most damage in " + tank,
        assist: (tank: string) => "You assist the most in " + tank,
        blocked: (tank: string) => "You block the most damage in " + tank,
        lived: (tank: string) => "You stay alive the longest in " + tank,
        wins: (tank: string) => "You win most often in " + tank,
      },
      note: (n: number) =>
        "Averages for one match. Alive counts from the start of the match. Assist is the number of the game: opponents you saw first, a share of what teammates then hit, and health you gave to teammates. Tanks with fewer than " +
        n +
        " matches that hold a number are gray and never lead. This table keeps all tanks when you choose one above.",
    },
    trade: {
      name: "Trade",
      ahead: (n: number, of: number, open: boolean) =>
        "You dealt more than you took in " +
        (open ? "at least " : "") +
        n +
        " of " +
        msg.evidence(of),
      note: (n: number) =>
        n
          ? "Recordings miss some of your hits. The outline adds what the scoreboard counted. " +
            (n === 1 ? "1 match has" : n + " matches have") +
            " no scoreboard, so stay until it shows."
          : "Recordings miss some of your hits. The outline adds what the scoreboard counted.",
      total: "Scoreboard total",
      first: (cut?: number) =>
        cut ? "The latest " + cut + " matches, oldest first" : "Oldest",
      last: "Latest",
    },
    range: {
      name: "Range",
      costly: (taken: string, dealt: string) =>
        "Close fights cost you: " +
        taken +
        " taken and " +
        dealt +
        " dealt within 100\u00a0m",
      strong: (dealt: string, taken: string) =>
        "You win close fights: " +
        dealt +
        " dealt and " +
        taken +
        " taken within 100\u00a0m",
      even: "Close fights are about even for you",
      band: (from: number, to: number) =>
        to === Infinity ? from + "+" : from + "–" + to,
      unit: "Metres",
      unseen: "Unseen",
      note: "Damage by distance to the other tank. Unseen: the recording does not show who fired.",
    },
    rivals: {
      name: "Opponents",
      costly: (tank: string, taken: string, dealt: string) =>
        tank +
        " costs you the most: " +
        taken +
        " taken and " +
        dealt +
        " dealt",
      even: "No opponent clearly has the better of you",
      note: "The tanks you traded most damage with, worst trade first. Shells from unseen tanks are missing here.",
    },
    fall: {
      name: "Survival",
      first: (n: number, of: number) =>
        "You were one of the first three to fall in " +
        n +
        " of " +
        msg.evidence(of),
      note: (n: string, cut?: number) =>
        "Your place in the order your team fell. By chance the first three would hold about " +
        n +
        "." +
        (cut ? " Shows the latest " + cut + " matches." : ""),
      fell: "Fell",
      place: (n: number) =>
        n === 8 ? "Last or alive" : n + (["st", "nd", "rd"][n - 1] ?? "th"),
    },
    armor: {
      name: "Armor",
      front: (front: string, other: string) =>
        "Your front stopped " +
        front +
        " of shells, your sides and rear " +
        other,
      none: (n: number) => "Your armor stopped none of " + n + " shells",
      some: (n: number, of: number) =>
        "Your armor stopped " + n + " of " + of + " shells",
      note: "Where shells came from, seen from above with your front up.",
      only: (tanks: string) =>
        " Counts only your armored tanks: " + tanks + ".",
      through: "Did damage",
      facing: "Front",
      rest: "Sides and rear",
      count: (n: number, of: number) => n + " of " + of + " stopped",
    },
  },
  loading: "Loading the match…",
  loadingOlder: "Loading older matches…",
  retrying: "This match cannot be loaded right now. Trying again.",
  gone: "This match could not be loaded.",
  drop: "Drop a replay to review it",
  reading: "Reading the replay…",
  whoAreYou: "Which player are you?",
  demo: "Demo",
  open: "Open replay",
  unread: (n: number) =>
    n +
    (n === 1 ? " saved match does" : " saved matches do") +
    " not fit this version of Tyr Coach. Open the replay again to see it.",
  unsaved:
    "This browser could not save the match. It is gone when you leave the page.",
  unforgotten: "The saved matches could not be removed. Try again.",
  forget: "Forget all matches",
  keptHere: "Matches you open are saved only in this browser.",
  forgetSure: (n: number) =>
    "Remove " +
    (n === 1 ? "1 match" : n + " matches") +
    " from this browser? Your replay files stay where they are.",
  forgetYes: "Remove",
  forgetNo: "Keep",
  bad: "Could not read this file. Choose a finished Tyr replay or a saved report.",
  badSome: (n: number, of: number) =>
    "Could not read " +
    n +
    " of " +
    of +
    " files. Only finished Tyr replays and saved reports work.",
  signIn: "Sign in with Discord",
  signInFailed: "Discord did not confirm who you are. Try again.",
  welcome:
    "Pick your name in the game. You do this once, and can change it in Settings.",
  nameInGame: "Your name in the game",
  recordings: (n: number) =>
    n === 0 ? "No match yet" : n === 1 ? "1 match" : n + " matches",
  nobody:
    "No player here has a name that begins like this. You appear after a match with somebody who records.",
  notHere: "My name is not here",
  notChosen: "Not chosen yet",
  whyNobody:
    "Your name joins the list after a match with somebody who records, or when you send your own replays. A replay that you open yourself stays in this browser.",
  // For somebody with an upload link.
  firstSoon:
    "Your first match appears here by itself, about a minute after you play it.",
  noMatches: "No matches yet",
  whyNone: (name: string) =>
    "Nobody on a team with " +
    name +
    " has sent a replay so far. A match appears here by itself, about a minute after somebody who records has played it.",
  tryAgain: "Try again",
  signInAgain: "Sign in",
  keepPlayer: "Keep the player",
  stillIn: "That did not work, so you are still signed in. Try again.",
  notNow: "That did not work. Try again in a moment.",
  missed: (when: string) =>
    "Your replay from " +
    when +
    " could not be read, so that match is missing.",
  missedAll: (times: string[]) =>
    (times.length === 1
      ? "A replay could not be read: "
      : times.length + " replays could not be read: ") +
    times.join(msg.separator),
  // The label of a button that asks what only a player knows.
  ask: {
    match: (end: "won" | "lost" | undefined) =>
      end === "won"
        ? "What won this match?"
        : end === "lost"
          ? "What would have turned this match?"
          : "What mattered most in this match?",
    team: (map: string) =>
      "What do you want your teammates to do on " + map + "?",
    tip: "Does this tip fit what happened?",
  },
  // Friends who play together, over one session, at any time of the day.
  session: "This session",
  openSession: (title: string, who: string) =>
    title + ", " + who + ": show the session",
  squadWith: (names: string[]) =>
    "With " + new Intl.ListFormat("en").format(names),
  inSession: (n: number) =>
    (n === 1 ? "1 match" : n + " matches") + " this session",
  togetherIn: (n: number) =>
    (n === 1 ? "1 match" : n + " matches") + " together",
  // The head of a column, and what it means.
  scoreColumns: [
    ["Matches", "Matches together in this session"],
    ["Damage", "Average damage a match"],
    ["Assist", "Average assist a match: spotting and healing"],
    ["Survived", "Matches this player survived"],
  ],
  survivedOf: (n: number, of: number) => n + " of " + of,
  // What each friend is known for in a session.
  awards: {
    last: "Last standing",
    opened: "The opener",
    finish: "The finisher",
    followed: "The tracker",
    eyes: "The eyes",
    wall: "The wall",
    damage: "The heavy hitter",
    back: "The bodyguard",
    medic: "The medic",
    driven: "The explorer",
  },
  // The number on the card of a friend is from their best match. Below it
  // stands what it counts, and nothing else.
  posters: {
    last: (x: Counted, { amount }: Shown) =>
      amount
        ? [count(amount), "damage dealt alone"]
        : [
            x.amount,
            (x.amount === "1" ? "time" : "times") + " the last one standing",
          ],
    opened: (_: Counted, { amount }: Shown) => [
      clock(amount),
      "until the first hit",
    ],
    finish: (x: Counted, { amount }: Shown) => [
      count(amount),
      (amount === 1 ? "tank" : "tanks") + " that " + x.whom + " wore down",
    ],
    followed: (_: Counted, { amount }: Shown) => [
      count(amount),
      "damage set up by breaking tracks",
    ],
    eyes: counted("assist for spotting"),
    wall: counted("damage blocked"),
    damage: counted("damage dealt"),
    medic: counted("health given to others"),
    driven: (_: Counted, { amount }: Shown, here: boolean) => [
      kilometers(amount),
      "driven" + (here ? "" : " in one match"),
    ],
    back: (x: Counted, { amount }: Shown) => [
      count(amount),
      "hits on " + x.whom + " answered",
    ],
  },
  watchBest: (title: string) => "Watch the match: " + title,
  knownFor: "What each friend is known for",
  didHere: "What friends did in this match",
  bestMoment: "Best moment together",
  burst: (x: { amount: number; lasts: number; destroyed: number }) => {
    const seconds = Math.max(1, Math.ceil(x.lasts));
    const { destroyed } = x;
    return (
      count(x.amount) +
      " damage in " +
      seconds +
      (seconds === 1 ? " second" : " seconds") +
      (destroyed
        ? ", " +
          destroyed +
          (destroyed === 1 ? " tank" : " tanks") +
          " destroyed"
        : "")
    );
  },
  standOut: {
    first: (x: Told) => ({
      title: x.who + (x.you ? " fall first" : " falls first"),
      detail: "In " + matches(x.amount) + ".",
    }),
    last: (x: Told) => ({
      title: x.who + (x.you ? " are" : " is") + " the last one standing",
      detail:
        "In " +
        matches(x.amount) +
        (x.more ? ", with " + x.more + " damage alone." : "."),
    }),
    opened: (x: Told) => ({
      title: x.who + (x.you ? " land" : " lands") + " the first hit",
      detail: "In " + matches(x.amount) + ".",
    }),
    finish: (x: Told) => ({
      title:
        x.who +
        (x.you ? " finish" : " finishes") +
        " what " +
        x.whom +
        (x.whom === "you" ? " start" : " starts"),
      detail:
        x.amount +
        " tanks that " +
        (x.whom === "you" ? "you" : x.whom) +
        " wore down.",
    }),
    followed: (x: Told) => ({
      title: "Tanks " + (x.you ? "you track" : x.who + " tracks") + " get hit",
      detail: average("damage from squadmates", x),
    }),
    eyes: (x: Told) => ({
      title: x.who + (x.you ? " are" : " is") + " the eyes of the squad",
      detail: average("assist for spotting", x),
    }),
    wall: (x: Told) => ({
      title: x.who + (x.you ? " are" : " is") + " the wall",
      detail: average("damage blocked", x),
    }),
    medic: (x: Told) => ({
      title: x.who + (x.you ? " keep" : " keeps") + " the others alive",
      detail: average("health given", x),
    }),
    regained: (x: Told) => ({
      title: x.who + (x.you ? " get" : " gets") + " the most health back",
      detail: average("health regained", x),
    }),
    driven: (x: Told) => ({
      title: x.who + (x.you ? " drive" : " drives") + " the farthest",
      detail: average("meters", x),
    }),
    damage: (x: Told) => ({
      title: x.who + (x.you ? " deal" : " deals") + " the most damage",
      detail: average("damage", x),
    }),
    back: (x: Told) => ({
      title:
        x.who +
        (x.you ? " have " : " has ") +
        (x.whom === "you" ? "your" : x.whom + "'s") +
        " back",
      detail: x.amount + " hits on " + x.whom + " answered within 10 s.",
    }),
    focus: (x: Told) => ({
      title: "You shoot the same tanks",
      detail:
        x.amount + "% of the damage came within 10 s of a squadmate's hit.",
    }),
  },
  yourInsight: "Your insight",
  yourInsights: "Your insights",
  tellNow: "Write about this moment",
  subject: "Subject",
  thisMatch: "This match",
  teammates: "Teammates",
  teammatesOn: (map: string) => "Teammates on " + map,
  fits: "Fits",
  fitsNot: "Does not fit",
  moment: (at: string) => "At " + at,
  send: "Send",
  changeInsight: "Update",
  insightSaved: "Sent. Thank you! You can still change it.",
  insightRemoved: "Removed.",
  removeInsight: "Remove this insight",
  noInsights: "Nothing yet. A report asks you about the match and its tips.",
  loadingInsights: "Loading what you wrote…",
  whyTell: "Your feedback helps improve the tips in Tyr Coach.",
  uploads: "Your uploads",
  joinFirst: "Sign in first. Then you get a link for your own replays.",
  joinTitle: "Send your replays",
  joinWhy: "A small Windows program sends each match after you play it.",
  joinName: "Your exact name in the game",
  joinPublic:
    "Everybody who signs in can see your matches, with the names of all players.",
  makeLink: "Get my upload link",
  replaceLink: "Replace the link",
  makeAnother: "Make a new link",
  anotherWhy: "The old link stops working at once.",
  badCode: "This join link does not work any more. Ask for a new one.",
  tooMany: "No more links today. Try again tomorrow.",
  uploadLink: "Your upload link",
  linkOnce: "Shown only now. Keep it to yourself, like a password.",
  copy: "Copy",
  copied: "Copied",
  notCopied: "Copying did not work. Select the link and copy it.",
  stepReplays: "Turn on replays",
  enableReplays: "In Tyr: Settings > Game > Enable Replays",
  stepInstall: "Install the uploader",
  // A link, and what follows it.
  install: ["Download it", " on your gaming PC and start it."],
  stepConnect: "Connect it",
  connect:
    "Copy the link on your gaming PC. Then right-click the green icon next to the clock and choose “Connect with copied invite”.",
  // What the light says, and what it means.
  light: {
    waiting: "Setup pending",
    works: "It works",
    problem: "There is a problem",
  },
  lightWhy: {
    waiting: "This turns green when the uploader sends its first replay.",
    works: "Each match is sent after you play it.",
    name: (name: string) =>
      "Nobody in your last replay is called " +
      name +
      ". Replace the link and give your exact name.",
    unread: "Your last replay could not be read.",
    closed:
      "The server takes no more replays right now. The uploader tries again by itself.",
    off: "The owner has turned your uploads off.",
  },
  lastReplay: (when: string) => "Last replay: " + when,
  joinDone: "Open Tyr Coach",
  notNowJoin: "Not now",
  settings: "Settings",
  player: "Player",
  aboutPlayer:
    "You see every match in which this player was on the team of somebody who records.",
  changePlayer: "Change player",
  choosePlayer: "Choose player",
  account: "Discord",
  aboutAccount: "Your player stays linked when you sign out.",
  otherAccount: "Use another account",
  signOut: "Sign out",
  signedOut: "You are signed out. Sign in again to see new matches.",
  unreachable: "New matches cannot be loaded right now. Trying again.",
  victory: "Victory",
  defeat: "Defeat",
  win: "Win",
  loss: "Loss",
  time: "Replay time",
  play: "Play",
  pause: "Pause",
  reset: "Back 10 seconds",
  speed: "Playback speed",
  map: "Replay positions in metres",
  routes: "Routes",
  deaths: "Lost tanks",
  you: "You",
  rivals: "Opponents",
  yourTeam: "Our team",
  meters: "m",
  separator: " · ",
  dash: "—",
  next: "Forward 10 seconds",
};
export function clock(t: number) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
// The recording computer's own clock, so this holds in the same time zone.
export function when(
  m: { played?: string; durationS: number },
  now = new Date(),
) {
  if (!m.played) return;
  const start = new Date(m.played);
  const ago = (now.getTime() - start.getTime()) / 1000 - m.durationS;
  if (ago > -60 && ago < 600) return msg.justNow;
  return stamp(start, now);
}
const hours = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});
export const timeOf = (m: { played?: string }) =>
  m.played && hours.format(new Date(m.played));
/** The date in short, or the time when it is today. */
export function dated(m: { played?: string }, now = new Date()) {
  if (!m.played) return;
  const start = new Date(m.played);
  if (start.toDateString() === now.toDateString()) return timeOf(m);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  }).format(start);
}
/** Day and time, or only the time when it is today. */
export function stamp(start: Date, now = new Date()) {
  const today = start.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat("en-GB", {
    ...(today ? {} : { day: "numeric", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
  }).format(start);
}
/** The day of a match, as a title above the matches of that day. */
export function day(m: { played?: string }, now = new Date()) {
  if (!m.played) return;
  const start = new Date(m.played).toDateString();
  if (start === now.toDateString()) return msg.today;
  const before = new Date(now);
  before.setDate(now.getDate() - 1);
  if (start === before.toDateString()) return msg.yesterday;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(m.played));
}
// Making one takes far longer than using it, and a replay counts all the time.
const whole = new Intl.NumberFormat("en");
export const count = (n: number) => whole.format(Math.round(n));
const kilometers = (meters: number) =>
  new Intl.NumberFormat("en", {
    style: "unit",
    unit: "kilometer",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(meters / 1000);
export const share = (n: number) =>
  new Intl.NumberFormat("en", { style: "percent" }).format(n);
export const signed = (n: number) =>
  new Intl.NumberFormat("en", { signDisplay: "exceptZero" })
    .format(Math.round(n))
    .replace("-", msg.minus);
export const mapName = (s: string) =>
  s
    .split("/")
    .pop()!
    .replace(/^Map_/, "")
    // The game counts revisions of a map in its file name.
    .replace(/_V\d+$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2");
