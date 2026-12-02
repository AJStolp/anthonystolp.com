// What a target zip is called in The River Report: the market report cron
// drafts each section under this name, and the email's "Your zip" heading
// prints it.
const ZIP_LABELS: Record<string, string> = {
  "53012": "Cedarburg (53012)",
  "53092": "Mequon / Thiensville (53092)",
  "53097": "Mequon (53097)",
  "53024": "Grafton (53024)",
  "53074": "Port Washington (53074)",
  "53080": "Saukville (53080)",
  "53090": "West Bend (53090)",
  "53095": "West Bend (53095)",
  "53027": "Hartford (53027)",
  "53022": "Germantown (53022)",
  "53037": "Jackson (53037)",
  "53086": "Slinger (53086)",
};

export const zipLabel = (zip: string) => ZIP_LABELS[zip] ?? zip;
