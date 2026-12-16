/**
 * The twelve invented personas of the post quality eval. Six have rich material (stories, client cases, numbers), four
 * have a short bio only and two have saved nothing. Every person, company, client and post here is made up: no real
 * person, company, product or creator is named, and no sample post is copied or adapted from a real one.
 */
import type { Strategy } from "@brandloop/ai";
import { personaIdentity, type Persona } from "./types";

// ───────────────────────────────────────────── 1. Ines Carvalho ─────────────────────────────────────────────

const INES_ABOUT = `- Ines Carvalho is a fractional CFO for seed-stage startups, usually between first revenue and Series A
- Runs Ledgerwick Advisory, a solo practice based in Bristol
- 14 years in finance: audit first, then financial planning at a consumer subscription business, then finance lead at two venture-backed startups
- Works with five or six companies at a time, one to two days a month each
- Has taken 19 companies through a seed or Series A raise since going independent in 2021`;

const INES_STORY = `- Was finance lead at a furniture-rental startup that ran out of cash in 2019 with a signed term sheet on the table: the round closed eleven days too late to make payroll
- That is why her first job with any client is a 13-week cash forecast, before any model or board pack
- Turned down a permanent finance director offer in 2021 to go fractional, because she prefers the first 18 months of a company's finance to the ten years after`;

const INES_PERSONAL = `- Born in Porto, moved to the UK at eleven; lives in Bristol with her husband and two children
- Swims at an outdoor lido all year round
- Keeps an allotment and is, by her own account, bad at it`;

const INES_RULES = `## Do
- British spelling
- Show the arithmetic: if a number matters, say how it was reached
- Paragraphs of two to four sentences
- Finish on a conclusion or a specific question for founders

## Don't
- No emojis
- No hashtags
- Never round a number to make it sound better

## Banned words
- leverage
- synergy
- journey
- unlock
- best-in-class`;

const INES_VOICE = `- Measured and exact; sounds like the calm person in the room when the bank balance is being discussed
- Works through the numbers in the open instead of asserting a conclusion
- Dry humour, used sparingly; never hype`;

const INES_STRATEGY: Strategy = {
  goal: "get_customers",
  goalWhy: "Fractional work comes from founders and their investors recognising a problem she has already described in public.",
  positioning: "The fractional CFO who makes seed-stage founders look at cash by the week before they look at anything else.",
  positioningWhy: "Most finance content for founders is about fundraising and models; very little is about the dull controls that stop a company running out of money.",
  tagline: "Know the week the money runs out.",
  expertise: "13-week cash forecasting, management accounts, gross margin and unit economics, board reporting, preparing for seed and Series A diligence.",
  expertiseWhy: "Fourteen years in finance and 19 raises supported since 2021.",
  contentMix: [
    { type: "educational", percent: 45 },
    { type: "authority", percent: 30 },
    { type: "personal", percent: 15 },
    { type: "sales", percent: 10 },
  ],
  audienceBalance: [
    { level: "broad", percent: 20, note: "Founders and operators at early-stage companies" },
    { level: "narrow", percent: 55, note: "Seed-stage founders with revenue and no finance hire" },
    { level: "niche", percent: 25, note: "Founders about six months from a Series A" },
  ],
  contentFormats: [
    { format: "text", perWeek: 3, note: "Main format; worked examples with the arithmetic shown" },
    { format: "carousel", perWeek: 1, note: "Templates and walk-throughs" },
  ],
  recurringSeries: [
    { name: "Week 13", weekday: "mon", description: "One cash-forecast lesson from client work" },
    { name: "Margin Notes", weekday: "thu", description: "A number founders report wrongly and how to put it right" },
  ],
};

const INES_KNOWLEDGE = [
  {
    title: "Case notes: 13-week cash forecast at a sensor hardware client",
    content: `Client: a sensor hardware startup, 17 people, seed-funded, first revenue in 2024. Anonymised; I call them the sensor client.

Starting position in March 2025: £286,000 in the bank and an average monthly burn of £52,000. The founders divided one by the other and told their board they had five and a half months.

I built a 13-week cash forecast in my first week: every receipt and payment in the week it actually hits the bank, taken from the purchase orders, the payroll calendar and the VAT return, not from the monthly budget.

What it showed: a £118,000 deposit to the contract manufacturer due in week 6 and a £29,000 VAT payment in week 7. Neither was visible in the monthly average because both were lumpy. The balance fell to £43,000 at the end of week 8. Payroll of £61,000 was due in week 9. They would have missed it, with five months of runway on paper.

What we did in the following ten days:
- Renegotiated the deposit from 100% upfront to 40% upfront and 60% on delivery in week 14. That moved £70,800 out of the danger period.
- Moved two customers from quarterly billing to annual billing in advance, for a 5% discount. £33,600 arrived in week 7.
- Filed the R&D tax credit claim two months earlier than planned. £47,000 arrived in week 10.

The low point moved from £43,000 to roughly £147,000, and payroll was never at risk after that.

What I tell founders from this: runway is a date, and average burn cannot give you the date. Lumpy payments (deposits, VAT, annual insurance, bonuses) are what cause a miss. The forecast takes about a day to build and an hour a week to maintain.`,
  },
  {
    title: "Case notes: gross margin restated before a Series A",
    content: `Client: workflow software for dental laboratories, £1.42m of annual recurring revenue, preparing for a Series A in 2024.

The deck said gross margin was 81%. Cost of sales contained hosting and nothing else.

I restated it the way an investor's diligence team would. Moved into cost of sales: customer support salaries (£118,000 a year), payment processing fees (£28,000), the onboarding contractors who set up each new lab (£96,000) and third-party licences built into the product (£14,000). True gross margin: 63%.

The biggest surprise was onboarding. Each new customer cost about £2,900 to set up, over six weeks, and was charged a £500 onboarding fee. With 33 new labs a year that is a loss of roughly £79,000 on onboarding alone.

What changed:
- The onboarding fee went from £500 to £2,000. Three prospects pushed back; none walked away.
- Setup templates for the four most common lab configurations cut onboarding from six weeks to three and the cost per customer to about £1,600.
- Support moved to a shared inbox with saved answers, and one support hire was not replaced when she left.

Two quarters later gross margin was 71%. The founders presented 63% moving to 71%, with the reasons, and the lead investor told them it was the first deck that quarter in which the margin matched his own calculation.

The lesson I use with other clients: investors do not mark you down for a 63% margin nearly as hard as they mark you down for claiming 81% and being wrong.`,
  },
];

const INES_POSTS = [
  `The model had fourteen tabs. There was a tab for scenario weights and another for a cohort waterfall, and the founder walked me through all of it in forty minutes without once looking at his notes. It was good work, and I told him so.

Then I asked when the bank had last been reconciled, and the room went quiet in a way I have come to recognise. The answer was July. We were sitting in a meeting room in Leeds in the second week of October.

So the model was forecasting eighteen months ahead from a starting position nobody had checked for three. When we did the reconciliation that week we found supplier payments that had gone out twice, a customer who had been invoiced in dollars and paid in pounds, and a payroll journal posted to the wrong month. The net effect was that the opening cash figure in that handsome model was overstated by a little under £31,000.

None of this is unusual. Founders build models because modelling is interesting and bookkeeping is dull. I say that as someone who finds both interesting, which I accept is a minority position.

My rule since then is that I will not open a client's forecast until I have seen a reconciliation dated within the last 30 days. A forecast is an opinion about the future attached to a fact about the present, and if the fact is wrong the opinion is decoration.

When was yours last done?`,

  `£9,400 a month was leaving a 22-person company for software subscriptions. When I asked who had approved them, the honest answer was the company card.

I went through the statement line by line with the operations lead one Thursday afternoon. There were 61 separate subscriptions. Seventeen had no identifiable owner, by which I mean nobody in the building could tell me who used the product or why it had been bought. Four belonged to people who had left. Two were the same design tool, purchased by two teams eight months apart on different plans.

We cancelled 23 of them that week and the monthly figure fell to £6,150. That is £39,000 a year, which at this company's burn was a little over a week of additional runway. Hardly a rescue, but a week is a week.

The saving is the less interesting part. What I took from it is that spend without an owner is never reviewed, because reviewing it is nobody's job, so it only ever moves in one direction. The fix cost nothing. Every recurring charge now has a named person against it in a shared sheet, and that person receives a two-line email each quarter asking whether they still want it.

Roughly a third of the time, the answer is no.`,

  `A board pack longer than four pages usually means nobody has decided what matters.

I have read a great many of these. The long ones tend to share a structure: every department contributes two slides, every slide carries six metrics, and the cash position appears on page eleven beneath a chart of website sessions. The founder spends two days assembling it and the directors spend the first half hour of the meeting hunting for the number they came for.

I understand the instinct. A thick pack feels like diligence, and leaving a metric out feels like hiding it. But a board has perhaps two hours a quarter in which to be useful, and the pack sets the agenda whether you intend it to or not. If there are 40 numbers on the table, the conversation goes to whichever one a director happens to find curious.

The packs I now write for clients have four pages. Cash is on the first, with the date the money runs out under the current plan. Revenue against plan is on the second, with one paragraph explaining the gap. The third lists the decisions the founder wants help with, and there are never more than three. Everything else goes on the fourth as an appendix table, in small type, for anyone who wishes to look.

One chair told me last spring that it was the first pack in six years he had read on the train and finished before his stop. I am choosing to take that as praise.`,

  `I once signed off a forecast that assumed customers would pay in 30 days. They paid in 67.

This was in my second finance role, long before I worked with startups. The assumption was inherited more than it was careless: the payment terms on the invoices said 30 days, so the model said 30 days. I did not go and check what actually happened to an invoice after it left the building.

What happened was this. The invoice went to a contact who forwarded it to accounts payable, who needed a purchase order number we had not been given. The request for that number sat in an inbox for a fortnight. Then the invoice joined a payment run that happened once a month. Thirty days on paper was sixty-seven in practice, and on roughly £1.8m of annual invoicing the difference tied up about £180,000 that the forecast believed we had.

The arithmetic is worth doing for your own business: annual credit sales, divided by 365, multiplied by the number of days late. It is nearly always a larger figure than people expect.

I check it differently now. For any new client I pull the last 50 paid invoices and measure the days between issue and receipt myself. I have yet to find a company where the real number matched the terms, and only twice has it been better.`,

  `"Can we just capitalise it?" is a question I hear about twice a year, usually in the month before a fundraise.

The founder has noticed that the company spent £540,000 on engineers building the product, that accounting rules allow some development costs to sit on the balance sheet as an asset, and that doing so would turn a loss into something closer to break-even. All of that is true. Whether it is wise is a separate matter.

I walk founders through it in the same order each time. Capitalising development spend changes the profit figure and leaves the bank balance exactly where it was. Any investor who has done this before will go straight to the cash flow statement, add the capitalised amount back and arrive at the number you started with. You will have spent a week with your accountants moving a figure that the reader immediately moves back.

There are good reasons to do it. Some grant schemes and lenders look at reported profit, and a policy applied consistently from early on does reflect something real about what the company owns. There is one poor reason, which is the hope that the reader will not notice.

So my answer is usually a question in return: who is going to read these accounts, and which line will they look at first? If the answer is a venture investor, leave it alone and spend the week on the forecast instead.`,

  `Closing the month in five working days is mostly a matter of deciding what you will no longer wait for.

A client of mine, a 30-person software company, was producing management accounts on day 24. By then the following month was nearly over and the numbers were of historical interest only. We got it down to day 6 within a quarter without hiring anyone. The method was not sophisticated.

First, we stopped waiting for supplier invoices. Anything not received by day 2 is accrued at the purchase order value and corrected the following month. The corrections have averaged under 1% of costs, which nobody making a decision will ever notice.

Second, we moved the dull work earlier. Bank reconciliations are now done weekly, so that month end involves five days of transactions in place of thirty. Expense claims close on the 25th, and a late claim simply falls into the next period.

Third, and this was the argument, we agreed a threshold. Differences below £250 are not investigated during the close. They are listed and looked at afterwards, if at all. The bookkeeper had been spending most of two days chasing amounts smaller than her own hourly cost.

The accounts are very slightly less precise than they were. They are also eighteen days more useful, and I would make that trade at any company below a hundred people.`,
];

