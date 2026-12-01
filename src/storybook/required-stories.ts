// The stories T-154 asked for, by Storybook title and export name. A
// component may have more; it may not have fewer. Read by the story test and
// by the check that runs after `build-storybook`.
export const REQUIRED_STORIES: Record<string, readonly string[]> = {
  "Public/Nav": ["Default", "Scrolled", "MobileClosed", "MobileOpen"],
  "Public/LeadForm": [
    "Default",
    "ValidationErrors",
    "Submitting",
    "Success",
    "IntentPrefill",
    "AddressPrefill",
  ],
  "Public/NewsletterSignup": ["Card", "Compact", "CardSuccess", "CompactSuccess"],
  "Public/Hero": ["WithFeaturedListing", "Fallback"],
  "Public/ListingAlertCard": ["Default"],
  "Public/PropertySignInForm": ["Default"],
  "Public/SaveHomeForm": ["Default"],
  "Public/HomeValueFunnel": ["Default"],
  "Public/MobileContactBar": ["Default"],
  "Public/Footer": ["Default"],
  "Public/PublicShell": ["Default"],
};
