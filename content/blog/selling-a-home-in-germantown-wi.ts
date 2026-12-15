import type { BlogPost } from "@/content/schema/blog-post";

export default {
  about: [
    { type: "City", name: "Germantown, WI" },
    { type: "AdministrativeArea", name: "Washington County, WI" },
  ],
  body: [
    {
      paragraph: [
        "I'm {name}, a Realtor with {brokerage}. If you are thinking about selling in Germantown, the number that matters is what homes like yours actually sold for, not a village average. I look at recent Germantown sales that match your home, and I send you an honest range within 24 hours with the sales I used. Here is how that works, what it is like to work with me, and a few simple ways to get your home ready.",
      ],
    },
    { heading: "Why a village average is not your home's price" },
    {
      paragraph: [
        "Germantown has a real mix of homes. There are mid century ranches, homes in later subdivisions, newer two story homes, and condos. Those homes do not all draw the same buyers. An average across the whole village blends all of that together, so it can land well above or well below what your own home would bring. A good price starts with the handful of recent sales that look like your home.",
      ],
    },
    { heading: "How I price a Germantown home" },
    {
      paragraph: [
        "When I put together a range for a Germantown home, I match comparable sales on the things buyers actually notice and pay for.",
      ],
    },
    {
      paragraph: [
        { text: "Location within the village. ", strong: true },
        "Two homes with the same square footage can sit on very different lots, with different traffic and a different distance to I-41 or County Line Road. Being close to the corridor can help the drive and raise questions about noise. I compare your home with sales in a similar setting, not just a similar size.",
      ],
    },
    {
      paragraph: [
        { text: "Lot. ", strong: true },
        "Lot size, privacy, and what sits behind the yard all shape how buyers see a home. A home on a quiet, private lot and a similar home on a busy corner are not the same sale.",
      ],
    },
    {
      paragraph: [
        { text: "School attendance. ", strong: true },
        "Buyers check the Germantown School District assignment early, including the elementary feeder. I confirm yours before we list, so the comparison sales line up with the homes those buyers are also looking at.",
      ],
    },
    {
      paragraph: [
        { text: "HOA or condo fees. ", strong: true },
        "An HOA can be a plus for some buyers and a hard no for others. If your home has an association or condo fee, that cost is part of what a buyer compares each month, so it has to be part of the value, not a footnote.",
      ],
    },
    {
      paragraph: [
        { text: "Condition and updates. ", strong: true },
        "Kitchens, baths, roofs, and mechanicals still move the number. In a village with both older ranches and newer construction, buyers will compare your updates to what they can get down the street. I will tell you which work is likely to pay off here, and which work you would be doing for yourself.",
      ],
    },
    {
      paragraph: [
        "From there, I send you a range with those reasons written out, along with the sales behind it. You see why the number is what it is, not just a figure. If you want a sharper number, I will walk through the home and look at what photos cannot show.",
      ],
    },
    { heading: "What working with me looks like" },
    {
      paragraph: [
        "You work with me directly, from the first number to closing. I am the one who walks your home, sets the pricing with you, and negotiates for you.",
      ],
    },
    {
      paragraph: [
        "It starts with honest pricing within 24 hours. Then we walk through the house together and I tell you what is worth doing before it goes live and what to leave alone, so you do not spend money that will not come back in the price. Your home gets photos taken to sell it, because the photos are the first showing every buyer gets. Once it is on the market, I set up showings around your schedule.",
      ],
    },
    {
      paragraph: [
        "When offers come in, I walk you through each one: price, terms, contingencies, and how solid the financing is. I negotiate hard for you and tell you straight when an offer is worth taking. You can see the full process on my ",
        { text: "selling page", href: "/sell" },
        ".",
      ],
    },
    { heading: "Simple prep tips before you list" },
    {
      paragraph: [
        "You do not need a big remodel to make a good first impression. These are the things I usually suggest first.",
      ],
    },
    {
      paragraph: [
        "Clear the clutter. Pack up what you do not use every day, thin out closets, and clear off counters. Rooms look bigger and buyers can picture their own things there.",
      ],
    },
    {
      paragraph: [
        "Deep clean, including windows and floors. A clean home tells buyers the house has been cared for.",
      ],
    },
    {
      paragraph: [
        "Fix the small things. Sticky doors, dripping faucets, burned out bulbs, and loose handles are easy to overlook when you live there, and buyers notice them.",
      ],
    },
    {
      paragraph: [
        "Tidy the outside. Mow, trim, clear the walks, and put away hoses and toys. In a Wisconsin winter, keep the driveway and front steps clear of snow and ice.",
      ],
    },
    {
      paragraph: [
        "Gather your paperwork. Receipts for a new roof, furnace, or windows, plus any HOA or condo documents, help answer buyer questions quickly.",
      ],
    },
    { heading: "Get your Germantown home value" },
    {
      paragraph: [
        "If you are wondering what your Germantown home could sell for, start with my ",
        { text: "Germantown home value page", href: "/search/germantown-home-value" },
        ". Send me your address and a few details, and within 24 hours you will have a free price range from me, built from local sales, with my reasons written out. You can also use the main ",
        { text: "home value page", href: "/home-value" },
        ", or call or text me at ",
        { text: "{cell}", href: "tel:{cell}" },
        ". It costs you nothing, and you are under no obligation to list with me. If the honest answer is that now is not the right time to sell, I will tell you that too.",
      ],
    },
  ],
} satisfies BlogPost;