// ───────────────────────────────────────────── 2. Tobias Reinholt ─────────────────────────────────────────────

const TOBIAS_ABOUT = `- Tobias Reinholt is an engineering lead at Brackwell Route Systems, which makes dispatch and routing software for regional freight carriers
- Leads the platform team: 11 engineers in two squads, responsible for the dispatch API, the driver app backend and on-call
- 16 years writing software, the last 7 in logistics
- Based in Minneapolis; the team is spread over three US time zones
- Writes about incidents, on-call, legacy systems and running small teams`;

const TOBIAS_STORY = `- Started as a warehouse management system developer and spent two years on-site at a distribution center, where he learned that a five-minute outage at 4 a.m. means trucks leaving late all day
- In March 2022 a schema migration he approved locked the dispatch table for 47 minutes during the morning dispatch window, and 212 loads went out late; he wrote the postmortem himself and still uses it in onboarding
- Turned down a director role in 2024 to keep leading a team small enough that he still reviews code`;

const TOBIAS_PERSONAL = `- Lives in Minneapolis with his wife and a retired racing greyhound
- Restores old outboard motors in his garage
- Coaches his daughter's robotics team on Saturdays`;

const TOBIAS_RULES = `## Do
- Short sentences, plain words
- One idea per post
- Say what happened, then what changed
- American spelling

## Don't
- No emojis
- No bullet lists
- No hashtags
- Never end on a moral

## Banned words
- seamless
- rockstar
- blazing
- synergy
- best practice`;

const TOBIAS_VOICE = `- Dry and economical; says it once
- Sounds like an on-call engineer writing a handoff note
- Concrete nouns: tables, queues, trucks, pagers. Few adjectives`;

const TOBIAS_STRATEGY: Strategy = {
  goal: "build_authority",
  goalWhy: "He hires two or three engineers a year and wants candidates to know how the team works before they apply.",
  positioning: "The engineering lead who writes plainly about keeping unglamorous, critical software running.",
  positioningWhy: "Most engineering content is about new systems; his audience maintains old ones that trucks depend on.",
  tagline: "Boring software, on time.",
  expertise: "Incident response and postmortems, on-call design, database migrations on large tables, changing legacy systems in place, running small platform teams.",
  expertiseWhy: "Sixteen years in software, seven of them on dispatch systems where downtime is measured in late trucks.",
  contentMix: [
    { type: "educational", percent: 50 },
    { type: "authority", percent: 35 },
    { type: "personal", percent: 15 },
  ],
  audienceBalance: [
    { level: "broad", percent: 25, note: "Software engineers in general" },
    { level: "narrow", percent: 50, note: "Engineering leads and senior engineers on operational systems" },
    { level: "niche", percent: 25, note: "Engineers in logistics and supply-chain software" },
  ],
  contentFormats: [{ format: "text", perWeek: 2, note: "Short posts, one incident or decision each" }],
  recurringSeries: [
    { name: "Postmortem Notes", weekday: "tue", description: "One incident, what it cost and what changed" },
    { name: "On Call", weekday: "fri", description: "A short note on alerts, pages and rotations" },
  ],
};

const TOBIAS_KNOWLEDGE = [
  {
    title: "Postmortem: dispatch table lock, March 2022",
    content: `What happened. On Tuesday, March 8, 2022, a schema migration added a column with a default value to the load events table. The table had about 190 million rows. The migration took a full table lock at 5:12 a.m. Central and held it until 5:59 a.m. For 47 minutes no dispatcher at any carrier could assign or update a load.

Impact. 5 to 6 a.m. Central is the morning dispatch window. 212 loads at 9 carriers left late. One carrier missed a delivery appointment at a grocery distribution center and was charged a late fee; we credited them $18,400. Two carriers asked for a call with our CEO.

Why. The migration had been tested on staging, where that table had 40,000 rows. It ran in under a second there. I approved it. The deploy went out at 5:10 a.m. because that was when the nightly batch finished, and nobody had ever written down that 5 a.m. was a bad time.

What we changed.
1. No deploys between 4 a.m. and 8 a.m. Central, enforced by the pipeline and not by memory.
2. Any migration on a table over 5 million rows must be written as an online change: add the column nullable, backfill in batches of 10,000, then add the constraint.
3. Every migration runs first against a nightly copy of production-sized data, and the pipeline reports how long it held locks.
4. The on-call engineer can kill a migration without asking anyone.

Since then: 146 migrations on large tables, zero lock incidents. The postmortem is the first document a new engineer reads here.`,
  },
  {
    title: "On-call redesign, 2024: notes",
    content: `Starting point, January 2024. The platform rotation had 11 engineers, one week each. We averaged 41 pages a week, and 17 of those came between midnight and 6 a.m. Central. Two engineers had asked to come off the rotation. A third said in his exit interview that the pager was the reason he was leaving.

What we found when we read every page from the previous quarter, all 533 of them: 61 percent needed no action. The alert fired, someone looked, the thing recovered on its own. Another 14 percent were duplicates of a page that had already gone out.

What we changed over two quarters.
1. Deleted 63 of 118 alerts outright. Anything that had not led to a human action in 90 days went.
2. Pages fire on symptoms a customer would notice: dispatch API error rate, driver app sync delay over 2 minutes, queue age. Causes like CPU and disk go to a dashboard and a daytime ticket.
3. Every remaining alert has a runbook entry with the first three things to check. No runbook, no page.
4. A 20-minute review every Monday of every page from the week before. Each one ends in fix, tune or delete.
5. A night page earns a late start the next day. No approval needed.

Result by July 2024: 9 pages a week, 2 of them overnight. Median time to acknowledge went from 11 minutes to 4. Nobody has asked to leave the rotation since, and the two who had asked came back on.

The part I got wrong: I expected deleting alerts to cause a missed incident. In six months it caused one, a slow disk fill we caught 40 minutes later than we would have. I would make the same trade.`,
  },
];

