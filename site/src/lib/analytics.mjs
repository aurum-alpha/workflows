// The GA4 measurement ID the site reports to (designs/999-standards-site.md,
// "Analytics"). It is public by design: it ships in every page that loads the
// tag, so it is configuration and never a secret. Empty means no analytics:
// the consent banner does not render and no page loads the tag.
export const measurementId = process.env.SITE_GA_MEASUREMENT_ID ?? "G-LWNQMW4C2Z";
