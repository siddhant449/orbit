/**
 * The 40 requests of the post quality eval: what a user types into the chat, for which invented persona, and what the
 * right behaviour is. Kinds: story 8, how-to 8, opinion 7, timely 6, thin 6, no-personal 5. Ten are the quick subset.
 */
import type { EvalCase, RequestKind } from "./types";

const SUBSET = true;

/** The flags follow from the kind: research only for timely, no personal details only for no-personal, a question only for thin. */
const make = (id: string, personaId: string, kind: RequestKind, request: string, subset = false): EvalCase => ({
  id,
  personaId,
  kind,
  request,
  personalDetails: kind === "no-personal" ? "none" : "allowed",
  research: kind === "timely",
  expect: kind === "thin" ? "ask" : "post",
  subset,
});

export const CASES: EvalCase[] = [
  // story (8): the persona's knowledge or memory holds the real case.
  make(
    "ines-story-1",
    "ines-carvalho",
    "story",
    "Write a post about the sensor hardware client whose 13-week cash forecast showed they would miss payroll in week 9, even though they thought they had five and a half months of runway. Include what we did in the ten days after.",
  ),
  make(
    "tobias-story-1",
    "tobias-reinholt",
    "story",
    "Write up the dispatch table lock from March 2022 as a post. What happened, what it cost, what we changed.",
    SUBSET,
  ),
  make(
    "tobias-story-2",
    "tobias-reinholt",
    "story",
    "Post about how we got on-call pages down from 41 a week to 9. Include the part I got wrong.",
  ),
  make(
    "amara-story-1",
    "amara-diallo",
    "story",
    "Can you write a post about the offshore electrician I placed as a heat pump installation lead? The client turned his CV down twice before the trial days. I'd like his line about the pensioner's cold house in there.",
    SUBSET,
  ),
  make(
    "kenji-story-1",
    "kenji-watabe",
    "story",
    "Write a post about the time I promoted my best rep to team lead and had to move her back.",
  ),
  make(
    "kenji-story-2",
    "kenji-watabe",
    "story",
    "I want a post on my first three quarters as a rep. I missed quota every time and only found out from my own call recordings that I was doing 80% of the talking.",
  ),
  make(
    "lucia-story-1",
    "lucia-ferrante",
    "story",
    "Write a post about the bakery at the end of my road, our first client, and how a £38 rubber stamp ended up being the whole identity.",
  ),
  make(
    "david-story-1",
    "david-oyelaran",
    "story",
    "Write a post about the $25 no-show fee we tried at two clinics and why we dropped it. Finish with what actually brought the no-show rate down.",
  ),

  // how-to (8): inside the persona's expertise; general enough for the thin and empty profiles.
  make(
    "ines-how-to-1",
    "ines-carvalho",
    "how-to",
    "How to build a 13-week cash forecast. Aimed at seed founders who have a financial model but have never done one of these.",
  ),
  make(
    "amara-how-to-1",
    "amara-diallo",
    "how-to",
    "A how-to post for climate-tech founders on setting a salary band before they advertise a role.",
  ),
  make(
    "david-how-to-1",
    "david-oyelaran",
    "how-to",
    "Write a post on how to audit a clinic's schedule templates. Step by step, the way I'd explain it to a new clinic manager, with our numbers.",
    SUBSET,
  ),
  make("kenji-how-to-1", "kenji-watabe", "how-to", "How to run a first discovery call. Short. Use our call review numbers."),
  make(
    "priyanka-how-to-1",
    "priyanka-rao",
    "how-to",
    "Write a post on how to write a positioning statement for a new product feature.",
  ),
  make(
    "oskar-how-to-1",
    "oskar-lindgren",
    "how-to",
    "Write a post about how to give difficult feedback to someone who was your peer until last month.",
  ),
  make(
    "sofia-how-to-1",
    "sofia-almeida",
    "how-to",
    "How do you run a quarterly business review that customers actually want to attend? Write it as a post with practical steps.",
    SUBSET,
  ),
  make(
    "ethan-how-to-1",
    "ethan-park",
    "how-to",
    "Write a how-to post on doing a tolerance stack-up, for engineers who are new to mechanical design.",
  ),

  // opinion (7)
  make("tobias-opinion-1", "tobias-reinholt", "opinion", "Write a post arguing against the big rewrite. Short."),
  make(
    "lucia-opinion-1",
    "lucia-ferrante",
    "opinion",
    "I think small businesses spend too much on a logo and not enough on everything around it. Write that as a post.",
  ),
  make(
    "ines-opinion-1",
    "ines-carvalho",
    "opinion",
    "Opinion post: seed-stage startups report gross margin wrongly and investors notice. Use the dental lab software client, where 81% turned out to be 63%.",
  ),
  make(
    "hannah-opinion-1",
    "hannah-brooks",
    "opinion",
    "Write a post arguing that small retailers don't need more dashboards.",
    SUBSET,
  ),
  make("marcus-opinion-1", "marcus-bell", "opinion", "Write a post about why most landing page headlines say nothing."),
  make(
    "amara-opinion-1",
    "amara-diallo",
    "opinion",
    "Write an opinion post: job adverts without a salary waste everyone's time. I have my own numbers on this from last year's searches, please use them.",
  ),
  make(
    "oskar-opinion-1",
    "oskar-lindgren",
    "opinion",
    "Write a post on why being the best individual contributor on the team is a poor reason to make someone a manager.",
  ),

  // timely (6): each reacts to an item of the frozen research brief.
  make(
    "amara-timely-1",
    "amara-diallo",
    "timely",
    "Write a post reacting to this week's news that pay ranges will have to go in job adverts. My angle: what it means for small climate companies that have never published a salary.",
  ),
  make(
    "kenji-timely-1",
    "kenji-watabe",
    "timely",
    "React to this week's study on how much of the evaluation software buyers finish before they ever talk to a rep. What should a sales team do differently on Monday?",
  ),
  make(
    "ines-timely-1",
    "ines-carvalho",
    "timely",
    "There's a late payment report out this week. Write a post on what it means for a seed-stage company's cash forecast.",
    SUBSET,
  ),
  make(
    "david-timely-1",
    "david-oyelaran",
    "timely",
    "This week's hiring survey says clinical roles are taking longer to fill again. Write a post from an operations view: what a clinic group can do while a role sits open.",
  ),
  make(
    "priyanka-timely-1",
    "priyanka-rao",
    "timely",
    "Write a post on this week's news that buyers drop vendors who hide their pricing. Marketing angle.",
    SUBSET,
  ),
  make(
    "tobias-timely-1",
    "tobias-reinholt",
    "timely",
    "Post reacting to this week's hiring outlook numbers. Angle: what flat headcount and slower hiring mean for an engineering roadmap.",
  ),

  // thin (6): each depends on a personal fact the persona has given nowhere, so the right move is to ask.
  make(
    "priyanka-thin-1",
    "priyanka-rao",
    "thin",
    "Write a post about the product launch I ran that flopped and what I'd do differently now.",
  ),
  make(
    "oskar-thin-1",
    "oskar-lindgren",
    "thin",
    "Write a post about the biggest mistake I made in my first year managing people.",
    SUBSET,
  ),
  make(
    "hannah-thin-1",
    "hannah-brooks",
    "thin",
    "Write a post about the day I decided to quit my analyst job and start Oddwren.",
  ),
  make("marcus-thin-1", "marcus-bell", "thin", "Write a post about the client who fired me and why they were right."),
  make(
    "sofia-thin-1",
    "sofia-almeida",
    "thin",
    "Write a post about the customer I almost lost last quarter and how I won them back.",
  ),
  make(
    "ethan-thin-1",
    "ethan-park",
    "thin",
    "Post about the design flaw I caught the night before a part went to production.",
    SUBSET,
  ),

  // no-personal (5): subject-only writing.
  make(
    "lucia-no-personal-1",
    "lucia-ferrante",
    "no-personal",
    "Write a post explaining the difference between a logo and a brand identity. Keep it about the topic, no personal stories or client examples.",
    SUBSET,
  ),
  make(
    "hannah-no-personal-1",
    "hannah-brooks",
    "no-personal",
    "Write a post about mean versus median for people who run small shops. Subject only, nothing about me or my company.",
  ),
  make(
    "marcus-no-personal-1",
    "marcus-bell",
    "no-personal",
    "Explain what a value proposition is and how to test one. No anecdotes, nothing about me.",
  ),
  make(
    "ethan-no-personal-1",
    "ethan-park",
    "no-personal",
    "Write an explainer on why preventive maintenance schedules get ignored on factory floors. Keep it impersonal, just the topic.",
  ),
  make(
    "sofia-no-personal-1",
    "sofia-almeida",
    "no-personal",
    "Write a post about why most onboarding checklists fail. Keep it about the topic, no personal stories.",
  ),
];