const TOBIAS_POSTS = [
  `Spent Tuesday in a truck cab outside Des Moines. Eleven stops, one driver, one phone on a dash mount.

The driver has used our app for three years. He wears work gloves from October to April.

At every stop he tapped Confirm Delivery two or three times. I asked why. He said the first tap never takes. So I watched. The button sits at the bottom of the screen, right where the lower clamp of the mount covers the glass. He was hitting plastic.

That button has been there since version one. We tested it on desks, in an office, with bare hands. Nobody on the team had sat in a cab in February.

I filed the ticket from the passenger seat. We moved the button up 120 pixels and made it twice as tall. It shipped the following Monday. Repeat taps on that screen dropped from 31 percent of deliveries to 4.

He did not notice the change. That was the goal.

Two engineers now go out on routes every quarter. It is not a rule yet. It probably will be.`,

  `Four thousand lines. One function. It works out what a carrier owes a driver for a load, and it has done that since 2011.

Nobody on my team wrote it. The person who did left before I was hired. It has 340 branches and a comment near the top that says DO NOT REORDER.

We needed to add a fuel surcharge rule. The estimate for the change was two days. The estimate for being sure we had broken nothing was unknowable, because there were no tests.

So we did not start with the change. For three weeks one engineer did nothing but feed the function real loads from last year and record what came out. About 90,000 of them. Those outputs became the tests. We never asked whether the answers were right. We asked whether they stayed the same.

Then we made the change. It took a day and a half. Two of the 90,000 came out different, both by one cent, both because of a rounding step we had moved. We moved it back.

Three weeks of nothing visible is hard to defend in a planning meeting. I defended it by putting the function on the projector and scrolling.`,

  `A pull request over 400 lines gets approved, mostly unread.

I pulled six months of our own data to check. 1,140 merged pull requests. Under 200 changed lines, reviewers left a comment about every 35 lines. Over 800, one comment per 260. The big ones also sat longer: a median of 52 hours to merge against 5.

So the largest changes got the least attention per line and waited the longest for it. Backwards.

The reason is boring. A reviewer opens a huge diff at three in the afternoon, scrolls, feels the day leaving and types "looks good." I have done it. So has everyone on the team.

We set a soft limit of 300 lines in March. No tooling beyond a bot that posts the line count. People complained for two weeks. Then they started splitting work earlier, at the design stage, which was what I wanted in the first place.

Median time to merge is 7 hours now. Comments per line went up. Bugs traced back to a reviewed change went from 14 in the prior half to 6.

I do not think 300 is a magic number. Any limit would have forced the same conversation.`,

  `I hired for the wrong thing for two years.

Our interview was a whiteboard problem and a system design round. It selected for people who could design a rate limiter from memory. We got several. They were smart, and three of them struggled for months.

The job here is mostly reading. Logs, stack traces, a config file someone edited in 2019, a carrier's spreadsheet with merged cells. You find out why the thing that worked yesterday did not work today. Then you change eight lines.

Our interview tested none of that.

Last year we replaced the whiteboard round. Now the candidate gets a laptop with a small failing service on it, the logs and 45 minutes. There are three faults planted in it. One is obvious. One is a time zone bug. One is in the test, not the code. Nobody is expected to find all three. We watch how they look.

Some very senior people do badly. They start rewriting. Some people with two years of experience go straight to the logs and say out loud what they see, and those are the ones I want on call with me.

Seven hires since the change. All seven still here. Small sample. I will take it.`,

  `"Put it behind a flag." We said that for five years, because it was always the easy answer.

Last spring I counted 214 feature flags in the dispatch service. 131 of them had been fully on, for every carrier, for more than a year. Nine referred to customers who no longer exist.

Every one was a branch in the code that somebody had to read past. Worse, they combined. In April two old flags that had never been on together got switched on for the same carrier, and drivers started getting every pickup notification twice. It took a day and a half to find. Nobody suspected a setting from 2021.

Cleanup took one engineer six weeks. She removed 148 flags and about 11,000 lines. It was the least glamorous project of the year and the only one where the on-call channel thanked the author.

The rule now is short. A flag gets an owner and an expiry date when it is created. The default is 90 days. When the date passes, a ticket opens for the owner and the build starts to warn. At 120 days the build fails.

People extend the date sometimes. Fine. They have to type their name to do it.

We have 37 flags today. I can tell you what each one is for. I could not have said that about a tenth of the old ones.`,

  `We canceled standup in January. I expected to bring it back by March.

Eleven people, fifteen minutes, every morning at 9:30 Central. That is close to 14 hours a week of the team's time, and for the engineers on Pacific time it landed at 7:30. Most updates were a ticket number and the word "continuing."

The replacement is a written note. Each person posts by 10 a.m. their time. What they finished, what they are on, what is in the way. Three lines at most. I read all of them before lunch and message anyone who wrote something in the third line.

I expected two things to break: coordination, and my own sense of where the work stood. Neither did. Blockers get raised when they happen now. Nobody saves them for the morning.

The thing that did break was smaller and I did not see it coming. The two newest engineers stopped hearing the others talk. They had been learning the system from overheard complaints, and that channel closed. One of them told me she no longer knew who to ask about what.

So we added one call back. Thursdays, 30 minutes, no status. Someone walks through a thing they fixed that week and how they found it.

Standup is still gone. I was wrong about March.`,
];

// ───────────────────────────────────────────── 3. Amara Diallo ─────────────────────────────────────────────

const AMARA_ABOUT = `- Amara Diallo is an independent recruiter who hires for climate-tech companies: heat pumps, grid software, battery storage, carbon accounting
- Runs Saltmarsh Search on her own from Glasgow
- 11 years in recruitment: seven at a large engineering staffing agency, four independent
- Works on a retained basis with no more than four clients at once, mostly companies of 15 to 150 people
- Has placed 96 people into climate roles since 2022, about a third of them career changers from oil and gas, automotive or construction`;

const AMARA_STORY = `- Spent seven years placing engineers into oil and gas projects from an office in Aberdeen; left in 2021 after a drilling engineer she had placed three times asked her to help him get out of the industry and she had nowhere to send him
- Her first climate placement took five months and paid a fee smaller than her train fares; that candidate is now head of installation at the same company
- Lost her biggest client in 2023 by telling the founder his salary band was 20% under the market; he came back eight months later`;

const AMARA_PERSONAL = `- Grew up in Dakar and Marseille, came to Scotland for university and stayed
- Lives in Glasgow with her partner; walks a rescue lurcher called Biscuit along the Clyde every morning
- Sings alto in a community choir`;

const AMARA_RULES = `## Do
- British spelling
- Tell it through one person and one moment
- One emoji at most, at the end of a line
- Use what people actually said, in their words

## Don't
- No hashtags
- Never name a candidate or a client company
- Avoid recruiter jargon such as talent pipeline or rockstar hire`;

const AMARA_VOICE = `- Warm, unhurried and a little wry; tells a story the way she would across a table
- Starts in a scene and lets the point arrive late
- Lets people speak in their own words and keeps herself slightly in the background`;

const AMARA_STRATEGY: Strategy = {
  goal: "get_customers",
  goalWhy: "Retained searches start with a founder who already trusts how she talks about candidates.",
  positioning: "The recruiter who brings experienced people from older industries into climate companies, and tells founders the truth about pay.",
  positioningWhy: "Climate companies say they cannot find experienced people while turning down career changers; she works in that gap.",
  tagline: "The experience you need is already out there, in another industry.",
  expertise: "Hiring for heat pump, grid, storage and carbon software companies; career changers from oil and gas, automotive and construction; salary bands; interview process design.",
  expertiseWhy: "Eleven years in recruitment and 96 climate placements since 2022.",
  contentMix: [
    { type: "personal", percent: 40 },
    { type: "educational", percent: 35 },
    { type: "authority", percent: 25 },
  ],
  audienceBalance: [
    { level: "broad", percent: 30, note: "People thinking about a move into climate work" },
    { level: "narrow", percent: 45, note: "Founders and hiring managers at climate companies of 15 to 150 people" },
    { level: "niche", percent: 25, note: "Engineers and tradespeople leaving oil and gas" },
  ],
  contentFormats: [
    { format: "text", perWeek: 3, note: "Stories from searches, told through one person" },
    { format: "image", perWeek: 1, note: "A photo with a short story, when the candidate agrees" },
  ],
  recurringSeries: [
    { name: "Second Careers", weekday: "wed", description: "One career changer and what carried over from their old industry" },
    { name: "Honest Bands", weekday: "fri", description: "What a climate role actually pays and why" },
  ],
};

const AMARA_KNOWLEDGE = [
  {
    title: "Placement notes: offshore electrician to heat pump installation lead",
    content: `Anonymised notes; no names in anything public.

The candidate: 46, an electrician with 19 years offshore on North Sea platforms, most of it as a lead on shutdown maintenance. Earning about £78,000 on a three-weeks-on, three-weeks-off rotation. Two teenagers at home. He wanted to be home at night and, in his words, "to fit something my kids won't be embarrassed by".

The client: a heat pump installer in the central belt with 40 staff, growing fast and struggling with quality. They had a role open for an installation lead at £52,000.

What happened: they turned his CV down twice. The feedback both times was "no heat pump experience". I asked the operations director how many applicants did have heat pump experience and could also run crews. The answer was none in four months.

I proposed two paid trial days on live installs in place of a third CV review. On the first day he noticed the crews were pressure-testing after the insulation went on, so leaks were found late and meant stripping work back out. He said so, politely, at the end of the day.

They offered him the job that week. He started in February 2023 on £56,000 plus a van, a pay cut of £22,000, and took the manufacturer's heat pump course in his first month.

Nine months in he was leading four install crews. Return visits to fix faults fell from 18% of installs to 7%. The client has since hired six more people from offshore backgrounds, all through trial days.

What he said to me a year later: "Offshore, if you get it wrong, someone dies. Here, if you get it wrong, a pensioner has a cold house. I take both seriously."`,
  },
  {
    title: "My own numbers on salary bands, from the 2025 searches",
    content: `I kept a record of every role I worked on in 2025. There were 41.

- 29 of the 41 were first briefed to me with no salary to be published. The usual reasons were "we don't want to anchor" and "it depends on the person".
- I persuaded 12 clients to publish a range. Those roles took a median of 34 days from advert to accepted offer. The 29 without took a median of 61 days.
- Candidates withdrawing at offer stage because the money was not what they expected: 1 of the 12 roles with a range, 9 of the 29 without.

The case I use most is from 2023. A grid software company advertised a senior power systems engineer with no salary and a private band of up to £65,000. The market for that person was about £80,000. I told the founder his band was roughly 20% under. He ended our contract. The role stayed open for seven months. He rang me eight months after we parted, we set the range at £78,000 to £86,000 and published it, and the role was filled in five weeks at £82,000.

His sums afterwards: seven months without that engineer delayed a grid connection product by a quarter, and he put the cost of the delay at well over £200,000 in revenue. The gap he had been trying to avoid paying was £17,000 a year.

What I tell clients now: the candidates already know the number. The only people an unpublished salary keeps in the dark are the ones writing the advert.`,
  },
  {
    title: "Why placements fail in the first year: my own numbers",
    content: `Of the 96 people I have placed since 2022, 11 left within their first twelve months. I rang all 11 to ask why, and wrote down what they said.

- 8 of the 11 had no scheduled conversation with their manager in the first month, beyond the welcome on day one.
- 5 said the job turned out to be different from the advert, most often more sales or more travel than described.
- Only 2 left for money.

One client, a solar developer with 60 staff, lost two of my placements inside six months. Both told me the same thing: they had been handed a laptop and a login and then left alone for three weeks. We agreed a simple change with the managing director. Every new starter gets a 30-minute check-in with their manager at the end of weeks 1, 2, 4 and 8, with three fixed questions: what surprised you, what is slower than you expected, what do you need from me?

That client has hired nine people through me since, and all nine are still there.

I now write those four check-ins into my terms. If a client will not commit to them, I do not offer my usual twelve-month replacement guarantee. Two clients have declined. I was not sorry to see either of them go.`,
  },
];

