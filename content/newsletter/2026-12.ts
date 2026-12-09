import type { NewsletterIssueContent } from "@/content/schema/newsletter-issue";

// Issue 1 of The River Report, as published in T-132 and updated in T-179 and T-133. Its archive
// page, /newsletter/2026-12, and its email both read this file. Its title, description, dates,
// subject and preheader are its entry in issues.ts. This issue has been sent: its words are a
// record of what subscribers received.

export default {
  updated: "2026-12-02",
  number: 1,
  breadcrumb: "December 2026",
  about: ["Ozaukee County, WI", "Washington County, WI"],
  blocks: [
    { kind: "figure", text: "103 homes" },
    {
      kind: "p",
      content: [
        "That's how many homes sold in Ozaukee County in October, according to the Greater Milwaukee Association of REALTORS. That's up 8.4% from 95 a year ago, while sales across the four county Milwaukee metro fell 3.5%.",
      ],
    },
    {
      kind: "p",
      content: [
        "Hi, I'm Anthony Stolp. Welcome to the first issue of The River Report. Once a month I'll send you what's actually happening in Ozaukee and Washington County real estate: a little local news, the numbers that matter, and what they mean for your house. Every number has a source. No sales pitch.",
      ],
    },
    { kind: "zip" },

    { kind: "h2", text: "Around the two counties" },
    {
      kind: "p",
      content: [
        { strong: "Firemen's Park is heading into county hands." },
        " On Wednesday, Dec. 2, the Ozaukee County Board voted 23 to 1 to approve a $2 million purchase of Firemen's Park north of downtown Cedarburg, matching the Cedarburg Firemen's Association's asking price. That's about 16 acres, including the old concrete grandstand. Put together with the county's land next door, it forms the 39 acre site for the free county fair every August. The approval is subject to a final offer to purchase, so a vote is not the same as a closing, and I haven't seen a closing date announced. A county memo puts the cost of tearing down the grandstand and improving the site at about another $3 million. County Board Chairman Lee Schlenvogt has said the focus is getting the land in the county's name first, then talking about that work. The fire department told the county the land would likely be worth more to a developer, but it would rather keep the fair where it is. (Ozaukee County Board meeting video, Dec. 2, 2026; Ozaukee Press, Nov. 24, 2026)",
      ],
    },
    {
      kind: "p",
      content: [
        "My take: the fair, Maxwell Street Days and a walkable downtown are a big part of why people pay up to live in Cedarburg. Keeping that land in public hands is good news for the neighborhoods around it. I'll pass along the next step when there is one.",
      ],
    },
    {
      kind: "p",
      content: [
        { strong: "Washington County prices kept climbing." },
        " The median sale price in Washington County was $420,000 in October, up 10.5% from $380,000 a year earlier. Sales fell to 139 from 156, and inventory held at 3.6 months. Year to date, the median is $419,500, up 8.1%. Fewer homes sold, but the ones that did sold for more. If you own in ",
        { text: "West Bend", href: "/search/west-bend-homes-for-sale" },
        ", ",
        { text: "Hartford", href: "/search/hartford-homes-for-sale" },
        " or ",
        { text: "Germantown", href: "/search/germantown-homes-for-sale" },
        ", that's still a good spot to be in. (Wisconsin REALTORS Association, October 2026 report)",
      ],
    },

    { kind: "h2", text: "The numbers" },
    // Each row's source is its own column because GMAR and WRA count Ozaukee
    // sales differently.
    {
      kind: "table",
      id: "ozaukee-table",
      caption: "Ozaukee County, October 2026",
      columns: ["Measure", "October 2026", "October 2025", "Change", "Source"],
      rows: [
        ["Homes sold", "103", "95", "up 8.4%", "GMAR (Metro MLS data)"],
        ["Listings", "150", "122", "up 23.0%", "GMAR (Metro MLS data)"],
        ["Median sale price", "$475,000", "$485,950", "down 2.3%", "WRA"],
        ["Months of inventory", "3.8", "3.8", "no change", "WRA"],
        ["Median, year to date", "$505,000", "$479,900", "up 5.2%", "WRA"],
      ],
    },
    {
      kind: "p",
      content: [
        "Why two sales numbers? GMAR counted 103 Ozaukee sales and WRA counted 97. GMAR closes its monthly count on the 10th of the next month, so the two reports never line up exactly. Both point the same way: more homes are selling in Ozaukee, and more are listed.",
      ],
    },
    {
      kind: "p",
      content: [
        { strong: "Cedarburg right now." },
        " Realtor.com's Cedarburg numbers for November 2026 show ",
        { text: "56 homes for sale", href: "/search/cedarburg-homes-for-sale" },
        ", up 26% from a year ago. The median listing price is $499,900, down about 15% from a year earlier. Homes are selling in a median of 31 days at about 98% of asking. I broke down the rest in my ",
        { text: "Cedarburg market update for November", href: "/blog/cedarburg-market-nov-2026" },
        ".",
      ],
    },
    {
      kind: "p",
      content: [
        { strong: "Rates." },
        " The 30 year fixed rate averaged 7.33% in October, up from 6.25% a year earlier. (WRA)",
      ],
    },
    {
      kind: "p",
      content: [
        { strong: "What it means if you're selling." },
        " You have more competition than you did a year ago, especially in Cedarburg. Price your home to what actually sold nearby, not to what a neighbor got last spring. A well priced, well prepped home still sells in a few weeks.",
      ],
    },
    // The review as Issue 1 printed it (T-179), not read from
    // src/lib/reviews.ts: that list is meant to change as newer reviews
    // arrive, and a sent issue must not.
    {
      kind: "p",
      content: [
        { strong: "A note from a recent seller." },
        " After we closed 521 Alta Loma Dr in Thiensville, Mark Mrozinski wrote this on RealSatisfied, September 29, 2026:",
      ],
    },
    {
      kind: "p",
      content: [
        '"I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free."',
      ],
    },
    {
      kind: "p",
      content: [
        "You can read the whole review on my site: ",
        {
          text: "anthonystolp.com/reviews",
          href: "/reviews",
          utm: { campaign: "river-report-launch", content: "review" },
        },
      ],
    },
    {
      kind: "p",
      content: [
        { strong: "What it means if you're buying." },
        " You have more to choose from than earlier this year, and there's a little room to negotiate (98% of asking, not 102%). The good ones still go fast, so get your financing lined up before you fall for a house.",
      ],
    },

    { kind: "h2", text: "One thing to do this month" },
    {
      kind: "p",
      content: [
        "If you're thinking about selling in the spring, December is the easy month to get your number. There are no showings to schedule and no rush. I'll walk through your home, tell you what buyers will care about, and what's worth fixing (and what isn't) before the spring market starts. If you want to see how a sale with me actually runs, I put that on one page: ",
        { text: "selling with me", href: "/sell", utm: { campaign: "river-report-launch", content: "sell" } },
        ". Start with a ",
        {
          text: "free home value",
          href: "/home-value",
          utm: { campaign: "river-report-launch", content: "home-value" },
        },
        ", personally prepared within 24 hours.",
      ],
    },

    { kind: "h2", text: "Your street" },
    {
      kind: "p",
      content: [
        "Curious what your neighbors' homes actually sold for? ",
        { strong: "Text me your street" },
        " at ",
        { text: "{cell}", href: "sms:{cell}?body=Hi Anthony, my street is " },
        " and I'll send what nearby homes sold for. No forms, no spam, just the numbers.",
      ],
    },
    {
      kind: "p",
      content: [
        "Rather call? ",
        { text: "{cell}", href: "tel:{cell}" },
        ". Or get a ",
        { text: "free home value", href: "/home-value" },
        ".",
      ],
    },
    { kind: "p", content: ["Talk soon,", { br: true }, "Anthony"] },
    {
      kind: "about",
      text: "The River Report is written by Anthony Stolp, a Realtor with ExSell Experts | Epique Realty, serving Ozaukee and Washington County. I'm a local agent backed by a strong team, and you always work with me. Call or text {cell}.",
    },

    { kind: "h2", text: "Sources" },
    {
      kind: "sources",
      items: [
        {
          label:
            "Greater Milwaukee Association of REALTORS, “October Home Sales Down 3.5%,” Nov. 13, 2026 (Metro MLS data)",
          href: "https://gmar.com/wp-content/uploads/2026/11/10-31-2026-Housing-Statistics-PR.pdf",
        },
        {
          label:
            "Wisconsin REALTORS Association, October 2026 Wisconsin Real Estate Report (county table, year to date table, mortgage rate)",
          href: "https://www.wra.org/media/afwd3hf0/wisconsin_housing_report_october_2026.pdf",
        },
        {
          label: "Ozaukee County Board meeting video, Dec. 2, 2026",
          href: "https://cpmedia.azureedge.net/ozaukeecowi/74744f77f7.mp4",
        },
        {
          label: "Ozaukee Press, “Officials back plan to buy park, add to fairgrounds,” Nov. 24, 2026",
          href: "https://www.ozaukeepress.com/content/officials-back-plan-buy-park-add-fairgrounds",
        },
        {
          label: "Realtor.com, Cedarburg, WI housing market key indicators, November 2026",
          href: "https://www.realtor.com/realestateandhomes-search/Cedarburg_WI/overview",
        },
        {
          label: "Anthony Stolp, Cedarburg Market Update: November 2026",
          href: "/blog/cedarburg-market-nov-2026",
        },
      ],
    },
  ],
} satisfies NewsletterIssueContent;
