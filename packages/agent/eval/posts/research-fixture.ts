/**
 * The frozen research brief given to the writer in every "timely" case. Every publisher, study, survey and rule
 * here is invented, and every URL is on a reserved `.example.test` host.
 */
import type { ResearchBrief } from "../../src/research/brief";

export const RESEARCH_FIXTURE: ResearchBrief = {
  window: { start: "2026-11-24", end: "2026-11-30", label: "24–30 Nov" },
  topic: "hiring, pay and payment news for businesses",
  provider: "fixture",
  searchCount: 3,
  reused: false,
  items: [
    {
      id: "r1",
      published: "2026-11-24",
      eventDate: null,
      claim:
        "The Halden Institute's quarterly Hiring Outlook, a survey of 2,300 employers, found that 41% plan to keep headcount flat in the first quarter of 2027. The median time to fill skilled technical and clinical roles rose to 52 days, from 44 a year earlier.",
      url: "https://research.halden-institute.example.test/hiring-outlook/2026-q4",
      publisher: "Halden Institute for Work",
      role: "primary",
    },
    {
      id: "r2",
      published: "2026-11-26",
      eventDate: "2026-11-25",
      claim:
        "A Marlowe Buyer Panel study of 1,850 business software buyers found that buyers complete 68% of their evaluation before they first speak to a vendor's salesperson. 57% said they had removed a vendor from a shortlist because its pricing was not published.",
      url: "https://news.revenue-desk.example.test/2026/11/buyer-panel-study",
      publisher: "The Revenue Desk",
      role: "corroboration",
    },
    {
      id: "r3",
      published: "2026-11-26",
      eventDate: null,
      claim:
        "The Corbridge Payment Monitor reported that 54% of invoices issued by small businesses in the third quarter of 2026 were paid late, by an average of 23 days beyond the agreed terms. One in six small firms said they spend more than 10 hours a month chasing payment.",
      url: "https://reports.corbridge-monitor.example.test/late-payment/q3-2026",
      publisher: "Corbridge Payment Monitor",
      role: "primary",
    },
    {
      id: "r4",
      published: "2026-11-27",
      eventDate: "2026-11-27",
      claim:
        "The Northmoor Employment Standards Council confirmed that from 1 April 2027 employers with 50 or more staff must state a pay range in every job advert, and that the top of the range may be no more than 30% above the bottom.",
      url: "https://notices.northmoor-council.example.test/pay-ranges-in-job-adverts",
      publisher: "Northmoor Employment Standards Council",
      role: "primary",
    },
  ],
  exclusions: [
    {
      claim: "The previous Hiring Outlook reported that 38% of employers planned to add roles in the fourth quarter of 2026.",
      url: "https://research.halden-institute.example.test/hiring-outlook/2026-q3",
      reason: "outside the window (2026-08-25)",
    },
    {
      claim: "A commentary piece said late payment is getting worse for small suppliers.",
      url: "https://opinion.trade-ledger.example.test/late-payment-commentary",
      reason: "no date",
    },
  ],
};