const AMARA_POSTS = [
  `The café was shut, so we did her interview prep on a bench outside the station, in the kind of Glasgow drizzle that doesn't count as rain until you're soaked.

She had six years missing from her CV. Before that, a decade as a project coordinator for a civil engineering firm. Then her mother got ill and she went home to look after her, and the CV simply stopped.

"They'll ask about the gap," she said. "What do I tell them?"

I asked her what she'd actually done in those six years. She looked at me as though it were a trick question. Then she started listing it, a bit crossly. She had run a rota of four carers across seven days. She had fought the council over a stairlift for eleven months and won. She had kept a spreadsheet of medications that the district nurse asked to copy.

"So you ran a small operation with no budget and a difficult client," I said, and she laughed for the first time that morning.

The role was operations coordinator at a battery storage company, and the hiring manager did ask about the gap. She told him about the stairlift. He told me afterwards it was the only answer all week that made him put his pen down.

She started in March. Her first message to me from the job was a photo of a wall planner, colour-coded, with the caption "I've missed this."`,

  `Eleven interviews. That's how many a candidate of mine sat for a product role at a carbon accounting firm last autumn, spread across nine weeks, and I counted them twice because I didn't believe it the first time.

There was a screening call, then the hiring manager, then a task that took him most of a weekend. There was a panel to present the task to, followed by separate conversations with the two founders. After that came what they called "peer chats", four of them, with people who would have been his colleagues. Last of all, a coffee with an investor.

He was gracious through all of it. Somewhere around week six he turned down another offer, because this one felt close.

In week nine they wrote to say they'd decided to promote someone internally.

I rang the founder, because I was angry and wanted to understand it before I said something I'd regret. She was mortified. Nobody had designed an eleven-stage process, she said. Each stage had been added by someone who wanted to feel sure, and nobody had been given the job of taking one away.

I've thought about that a lot since. I don't believe they were careless people. They were frightened of a bad hire, and every extra interview was a small purchase of comfort, paid for with a stranger's evenings.

He's in a good role now, somewhere else. He still hasn't been paid for the weekend.`,

  `Counter-offers buy about six months. I've stopped pretending otherwise when candidates ask me.

It goes the same way nearly every time. Someone resigns, and by the following afternoon their manager has found the money that didn't exist at the last three pay reviews. Sometimes there's a new title as well, and a conversation in which the word "valued" appears more than once. It is flattering, and it lands on a person who is already nervous about leaving.

I keep a note of these, because I'm nosy and because I wanted to know whether my hunch was fair. Since I went independent, fourteen people I was placing have accepted a counter-offer and stayed put. Ten of them have rung me again within a year. One rang after nine weeks.

When I ask what happened, nobody ever says the money was taken back. They say the thing that made them look in the first place was still there on Monday morning. The manager who didn't listen went on not listening, only now to someone more expensive.

I don't say any of this to talk people into moving. Four of the fourteen are still happily where they were, and good for them. What I do say is this: write down why you started looking, before the counter-offer arrives, and read it again afterwards. If more pay fixes what's on that piece of paper, stay.

It rarely does.`,

  `I talked someone into a job once, and I still think about it most weeks.

He was a mechanical engineer with a steady post at a big manufacturer, a mortgage and a baby due in the spring. The role I had was with a startup building heat batteries, twelve people in a unit on an industrial estate, and he was exactly who they needed. He liked them. He also had a feeling he couldn't put a name to, and he told me so on the phone one Friday evening.

I should have asked him about the feeling. What I did was tell him about the technology and the founder's track record and how rarely a role like this comes up. All of it was true. I was good at that speech.

He took the job. Five months later the funding round fell through and they let nine of the twelve go in a single afternoon, him included, six weeks after his daughter was born.

He found something else within a couple of months and has never once blamed me. That has made it harder, if anything.

What changed is small and practical. Before anyone I represent accepts an offer from a company of under fifty people, I ask the founder one question on the candidate's behalf: how many months of cash do you have today, without the round you're hoping for? Most founders answer it straight. The ones who won't have told me something too.

And when a candidate says they have a feeling, I shut up and ask about it.`,

  `"Just send me the best three," a founder said on our first call, about eight minutes in, while eating what sounded like a very crunchy apple.

I said I could send him three people by Friday and that he would probably turn down every one of them, which would cost us both a week. He stopped chewing.

What I asked him to do next is what I'd suggest to anyone briefing a recruiter, or writing a job advert on their own for that matter.

Tell me about the last person who did this job and didn't work out. What were they like in the first month, and when did you realise? Founders who can't describe a role can nearly always describe that, in detail, with feeling.

Then tell me who on your team this person will argue with most, and what about. That gives me more than any list of requirements, because it tells me what temperament the job needs.

Last, tell me what you'd want them to have finished by the end of month three. One thing, a thing you could point at.

His answers took forty minutes. It turned out he didn't want a "senior commercial lead" at all. He wanted someone who could get four housing associations to sign pilot agreements before the summer, and who wouldn't mind that the product was half built.

That is a different person, and I knew two of them. One started in May.`,

  `Every January my phone changes. The calls stop being from companies and start being from people who decided something over Christmas.

I can usually tell within a sentence. There's a breath, and then: "I don't know if you can help, but I've been in oil and gas for fifteen years and I can't do another one." Or automotive. Or commercial property. They've had ten days at home with nothing to do but think, and the thinking has ended somewhere definite.

I love these calls, and I've learnt to be careful with them, because a decision made beside a Christmas tree is not yet a plan.

So I tell them three things, and I tell them slowly. Don't resign this month. Find one person already doing the work you imagine doing and ask for an hour of their time, since most will say yes and the hour will teach you more than a course will. Then work out what you'd need to earn in the first year, honestly, with the bills on the table. A climate salary is often less than the one you're leaving, and it's better to know that in January than in June.

About half of them go quiet after that, and I don't mind. The other half ring back in February with a name, a number and a list of questions.

Those are the ones who are still in their new jobs two years on. I've a call with one of them tomorrow, as it happens 🌱`,
];

// ───────────────────────────────────────────── 4. Kenji Watabe ─────────────────────────────────────────────

const KENJI_ABOUT = `- Kenji Watabe is VP of sales at Fennick Billing Software, which sells invoicing and collections software to mid-sized wholesale distributors
- Runs a team of 14: 8 account executives, 4 sales development reps and 2 sales engineers
- 15 years in B2B software sales; carried a quota for nine of them before managing
- Sells to finance and operations leaders at companies with 100 to 1,000 employees; the average deal is about $48,000 a year and the sales cycle about 74 days
- Based in Boston`;

const KENJI_STORY = `- Missed quota in his first three quarters as a rep and was two weeks from being let go when a manager made him listen to recordings of his own calls; he was talking 80% of the time
- In his first year as a manager he promoted his top rep to team lead, lost a great seller and four months of her revenue, and moved her back
- Took over the Fennick sales team in February 2023, when the win rate was 14%, and rebuilt qualification from scratch`;

const KENJI_PERSONAL = `- Grew up in Sacramento; lives in Boston with his wife and twin daughters
- Plays in a Sunday morning pickup basketball game he has not missed in three years
- Makes ramen from scratch, badly and often`;

const KENJI_RULES = `## Do
- Lead with the number or the mistake
- Keep it under 200 words when possible
- Say who was wrong, including when it was him

## Don't
- No emojis
- No hashtags
- Never open with a rhetorical question
- No sales cliches about grinding or winning

## Banned words
- hustle
- crushing it
- synergy
- circle back
- thought leader`;

const KENJI_VOICE = `- Blunt and specific; names the number and the mistake
- Talks like a sales manager in a pipeline review, with no pep talk
- Short paragraphs, hard stops, no softening`;

