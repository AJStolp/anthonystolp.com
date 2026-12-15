import type { BlogPost } from "@/content/schema/blog-post";

export default {
  about: [
    { type: "City", name: "West Bend, WI" },
    { type: "City", name: "Port Washington, WI" },
    { type: "AdministrativeArea", name: "Washington County, WI" },
    { type: "AdministrativeArea", name: "Ozaukee County, WI" },
  ],
  body: [
    {
      paragraph: [
        "I'm {name}, a Realtor with {brokerage}. I work with homeowners in Ozaukee County and nearby Washington County, and new construction is one of the questions I hear most when someone is thinking about selling. Two projects made local news this month, one in West Bend and one in Port Washington. Here is what was actually approved or filed, and how I would think about it if you own a home nearby.",
      ],
    },
    { heading: "West Bend: Silver Creek Subdivision" },
    {
      paragraph: [
        "On Monday, December 7, 2026, the West Bend Common Council approved the developer agreement for Silver Creek Subdivision, and the vote was unanimous. The West Bend Daily News reported on December 9 that the agreement covers a 350 lot subdivision of single family and two family homes at the southeast corner of South Main Street and West Rusco Drive, on the city's south side.",
      ],
    },
    {
      paragraph: [
        "The same report says the homes planned there range from single family houses to attached ranch style villas and terrace homes, and that the process started back in July 2025, so this has been moving for a while.",
      ],
    },
    { heading: "Port Washington: Solais Apartments" },
    {
      paragraph: [
        "On December 14, 2026, BizTimes reported that Pewaukee based Bielinski Homes filed plans with the Port Washington Plan Commission for Solais Apartments. The plans call for a project of about $30 million with 175 market rate apartments in five three story buildings, 35 units each, at 2326 to 2332 Sunset Road. BizTimes also noted that two earlier residential proposals for that site did not move ahead.",
      ],
    },
    {
      paragraph: [
        "Sources: ",
        {
          text: "West Bend Daily News, December 9, 2026, on the Silver Creek developer agreement",
          href: "https://westbenddailynews-wi.newsmemory.com/rss.php?date=20261209&edition=West+Bend+Daily+News&subsection=Local&page=wb_03a_1209.pdf.0&id=art_1.xml&device=",
        },
        ", and ",
        {
          text: "BizTimes, December 14, 2026, on Solais Apartments",
          href: "https://biztimes.com/175-unit-apartment-complex-planned-in-port-washington/",
        },
        ".",
      ],
    },
    { heading: "Approved or filed is not the same as built" },
    {
      paragraph: [
        "This is the part that gets lost when a headline says new homes are coming. An approved developer agreement means the city and the developer have settled the terms for moving forward. Filed plans mean a project has been proposed to the city for review. Neither one puts a finished house or apartment on the street. Subdivisions get built in phases, and apartment buildings take time to permit and construct. Plans can also change along the way, and as the Solais site shows, earlier proposals do not always make it.",
      ],
    },
    { heading: "What it could mean for buyers" },
    {
      paragraph: [
        "For buyers, more new construction can mean more choices over time. Someone who wants a brand new home with a builder warranty may wait for new lots or new buildings. Others would rather have an established yard, a finished street, or a home they can move into sooner, and those buyers still look at existing homes. New apartments can also give renters another option in town.",
      ],
    },
    {
      paragraph: [
        "How much any of this changes the picture for a particular street depends on timing, on what actually gets built, and on how many homes are for sale when it does. Nobody can say that with certainty today, and I would be careful with anyone who claims to.",
      ],
    },
    { heading: "What it could mean if you own a home nearby" },
    {
      paragraph: [
        "If you own an existing home in West Bend or Port Washington, news like this is worth knowing about, but it is not a reason to panic or to assume your home is worth less. Buyers compare the homes they can walk through. Your location, your lot, your condition and updates, and how your home is priced against recent nearby sales still do most of the work.",
      ],
    },
    {
      paragraph: [
        "It is also worth remembering that the two projects are different. Silver Creek is planned for single family and two family homes, so once those homes are built and sold, they become part of the pool of homes buyers compare. Solais is apartments, which is a different kind of housing from a single family home. Either way, an existing home has something new construction does not: it is there now, and a buyer can see exactly what they are getting.",
      ],
    },
    { heading: "If you are thinking of selling" },
    {
      paragraph: [
        "My advice is simple. Know what your home is worth based on recent sales near you, not on headlines about future projects. If you are in West Bend, you can start with my ",
        { text: "West Bend home value page", href: "/search/west-bend-home-value" },
        ". If you are in Port Washington, start with the ",
        { text: "Port Washington home value page", href: "/search/port-washington-home-value" },
        ". You can also read more about ",
        { text: "how selling with me works", href: "/sell" },
        ".",
      ],
    },
    { heading: "Get a clear read on your home" },
    {
      paragraph: [
        "If you want a straight answer on your home, send me your address through my ",
        { text: "free home value page", href: "/home-value" },
        ". I look at the recent sales that match your home and send you an honest range, with the sales I used. Or call or text me at ",
        { text: "{cell}", href: "tel:{cell}" },
        " and we can talk it through. You work with me directly, and there is no pressure to list.",
      ],
    },
  ],
} satisfies BlogPost;
