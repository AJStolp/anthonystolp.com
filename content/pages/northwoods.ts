import type { NorthwoodsPage } from "@/content/schema/northwoods";

export default {
  updated: "2026-11-26",
  seo: {
    title: "Marinette County Land and Cabins · Jay and Anthony Stolp",
    shareTitle: "From the ground and air, we know this land.",
    description:
      "Rural land with no address, just coordinates? We'll get out there, walk it, fly it, and market it right. Land, cabins, and lake homes in Marinette County, WI.",
    imageAlt: "Aerial view of a river winding through fall forest near Pembine, Marinette County",
  },
  hero: {
    imageAlt: "Aerial view of a river winding through fall forest near Pembine, Marinette County",
    eyebrow: "Marinette County · Northwoods",
    h1: "From the ground and air, we know this land.",
    lead: "This place runs deep in our family.",
    search: "Search Northwoods land",
    call: "Call or Text Us",
  },
  story: {
    heading: "Our story.",
    items: [
      {
        title: "Where we grew up",
        body: "We have a deep, personal connection to the Northwoods and the Upper Peninsula. Our history up here spans our entire lives, starting as kids exploring the endless fire lanes and learning to hunt on this very land. We grew up camping back at Morgan Park campground and making epic runs up to Iron Mountain for a KFC feast back when that was a special treat. Today, as adults, we still spend every possible weekend up here, hiking the trails, finding new spots, and going back to the ones we love like Four Seasons and Kremlin Road.",
      },
      {
        title: "From the ground and air",
        body: "We know these forests and backroads from decades of walking and driving them, and lately from flying them too. Our drone work lets us show buyers what we already know from the ground. We know which shorelines hold the best evening sun and where the most secluded parcels are.",
      },
      {
        title: "Your place up north",
        body: "We're not selling a market from a map. We're helping you find a piece of a place we love. We know Marinette County from a lifetime of being part of it. Put that history, and the view from the drone, to work on your search or your sale.",
      },
    ],
  },
  search: {
    eyebrow: "Active listings",
    heading: "Search Northwoods listings.",
    body: "Homes, cabins, lake lots, and land across Marinette County. Drop your email and we will send new Northwoods listings the moment they hit the MLS.",
    homes: "See Northwoods homes and cabins",
    land: "See Northwoods land",
  },
  drone: {
    eyebrow: "Sellers and land owners",
    heading: "See your property from above.",
    body: "Selling a home, lake lot, or land? We photograph Northwoods properties from the air so buyers see the shoreline, the acreage, and the setting the way we do.",
    services: ["Residential", "Lakefront", "Land", "Investment", "Commercial"],
    serving: "Serving Marinette County and the surrounding Northwoods lakes, land, and hometowns.",
  },
  towns: ["Pembine", "Wausaukee", "Crivitz", "Amberg", "Marinette", "Peshtigo", "Coleman", "Porterfield"],
  waters: ["High Falls", "Caldron Falls", "Lake Noquebay"],
  land: {
    eyebrow: "Rural land and acreage",
    heading: "No address? Just coordinates? We will get back there.",
    body: [
      "A lot of the best land in Marinette County has no driveway, no mailbox, and no street number. Send us the GPS coordinates or the parcel number and we will find it, walk it, and fly it, so buyers see the real thing instead of a blurry shot from the road.",
      "Had an agent who snapped a few phone pictures from the ditch and called it marketing? We got you.",
    ],
    steps: [
      {
        title: "We find it",
        body: "Coordinates, a parcel number, or a fire lane and a landmark. If you can point to it on a map, we will get back there.",
      },
      {
        title: "We shoot it right",
        body: "We walk the land and fly it. Ground photos and drone aerials that show the timber, the trails, the water, and how the whole parcel lays out.",
      },
      {
        title: "We market it properly",
        body: "A listing that shows buyers what is actually worth the drive, in front of the people looking for exactly this kind of place.",
      },
    ],
    places: "Land, cabins, and lake homes in {towns}, and on the water at {waters}.",
    cta: "Tell us about your land",
  },
  team: {
    eyebrow: "Call or text us",
    heading: "Anthony and Jay.",
  },
  faq: {
    heading: "Questions land owners ask us.",
    items: [
      {
        q: "Can you sell land that has no address, only GPS coordinates?",
        a: "Yes. A lot of rural land in Marinette County has no street address, no driveway, and no mailbox. Send us the coordinates or the parcel number and we will find it, walk it, and photograph it from the ground and the air.",
      },
      {
        q: "Do you take drone photos of land and lake property?",
        a: "Yes. Drone aerials alongside ground photos are how we market land and lake property, so buyers see the acreage, the shoreline, and the setting before they ever make the drive.",
      },
      {
        q: "My land sat on the market with bad photos. Can you relist it?",
        a: "Yes, once that listing has expired or been withdrawn. We will come out, reshoot it properly from the ground and the air, and put it back on the market the right way.",
      },
      {
        q: "What areas of the Northwoods do you cover?",
        a: "Marinette County, Wisconsin, including {towns}, plus lake and river property on {waters}.",
      },
      {
        q: "Can you help us buy a cabin or hunting land up north?",
        a: "Yes. We spend most weekends up here and know the backroads, the lakes, and the parcels that don't come up often. Tell us what you're after and we'll send listings as they hit the MLS.",
      },
    ],
  },
  form: {
    heading: ["Find your place", "up north."],
    intro: "Tell us what you're after: a cabin, a lake lot, acreage, or selling what you have. Jay and Anthony both read every message and reply within the day.",
    placeholder: "Township, lake, acreage, timing, anything on your mind.",
  },
  footer: {
    tagline: "Cousins Jay and Anthony Stolp, REALTORS® · {brokerage}",
  },
  aerialService: {
    name: "Drone aerial photography for land and lake property",
    serviceType: "Real estate aerial photography",
  },
} satisfies NorthwoodsPage;