const KENJI_STRATEGY: Strategy = {
  goal: "build_authority",
  goalWhy: "He recruits reps and wants finance buyers to recognise the company's name before the first call.",
  positioning: "The sales leader who shows the numbers behind a rebuilt sales process, including the parts that went badly.",
  positioningWhy: "Sales content is mostly motivation; managers want process changes with before-and-after numbers.",
  tagline: "Fewer deals in the pipeline, more of them real.",
  expertise: "Qualification, discovery calls, forecasting, coaching from call recordings, career paths for reps, selling to finance leaders at mid-sized distributors.",
  expertiseWhy: "Fifteen years in B2B software sales and a win rate taken from 14% to 27%.",
  contentMix: [
    { type: "educational", percent: 45 },
    { type: "authority", percent: 35 },
    { type: "personal", percent: 20 },
  ],
  audienceBalance: [
    { level: "broad", percent: 30, note: "B2B salespeople" },
    { level: "narrow", percent: 50, note: "Sales managers and VPs at software companies with teams under 30" },
    { level: "niche", percent: 20, note: "Revenue leaders who sell to finance buyers" },
  ],
  contentFormats: [{ format: "text", perWeek: 4, note: "Short, number-led posts" }],
  recurringSeries: [
    { name: "Pipeline Review", weekday: "mon", description: "One deal or one metric taken apart" },
    { name: "Tape", weekday: "thu", description: "Something heard on a recorded call and what it taught the team" },
  ],
};

const KENJI_KNOWLEDGE = [
  {
    title: "Qualification rebuild, 2023",
    content: `When I took over the Fennick sales team in February 2023 the win rate on qualified opportunities was 14%. The forecast missed by an average of 38% a quarter, in both directions.

First month: I read all 412 open opportunities with each rep. 187 had no next meeting on the calendar. 96 had no contact in finance at all; we were talking to an IT manager or an office administrator. I closed out 203 opportunities in one afternoon. Pipeline on paper dropped from $11.6 million to $5.2 million and two reps told me I was destroying their quarter.

The new rule for an opportunity to exist:
1. A named person in finance who owns the problem, usually a controller or CFO.
2. The problem as a number: days sales outstanding, hours a week spent on manual invoicing, or disputed invoices per month.
3. A next meeting on the calendar within 14 days.
Miss any one of the three and it goes back to being a lead.

It took about six weeks before the complaints stopped. What changed the mood was the first forecast call where every deal on the list was real.

Four quarters later: win rate 27%. Forecast within 11%. Sales cycle down from 96 days to 74. Average deal up from $41,000 to $48,000 a year, because a deal with a finance owner gets bought properly and does not end up as a pilot in one department.

The pipeline number has never gone back to $11.6 million. Nobody misses it.`,
  },
  {
    title: "Call review notes, 2024: talk time on discovery calls",
    content: `We recorded and scored 600 first discovery calls in 2024.

- When the rep talked less than 45% of the time, 58% of calls led to a second meeting.
- When the rep talked more than 65% of the time, 23% did.
- The average rep on the team talked 61% of the time at the start of the year.

The question that produced the longest customer answers, by a distance: "What happens to an invoice after it leaves your building?" Controllers will talk for six or seven minutes on that without stopping. Most of what we need to qualify the deal is in the answer.

What did not work: telling reps their talk ratio. Everyone nodded and nothing moved.

What did work: each rep picks two of their own calls a week and we listen to ten minutes of each together. They hear it themselves. One account executive was at 71% talk time in January and closing 3 deals a quarter. After eight weeks of this she was at 44%. She closed 7 deals in the third quarter.

Team average by December: 47%.

I trust this because it is what saved my own job. A manager did the same thing to me in my first year as a rep, when I had missed quota three quarters running and was talking for 80% of every call.`,
  },
  {
    title: "The promotion I got wrong",
    content: `My first year managing, 2018, at a previous company. My best rep had closed $1.3 million the year before, nearly double the next person. A team lead position opened, managing five reps, and I gave it to her because she had earned it and because I was afraid she would leave if I did not.

Four months later her own closed revenue for the period was $310,000, against about $430,000 she would normally have done in four months. The five reps under her had not improved. She was spending her days in one-on-ones and spreadsheet reviews, and she told me she dreaded Mondays.

I had taken my best seller out of selling and given her a job that used none of what made her good.

We moved her back. That conversation was hard, and I made sure her pay did not go backwards. Then I went to my VP and got a senior account executive track approved: bigger accounts, a higher commission rate above quota, no direct reports. She was the first person on it. She closed $1.6 million the following year.

The team lead job went to a rep who was in the middle of the pack on revenue and was the person everyone already went to with questions.

What I took from it: promotion to manager is a change of job, and I had been handing it out as a prize.`,
  },
];

// ───────────────────────────────────────────── 5. Lucia Ferrante ─────────────────────────────────────────────

const LUCIA_ABOUT = `- Lucia Ferrante is a brand designer and co-founder of Halfmoon Lane Studio, a two-person studio in Margate
- Designs identities for independent food, drink and hospitality businesses: bakeries, breweries, small hotels, market traders moving into a first shop
- Runs the studio with Jo, a copywriter and strategist; Lucia designs and Jo writes
- 9 years as a designer, the first five at a London packaging agency
- Takes on about 12 identity projects a year, most between £6,000 and £18,000`;

const LUCIA_STORY = `- Left agency life in 2021 after four months on a crisp packet redesign that a new marketing director cancelled in a single email
- Her first studio client was the bakery at the end of her own road; she was paid partly in sourdough for the first year, and that bakery now has three shops
- Nearly closed the studio in 2023 when two clients paid late in the same quarter; now takes 50% upfront without exception`;

const LUCIA_PERSONAL = `- Born in Bologna, grew up in Kent from the age of six
- Lives in Margate above the studio; swims in the tidal pool when it is warm enough and sometimes when it is not
- Collects old fruit crate labels and has too many`;

const LUCIA_RULES = `## Do
- British spelling
- Warm and conversational, as if talking to a client over coffee
- One or two emoji are fine when they add warmth
- Tell it as a story with a beginning and an end

## Don't
- No bullet lists
- No hashtags
- Never talk down to small business owners`;

const LUCIA_VOICE = `- Warm, visual and a bit self-mocking; notices small physical details
- Writes the way she talks to clients, with no design jargon
- Lets a story about one client carry the point`;

const LUCIA_STRATEGY: Strategy = {
  goal: "get_customers",
  goalWhy: "Nearly every project comes from an owner who saw the studio's work for a business like theirs.",
  positioning: "The designer for independent food and drink businesses that are outgrowing a logo a friend made.",
  positioningWhy: "Small owners are intimidated by agencies and badly served by cheap logo services; the studio sits between the two.",
  tagline: "Identities for businesses with flour on their hands.",
  expertise: "Brand identity for bakeries, breweries, cafes and small hotels; packaging and label systems; signage; working within small budgets and print costs.",
  expertiseWhy: "Nine years in design, five of them in packaging, and about 12 identity projects a year.",
  contentMix: [
    { type: "personal", percent: 40 },
    { type: "educational", percent: 30 },
    { type: "authority", percent: 20 },
    { type: "sales", percent: 10 },
  ],
  audienceBalance: [
    { level: "broad", percent: 25, note: "Small business owners" },
    { level: "narrow", percent: 55, note: "Independent food, drink and hospitality owners" },
    { level: "niche", percent: 20, note: "Market traders about to open a first shop" },
  ],
  contentFormats: [
    { format: "image", perWeek: 2, note: "Work in progress and before-and-after" },
    { format: "text", perWeek: 2, note: "Client stories" },
    { format: "carousel", perWeek: 1, note: "Process walk-throughs" },
  ],
  recurringSeries: [
    { name: "On the Shelf", weekday: "tue", description: "One piece of packaging seen in the wild and why it works" },
    { name: "Studio Friday", weekday: "fri", description: "What the two of us got right or wrong this week" },
  ],
};

const LUCIA_KNOWLEDGE = [
  {
    title: "Project notes: label system for a family brewery",
    content: `Client: a family brewery near Whitstable, nine years old, run by a brother and sister. Eleven beers in the range.

The problem as they put it: "People love the beer and can't find it." Every beer had its own label, designed at a different time by a different person, including one drawn by a cousin and one bought from a template site. On a bottle shop shelf the eleven looked like eleven breweries.

Budget £14,500, ten weeks.

What we did: one label shape and size for the whole range, one typeface and a single colour for each beer. A hand-drawn tide line runs around every label at a different height, from low tide for the light beers up to high tide for the stout. Jo wrote a 20-word description for each beer in the same voice.

The moment that nearly sank it: their dad had drawn the original gull logo in 2015 and it did not work at small sizes. They were dreading telling him. We kept his gull exactly as he drew it and printed it on every bottle cap. He cried at the presentation, and then so did I, which was not very professional.

A year on: independent stockists up from 38 to 61. Two regional supermarket listings, which they had been turned down for twice before. Print costs down 22%, because eleven label sizes became one.

The sister's line, which I think about a lot: "For the first time it looks like the same family made all of them."`,
  },
  {
    title: "How we get paid: the 50% rule",
    content: `In the spring of 2023 two clients paid late in the same quarter. One owed £9,200 and paid after 74 days. The other owed £6,750 and paid after 91. At the worst point the studio account had £1,100 in it, and I paid Jo before I paid myself for two months running.

Neither client was dishonest. One was waiting on a loan. The other had simply put our invoice in a pile on a desk in the back office of a very busy restaurant.

Since June 2023 our terms have been: 50% before we start, 25% when the design is signed off and 25% before final files are released. There are no exceptions, including for friends, and including for the bakery.

What I was afraid of: that small businesses would walk away. What happened: of the next 31 enquiries that reached the quote stage, 2 said no because of the terms. The average time to final payment went from 52 days to 6.

Something I did not expect is that projects finish faster. A client who has paid half is a client who answers emails. Our typical identity project used to run to fourteen weeks and now takes about ten, with the same amount of design work in it.

I used to think asking for money upfront was rude. I now think it is the kindest thing we do, for them as much as for us.`,
  },
  {
    title: "Our first client: the bakery and the rubber stamp",
    content: `The bakery at the end of my road in Margate was the studio's first client, in 2021. The owner had been baking from a hatch in a side wall for a year and wanted "a proper logo" before taking on the lease of the shop next door.

She had £600. We agreed £600 plus a loaf a week for a year, which is the best contract I have ever signed.

Printed bags were out of the question at her volumes: the minimum order was 5,000 and she sold about 120 loaves a day. So I drew the logo to work as a rubber stamp, had one made for £38, and she stamped plain brown bags by hand each morning.

The stamp is never quite straight and never quite the same twice. People started photographing the bags. A queue formed on Saturdays that has not really gone away.

She now has three shops and 26 staff, and could afford any printing she likes. The bags are still stamped by hand, by whoever opens up. We did talk about printing them in 2024 and her Saturday staff objected.

What it taught me about small budgets: the limit produced the idea. If she had been able to afford printed bags I would have designed something tidier and worse.`,
  },
];

