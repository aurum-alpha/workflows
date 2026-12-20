// The marks the site puts on a tier, a kind, a definition state and a design's
// status, as props for the design system's Badge. Pages render
// <Badge {...tierMark(tier)}>; the rules plugin, which writes hast, renders
// the same Badge to static markup. Either way the Badge is rendered at build
// time and ships no script.

// The brand's signal meanings (colors.css): good is current and sound, data
// is information, risk is in flight, problem needs attention. Badge has no
// risk tone, so that one is the neutral Badge given the risk tokens.
const RISK = { background: "var(--signal-risk-tint)", color: "var(--signal-risk)" };

const TIER = {
  gated: { tone: "good" },
  mixed: { tone: "data" },
  "audit only": { tone: "neutral", style: RISK },
  "review only": { tone: "problem" },
};

// listed: a roster row with no document; written: numbered rules;
// contracted: a schema and a corpus.
const DEFINITION = {
  contracted: { tone: "good" },
  written: { tone: "data" },
  listed: { tone: "problem" },
};

const STATUS = {
  built: { tone: "good" },
  building: { tone: "neutral", style: RISK },
  planned: { tone: "neutral" },
};

function known(table, value, what) {
  const props = table[value];
  if (!props) throw new Error(`no mark for ${what} ${JSON.stringify(value)}`);
  return props;
}

export const tierMark = (tier) => known(TIER, tier, "tier");
export const definitionMark = (state) => known(DEFINITION, state, "definition");
export const statusMark = (status) => known(STATUS, status, "status");
// A rule's kind takes the one family the tiers leave free, strategy (plum and
// heather), so a kind's mark never reads as a tier. Its strength follows the
// kind's: a requirement is the solid, a convention the tint, a trade-off the
// lighter hue's tint. A compound kind is marked by the kind it starts with.
const KIND = {
  requirement: { tone: "strategy", style: { background: "var(--signal-strategy)", color: "var(--white)" } },
  convention: { tone: "strategy" },
  "trade-off": { tone: "strategy", style: { background: "var(--heather-10)", color: "var(--signal-strategy-light)" } },
};
export const kindMark = (kind) => known(KIND, kind.split(";")[0], "kind");

// The tier's segment colour in the tier bar: the solid of the same family.
export function tierSegmentClass(tier) {
  known(TIER, tier, "tier");
  return `segment segment-${tier.replace(" ", "-")}`;
}

