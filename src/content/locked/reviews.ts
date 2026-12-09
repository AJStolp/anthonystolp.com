import type { LockedReviews } from "@/content/schema/locked-reviews";

// Real client reviews only, word for word. Never write, paraphrase, combine or polish one. A review
// sent to Anthony privately is used with the client's permission under their first name and last
// initial. A review published on a verified review site keeps the name, date and property that site
// shows, and links back to it. The excerpt is the part other pages show, and must be a run of the
// review's own words: the schema refuses it otherwise.
export default {
  updated: "2026-12-01",
  reviews: [
    {
      id: "521-alta-loma",
      // Copied from the RealSatisfied profile on 2026-12-01, both paragraphs.
      paragraphs: [
        "Tony was professional, courteous, and extremely knowledgeable throughout the entire process. He was always responsive, returned phone calls in a timely manner, and kept me well informed every step of the way. His communication was excellent, and I always felt that I was in good hands.",
        "I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.",
      ],
      excerpt:
        "I would highly recommend Anthony to anyone looking for a professional, knowledgeable, and reliable real estate agent. He made the entire experience smooth and stress-free.",
      name: "Mark Mrozinski",
      role: "Seller",
      property: "521 Alta Loma Dr, Thiensville, WI 53092",
      propertySlug: "521-alta-loma",
      date: "2026-09-29",
      source: { name: "RealSatisfied", url: "https://www.realsatisfied.com/real-estate-agent/anthony-stolp" },
    },
  ],
} satisfies LockedReviews;