// ───────────────────────────────────────────── 6. David Oyelaran ─────────────────────────────────────────────

const DAVID_ABOUT = `- David Oyelaran is director of operations at Tamarack Ridge Clinics, a group of 9 primary care and urgent care clinics in central Ohio
- Responsible for scheduling, front desk, staffing, supplies and patient flow: about 310 staff and 190,000 visits a year
- 18 years in healthcare operations; started as a front desk scheduler
- Trained in industrial engineering; prefers simple process tools to big transformation programs
- Writes for clinic managers and operations leads at small and mid-sized healthcare groups`;

const DAVID_STORY = `- His first job was checking in patients at a community clinic in Columbus, where he kept a paper tally of why people waited; the clinic manager used it to change the schedule and made him her assistant
- Spent four years on a large process-improvement program at a hospital system and left because, by his account, it produced 300 slides and no shorter waits
- At Tamarack Ridge he cut the average wait for a new-patient appointment from 26 days to 9 between 2022 and 2024`;

const DAVID_PERSONAL = `- Lives outside Columbus with his wife and three sons
- Referees high school soccer on fall weekends
- Makes his own hot sauce and hands bottles to the clinic managers at the end of the year`;

const DAVID_RULES = `## Do
- Numbered lists are welcome when the steps are in order
- Open with the problem in one or two plain sentences
- Give the number before and the number after
- End with what to try first

## Don't
- No hashtags
- Never use patient details that could identify anyone
- Avoid management jargon

## Banned words
- leverage
- stakeholders
- learnings
- synergy
- world-class`;

const DAVID_VOICE = `- Practical and plain; a colleague sharing what worked at his clinics
- Leads with the problem, then a numbered list, then one thing to try
- Uses real operational numbers: minutes, visits, no-show rates, staff counts`;

const DAVID_STRATEGY: Strategy = {
  goal: "build_authority",
  goalWhy: "He wants clinic managers elsewhere to use and improve on what has worked at his sites, and to attract managers who think this way.",
  positioning: "The operations director who fixes clinic flow with stopwatches and checklists, and publishes the before-and-after numbers.",
  positioningWhy: "Healthcare operations content is dominated by large hospital programs; small clinic groups need fixes a manager can make this week.",
  tagline: "Shorter waits, one small fix at a time.",
  expertise: "Scheduling templates, no-show reduction, front desk staffing and turnover, patient flow, supply management in outpatient clinics.",
  expertiseWhy: "Eighteen years in healthcare operations, from the front desk to nine clinics and 190,000 visits a year.",
  contentMix: [
    { type: "educational", percent: 60 },
    { type: "authority", percent: 25 },
    { type: "personal", percent: 15 },
  ],
  audienceBalance: [
    { level: "broad", percent: 20, note: "Healthcare administrators" },
    { level: "narrow", percent: 55, note: "Clinic managers and operations leads at groups of 2 to 30 sites" },
    { level: "niche", percent: 25, note: "Primary care and urgent care operations" },
  ],
  contentFormats: [
    { format: "text", perWeek: 3, note: "Numbered how-to posts" },
    { format: "carousel", perWeek: 1, note: "Checklists a manager can print" },
  ],
  recurringSeries: [
    { name: "Monday Fix", weekday: "mon", description: "One process problem and the steps that fixed it" },
    { name: "Before and After", weekday: "thu", description: "A metric, what it was, what it is now and what changed" },
  ],
};

const DAVID_KNOWLEDGE = [
  {
    title: "No-show reduction, 2023: what worked and what did not",
    content: `Starting point, January 2023: 17.2 percent of scheduled appointments across our 9 clinics were no-shows. By November it was 8.9 percent. That is about 1,500 fewer empty slots a month.

What worked, in the order we did it:
1. Text reminders at 72 hours and 24 hours, each with a one-tap option to reschedule. Before this we sent one reminder at 24 hours with a phone number to call. Most of the gain came from making it easy to say "I can't make it."
2. We stopped booking routine follow-ups more than 6 weeks out. Appointments booked 3 months ahead had a 31 percent no-show rate. Those patients now go on a recall list and get a text when it is time to book.
3. Each provider holds 20 percent of the day for same-day and next-day appointments, so a no-show slot can be refilled the same morning.
4. The front desk calls every new patient two days before the first visit. New patients were no-showing at 26 percent; after the calls, 12 percent.

What did not work: a $25 no-show fee. We tried it at two clinics for three months. The no-show rate at those clinics moved from 16.8 to 16.1 percent, which is noise. Complaints to the front desk tripled, and the staff who had to collect the fee hated it. We dropped it and refunded the 340 patients who had paid.

What I would tell another group: most no-shows are people who could not find an easy way to cancel. Fix that before you punish anyone.`,
  },
  {
    title: "New-patient wait: 26 days to 9",
    content: `In early 2022 a new patient calling any of our clinics waited an average of 26 days for a first appointment. By mid-2024 it was 9 days. We added two nurse practitioners in that time, but most of the change came from the schedule itself.

What the audit of schedule templates found:
- 31 percent of all slots were restricted to a single visit type (physicals only, procedures only, established patients only). Many of those sat empty while new patients were told there was nothing for four weeks.
- There were 14 visit types. Schedulers needed a laminated chart to pick the right one.
- New-patient slots were at the end of the day, when providers were running late and patients were most likely to cancel.

What we changed:
1. 14 visit types became 4: short, standard, long, procedure.
2. Restrictions came off every slot except procedures.
3. Two new-patient slots per provider per day, first thing in the morning and first after lunch.
4. One central scheduling line for all 9 clinics, staffed by 11 schedulers who can see every provider's calendar. Before, each clinic answered its own phones and could only book its own providers.

Call abandonment (people hanging up before anyone answers) went from 22 percent to 6 percent.

Several providers objected to losing their restricted slots. We ran it as a 60-day trial at two clinics first, showed them their own days had not gotten longer, and the rest agreed.`,
  },
  {
    title: "Front desk turnover: what we changed",
    content: `In 2022 our front desk turnover was 48 percent a year. At some sites we were training a new patient coordinator almost every month. In 2024 it was 21 percent.

Exit interviews said the same three things: pay, no way up, and being yelled at about things they could not fix.

What we did:
1. Raised the starting wage from $16.50 to $19 an hour. That cost about $410,000 a year across 74 front desk staff. Replacing one coordinator was costing us roughly $6,000 in overtime, training time and errors, so at 35 departures a year the raise paid for about half of itself.
2. Created a senior patient coordinator step at 12 months, with a $2 raise and responsibility for training new hires.
3. Moved prior-authorization calls off the front desk to a back-office team of 3. Those calls were the main reason patients at the window waited while the coordinator sat on hold.
4. Gave each front desk a one-page list of what they are allowed to fix on the spot without asking a manager: waive a late fee, set up a copay payment plan, offer a same-day slot.

The fourth one cost nothing, and it came up most often when I asked staff what had changed for them.`,
  },
];

const DAVID_POSTS = [
  `At 7:40 on a Monday I stood in the supply closet at one of our urgent care sites and counted 11 boxes of expired rapid strep tests. On the same shelf: zero boxes of the exam gloves the staff actually use.

The medical assistant who ordered supplies had done it from memory every Thursday for six years. She was good at it. She was also on vacation, and nobody else knew the system because the system was her.

Here is what we set up over the next month, at that site first:

1. Two bins for every item. When the front bin is empty, you pull the back one forward and drop its tag in a tray by the door. The tag is the order.
2. A minimum for each item, written on the shelf label. We set it from 90 days of usage, not from a guess.
3. One person checks the tray on Tuesdays and Fridays. Anyone can be that person, because the tags tell you what to order.
4. Expiry dates face out. Sounds trivial. It's the reason we found the strep tests.

After one quarter, supply spend at that site was down 12 percent and stockouts reported by staff went from 9 a month to 1. The MA got her Thursdays back.

If you want to try this, start with the 20 items you run out of most. Don't start with the whole closet.`,

  `Thirty-eight minutes is how long a patient at our busiest clinic waited between checking in and a provider walking into the room. The visit itself averaged 14.

I assumed the providers were running behind. I was wrong, and I only found out because I followed 40 patients with a stopwatch over two days.

Where the 38 minutes went:

- 9 minutes at the front desk, mostly re-entering insurance details we already had
- 11 minutes in the waiting room while an exam room sat empty, because nobody had marked it as clean
- 6 minutes of rooming and vitals
- 12 minutes alone in the exam room, waiting

The provider was responsible for maybe a third of that last line. The rest was us.

We fixed the second line first because it was free. Every exam room door got a magnetic flag: red means in use, yellow means needs cleaning, green means ready. Whoever turns the room over flips it. The MAs stopped walking the hall to check doors.

That one change took the empty-room wait from 11 minutes to 4. Insurance re-entry took longer to fix and needed IT.

If your waits feel long, time the whole visit before you decide whose fault it is. A stopwatch and a clipboard will tell you more than the scheduling report does.`,

  `Most daily huddles run ten minutes too long, and the extra ten minutes are why people stop listening.

I sat in on huddles at all nine of our clinics last spring. The shortest was 4 minutes. The longest was 22, and by minute 8 two people were looking at their phones under the counter.

The good ones had the same four parts, in the same order, every day:

1. Who is out today and who is covering.
2. Anything unusual on the schedule: a procedure, an interpreter, a patient who needs extra time.
3. One thing that went wrong yesterday and what we're doing about it.
4. Supplies or equipment that are down.

That's the whole agenda. Announcements from the main office go in an email. Birthdays go on the whiteboard. Anything that needs a discussion gets a name next to it and happens afterward, with only the people involved.

The clinic with the 22-minute huddle had a manager who cared a lot and wanted everyone informed. I understand that. But a huddle that covers everything teaches the team that none of it is urgent.

We now hold every site to 7 minutes, standing, in the same spot, with a kitchen timer. The timer felt silly for about a week.

Try this tomorrow: time your huddle without telling anyone. Then decide.`,

  `I rolled out a new phone system across five clinics in 2019 without asking a single scheduler what they thought of it. It is still the most expensive mistake I've made in this job.

On paper it was better. Calls routed by menu, voicemail transcribed, reports on everything. In the first week call abandonment went up instead of down, and a scheduler with 12 years at her clinic told me she had cried in her car.

What I had missed, and what any of them could have told me in ten minutes:

1. Older patients hung up at the menu. About a third of our callers were over 65 and they wanted a person.
2. The old phones had a light that showed which line had been holding longest. The new ones didn't. Schedulers had been steering by that light all day.
3. Transferring a call now took four key presses where it used to take one, so people stopped transferring and took messages on sticky notes.

We spent three months and about $40,000 undoing parts of it.

What I do now is simple. Before any new tool goes live, two of the people who will use it every day get it for two weeks at one site. They keep a list of everything that annoys them. Nothing rolls out until that list has been read out loud, by them, to whoever is paying for it.

The list is never short. It has never once been wrong.`,

  `"We've always done it that way" is what a nurse told me when I asked why the vaccine fridge temperature was being written down by hand, twice a day, at a clinic where the fridge had been sending its own readings to a monitoring system since 2021.

She wasn't being difficult. Nobody had ever told her to stop.

Every clinic has work like this, left over from a problem that got solved some other way. This is how I look for it. It takes about an hour per site.

1. Pick one role. Front desk, MA, nurse. Ask the person to list everything they do in the first and last 30 minutes of a shift.
2. For each item, ask one question: what would happen if you skipped this for a week?
3. If the answer is "nothing" or "I'm not sure," write it down. Don't cancel it yet.
4. Take the list to whoever owns compliance and ask which items are required. Some will be. In my experience about half are not.
5. Retire the rest in writing, so the next new hire isn't trained to do them.

At that clinic we found seven tasks. The hand log was one. Another was a daily confirmation sheet for a fax line that had been disconnected.

Together they added up to about 50 minutes a day across the staff. No one had complained, which is exactly why no one had looked.`,

  `Count the handwritten signs taped up in your clinic. I did this at one of ours in August and stopped at 43.

"Please do NOT put sharps in this bin." "Printer 2 jams, use Printer 1." "DO NOT UNPLUG." "Ask the front desk for the bathroom key." One of them was dated 2017.

I've come to read each sign as a small report. Somebody hit the same problem enough times that they went and found a marker and tape. The sign is what they did because fixing the cause wasn't in their power.

A few of the 43, and what was behind them:

- The printer sign: a $60 roller that had needed replacing for over a year. Nobody knew who to ask.
- The bathroom key: the lock was added after one incident in 2016. The key was now costing the front desk about 30 interruptions a day.
- "DO NOT UNPLUG": a label printer and a space heater sharing one power strip under a desk.

We fixed 19 of the causes in a month. Most took under an hour and less than $100. The signs came down as we went, and the staff noticed that more than anything I said in a meeting that year.

I do the walk at a different site every quarter now, with the clinic manager and a notepad. We don't promise anything on the day.

If you run a site, go count. Then pick the oldest sign and find out who wrote it.`,
];

// ───────────────────────────────────────────── 7. Priyanka Rao (thin) ─────────────────────────────────────────────

const PRIYANKA_ABOUT = `- Priyanka Rao is a product marketing manager at Copperjay Payments, a fintech that makes expense cards for small businesses
- Works on launches, positioning and sales enablement
- Based in New York`;

const PRIYANKA_RULES = `## Do
- Plain language; explain any finance term in a few words

## Don't
- No emojis`;

const PRIYANKA_VOICE = `- Calm and clear; explains one step at a time`;

// ───────────────────────────────────────────── 8. Oskar Lindgren (thin) ─────────────────────────────────────────────

const OSKAR_ABOUT = `- Oskar Lindgren is a leadership coach for first-time managers and new directors
- Runs Northfold Coaching, a solo practice
- Coaches one-on-one and runs small group programs inside companies
- Based in Seattle`;

const OSKAR_VOICE = `- Reflective and encouraging; asks a question before giving advice`;

// ───────────────────────────────────────────── 9. Hannah Brooks (thin, own posts) ─────────────────────────────────────────────

const HANNAH_ABOUT = `- Hannah Brooks is the founder of Oddwren Analytics, a small company that builds reporting tools for independent retailers
- Was a data analyst for eight years before starting the company
- Based in Denver`;

const HANNAH_POSTS = [
  `The owner of a bike shop in Fort Collins prints our weekly sales report every Monday and goes at it with a yellow highlighter. I know this because I was standing in his back room last month, next to a wall of inner tubes, watching him do it.

The report has 23 metrics on it. (I counted later. I built the thing and I still had to count.) He highlighted three: units sold on high-end bikes, service tickets opened, and how many days of stock he had left on the two tire sizes that always run out.

That's it. Three out of 23. He's been a customer for 14 months and has never once looked at the customer lifetime value chart I was so proud of.

My first reaction was mild heartbreak. My second came a day later: I pulled usage logs for everyone, and the pattern held up better than I wanted it to. The median account looks at 4 metrics. Different ones per shop, though, which is the annoying part, because it means I can't just delete the other 19.

So we're trying something. New accounts now start with an empty report and one question: what are the three numbers you'd check if you only had a minute? They can add more. So far, most don't.

I spent eight years as an analyst believing more columns meant more insight. A guy with a highlighter talked me out of it in about ninety seconds, and he wasn't even trying.`,

  `62% of the dashboards we built for customers last year were opened fewer than three times. That's three times ever, not three times a week.

I'd love to tell you I went looking for that number out of rigor. I actually found it because our hosting bill went up and I wanted to know what was eating compute. (Answer: nightly refreshes for charts nobody was looking at.)

Some context, so the number isn't just scary. We had 118 active accounts and 540-ish dashboards. A handful of accounts are power users who open everything daily, and they hide how quiet the rest are if you only look at totals. Per dashboard, the picture is bleak. Per account it's a little kinder: most shops have one or two views they use constantly and a graveyard behind them.

What I think is going on: a dashboard asks you to remember to go look. Shop owners are on the floor, not at a desk. They don't have a "check the dashboard" slot in their day, and honestly neither do I.

So in March we flipped it for 30 accounts as a test. No new dashboards. They get a short email at 7 a.m. on Monday with three numbers and one sentence on what changed. Open rate on those is 71% after eleven weeks, and four owners have replied to ask a follow-up question, which has literally never happened with a chart.

Thirty accounts doesn't prove much, but it's enough for me to stop building dashboards by default.`,

  `Averages lie about small shops, and I say that as someone who put an average at the top of every report for years.

The case that finally got me was a pet supply store, one location, showing an average order value of $41 for October. The owner was thrilled, because September had been $29. She was about to reorder heavily on the premium food she figured was driving it.

I got curious and pulled the orders. There were 1,912 of them. The median was $18. It had been $18 in September too.

What moved the average was two orders. A dog daycare down the street had started buying in bulk, once for $9,300 and once for $11,800. Take those out and October looks almost exactly like September. (Do the math if you don't believe me. I did it three times.)

Nothing was wrong with the data, and the average was calculated correctly. It was just answering a question nobody had asked, something like "what if every customer were a blend of a retiree buying cat treats and a daycare buying a pallet?"

For a store doing 60 orders a day, a couple of outliers can drag the mean pretty much anywhere. So we changed the default. Reports now lead with the median, and the mean shows up underneath with a note whenever the two disagree by more than 25%.

It makes the report slightly uglier. The owner didn't triple her premium food order, though, so I'm fine with ugly.`,

  `I shipped a chart with the y-axis starting at 80, and a customer changed her staffing because of it.

The chart showed weekday foot traffic for a gift shop. Tuesday's bar looked about half the height of Saturday's. The real numbers were 84 visitors and 97. That's a 13% gap drawn like a 50% one, because I'd let the charting library pick the axis and didn't look twice.

She cut Tuesday from two staff to one. Reasonable, given what I'd shown her! Then Tuesdays got slammed at lunch, a line formed, and she emailed to ask whether the traffic counter was broken.

It wasn't. I was.

I've read the books. I have opinions about truncated axes that I will share at parties if not stopped. And I still did it, on a Thursday, because the default looked fine at a glance and I had six other things open.

What I changed afterward is boring on purpose. Bar charts in our product can't start anywhere but zero now. There's no setting for it. If the differences are too small to see on a zero-based bar chart, the product switches to a table with the percent change next to each number, because "too small to see" is itself the finding.

I also called her and explained. She put the second person back on Tuesdays and was nicer about it than I deserved.

Has a chart ever talked you into something the numbers didn't support?`,

  `"Is that good?" is the question I get about every single number we show, and for a long time I thought it meant the customer didn't understand the metric.

They understood it fine. A toy store owner knows what a 3.1% return rate is. What she doesn't know, and what I wasn't telling her, is whether 3.1% is a relief or a problem.

A number with nothing next to it is trivia. So this is the order I go through now whenever we add a metric, cheapest comparison first.

Same shop, same week last year. This is the best one for retail because it handles seasonality for free. If we have the history, it goes right beside the number.

Same shop, trailing eight weeks. That's for newer accounts with no last year. I show it as a range, since a single prior week is too noisy to mean anything.

Similar shops. We have enough accounts now to say "stores your size in your category run between 2% and 5%." I was nervous about this one (privacy, small samples), so it only appears when there are at least 20 shops in the group.

A target the owner typed in. Least used, most loved by the people who use it.

If none of those are available, we don't show the number yet. That felt extreme when I proposed it. But I've watched people stare at an orphaned metric, shrug and close the tab, and I'd rather show four numbers that mean something.`,

  `We ran a test on our own pricing page and I almost called it after nine days. I'm glad I'm slow.

Version B put the annual plan first. After nine days we had 212 visitors, with 11 signups on A and 19 on B. That looks like B winning by a mile, and I had a celebratory message half typed.

Then the analyst in me (she's still in there, she just has less time) did the unglamorous check. With numbers that small, the uncertainty on each rate is enormous. Roughly: A somewhere between 5% and 17%, B between 11% and 26%. Those ranges overlap a lot. If I'd flipped a coin to assign signups, I'd see a gap this size fairly often.

We let it run. At six weeks we had 1,040 visitors and the split was 58 to 63. Basically a tie, with B a hair ahead and nowhere near the early blowout.

What gets me is how sure I felt on day nine. I teach customers about this! I have a slide! And there I was, ready to redesign the page off 30 signups because the result agreed with what I already believed.

Two rules I've since written on an actual sticky note. Decide the sample size before the test starts, and write it down where someone else can see it. If a result makes me happy, wait a week before doing anything about it.

The pricing page still has the monthly plan first. Turns out it didn't matter much either way.`,
];

// ───────────────────────────────────────────── 10. Marcus Bell (thin) ─────────────────────────────────────────────

const MARCUS_ABOUT = `- Marcus Bell is a freelance copywriter
- Writes landing pages, email sequences and product pages for small software and e-commerce companies
- Freelance since 2020
- Based in Philadelphia`;

const MARCUS_RULES = `## Don't
- No em dashes
- No exclamation marks

## Banned words
- delve
- elevate
- unlock
- game-changer
- supercharge`;

const MARCUS_VOICE = `- Blunt and dry; short lines, plain words`;

// ───────────────────────────────────────────── The twelve ─────────────────────────────────────────────

const persona = (id: string, rest: Omit<Persona, "id" | "identity">): Persona => ({ id, identity: personaIdentity(id), ...rest });

export const PERSONAS: Persona[] = [
  persona("ines-carvalho", {
    profile: { fullName: "Ines Carvalho", jobTitle: "Fractional CFO", company: "Ledgerwick Advisory", language: "en-GB", timezone: "Europe/London" },
    voice: "analytical",
    memory: {
      "identity/about": INES_ABOUT,
      "identity/story": INES_STORY,
      "identity/personal": INES_PERSONAL,
      "writing/rules": INES_RULES,
      "voice/style": INES_VOICE,
    },
    strategy: INES_STRATEGY,
    knowledge: INES_KNOWLEDGE,
    style: { kind: "own", samplePosts: INES_POSTS },
    material: "rich",
  }),
  persona("tobias-reinholt", {
    profile: { fullName: "Tobias Reinholt", jobTitle: "Engineering Lead", company: "Brackwell Route Systems", language: "en-US", timezone: "America/Chicago" },
    voice: "terse",
    memory: {
      "identity/about": TOBIAS_ABOUT,
      "identity/story": TOBIAS_STORY,
      "identity/personal": TOBIAS_PERSONAL,
      "writing/rules": TOBIAS_RULES,
      "voice/style": TOBIAS_VOICE,
    },
    strategy: TOBIAS_STRATEGY,
    knowledge: TOBIAS_KNOWLEDGE,
    style: { kind: "own", samplePosts: TOBIAS_POSTS },
    material: "rich",
  }),
  persona("amara-diallo", {
    profile: { fullName: "Amara Diallo", jobTitle: "Independent Recruiter", company: "Saltmarsh Search", language: "en-GB", timezone: "Europe/London" },
    voice: "storyteller",
    memory: {
      "identity/about": AMARA_ABOUT,
      "identity/story": AMARA_STORY,
      "identity/personal": AMARA_PERSONAL,
      "writing/rules": AMARA_RULES,
      "voice/style": AMARA_VOICE,
    },
    strategy: AMARA_STRATEGY,
    knowledge: AMARA_KNOWLEDGE,
    style: { kind: "own", samplePosts: AMARA_POSTS },
    material: "rich",
  }),
  persona("kenji-watabe", {
    profile: { fullName: "Kenji Watabe", jobTitle: "VP of Sales", company: "Fennick Billing Software", language: "en-US", timezone: "America/New_York" },
    voice: "blunt",
    memory: {
      "identity/about": KENJI_ABOUT,
      "identity/story": KENJI_STORY,
      "identity/personal": KENJI_PERSONAL,
      "writing/rules": KENJI_RULES,
      "voice/style": KENJI_VOICE,
    },
    strategy: KENJI_STRATEGY,
    knowledge: KENJI_KNOWLEDGE,
    style: { kind: "preset", slug: "blunt-operator" },
    material: "rich",
  }),
  persona("lucia-ferrante", {
    profile: { fullName: "Lucia Ferrante", jobTitle: "Brand Designer and Co-founder", company: "Halfmoon Lane Studio", language: "en-GB", timezone: "Europe/London" },
    voice: "warm",
    memory: {
      "identity/about": LUCIA_ABOUT,
      "identity/story": LUCIA_STORY,
      "identity/personal": LUCIA_PERSONAL,
      "writing/rules": LUCIA_RULES,
      "voice/style": LUCIA_VOICE,
    },
    strategy: LUCIA_STRATEGY,
    knowledge: LUCIA_KNOWLEDGE,
    style: { kind: "preset", slug: "warm-storyteller" },
    material: "rich",
  }),
  persona("david-oyelaran", {
    profile: { fullName: "David Oyelaran", jobTitle: "Director of Operations", company: "Tamarack Ridge Clinics", language: "en-US", timezone: "America/New_York" },
    voice: "list-led",
    memory: {
      "identity/about": DAVID_ABOUT,
      "identity/story": DAVID_STORY,
      "identity/personal": DAVID_PERSONAL,
      "writing/rules": DAVID_RULES,
      "voice/style": DAVID_VOICE,
    },
    strategy: DAVID_STRATEGY,
    knowledge: DAVID_KNOWLEDGE,
    style: { kind: "own", samplePosts: DAVID_POSTS },
    material: "rich",
  }),
  persona("priyanka-rao", {
    profile: { fullName: "Priyanka Rao", jobTitle: "Product Marketing Manager", company: "Copperjay Payments", language: "en-US", timezone: "America/New_York" },
    voice: "warm",
    memory: { "identity/about": PRIYANKA_ABOUT, "writing/rules": PRIYANKA_RULES, "voice/style": PRIYANKA_VOICE },
    strategy: null,
    knowledge: [],
    style: { kind: "preset", slug: "calm-explainer" },
    material: "thin",
  }),
  persona("oskar-lindgren", {
    profile: { fullName: "Oskar Lindgren", jobTitle: "Leadership Coach", company: "Northfold Coaching", language: "en-US", timezone: "America/Los_Angeles" },
    voice: "storyteller",
    memory: { "identity/about": OSKAR_ABOUT, "voice/style": OSKAR_VOICE },
    strategy: null,
    knowledge: [],
    style: { kind: "preset", slug: "coach" },
    material: "thin",
  }),
  persona("hannah-brooks", {
    profile: { fullName: "Hannah Brooks", jobTitle: "Founder", company: "Oddwren Analytics", language: "en-US", timezone: "America/Denver" },
    voice: "analytical",
    memory: { "identity/about": HANNAH_ABOUT },
    strategy: null,
    knowledge: [],
    style: { kind: "own", samplePosts: HANNAH_POSTS },
    material: "thin",
  }),
  persona("marcus-bell", {
    profile: { fullName: "Marcus Bell", jobTitle: "Freelance Copywriter", company: "Self-employed", language: "en-US", timezone: "America/New_York" },
    voice: "blunt",
    memory: { "identity/about": MARCUS_ABOUT, "writing/rules": MARCUS_RULES, "voice/style": MARCUS_VOICE },
    strategy: null,
    knowledge: [],
    style: { kind: "preset", slug: "punchy-minimalist" },
    material: "thin",
  }),
  persona("sofia-almeida", {
    profile: { fullName: "Sofia Almeida", jobTitle: "Customer Success Manager", company: "Wrenfield Software", language: "en-US", timezone: "America/Denver" },
    voice: "warm",
    memory: {},
    strategy: null,
    knowledge: [],
    style: null,
    material: "none",
  }),
  persona("ethan-park", {
    profile: { fullName: "Ethan Park", jobTitle: "Mechanical Engineer", company: "Ironbrook Pump Works", language: "en-US", timezone: "America/Detroit" },
    voice: "terse",
    memory: {},
    strategy: null,
    knowledge: [],
    style: null,
    material: "none",
  }),
];
