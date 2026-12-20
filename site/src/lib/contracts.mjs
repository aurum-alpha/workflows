// What the contract, RFC and catalog pages share: the standard a contract
// serves, and the parts of an RFC label.
import { pageFor } from "./model.mjs";

export function standardOf(model, contract) {
  return contract.standard ? model.standards.find((s) => s.number === contract.standard) : undefined;
}

export function standardLink(model, contract, base) {
  const standard = standardOf(model, contract);
  return standard ? { href: pageFor(model, standard.document, base), text: `${standard.number} ${standard.title}` } : undefined;
}

// "RFC 9457 §3.1.2" -> { rfc: "RFC 9457", number: "9457", section: "3.1.2" }.
// A label with no section names the whole RFC.
export function parseRfc(label) {
  const match = /^RFC (\d+)(?: §(\S+))?$/.exec(label);
  return match ? { rfc: `RFC ${match[1]}`, number: match[1], section: match[2] ?? "" } : { rfc: label, number: "", section: "" };
}

export function rfcUrl({ number, section }) {
  if (!number) return undefined;
  const page = `https://www.rfc-editor.org/rfc/rfc${number}`;
  return section ? `${page}#section-${section}` : page;
}

// Section numbers in reading order: 3, 3.1, 3.1.1, 3.2, 4, 4.2.1, 10.2.3.
export function bySection(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

export function rfcAnchor(label) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function verdict(valid) {
  return valid === true ? "valid" : valid === false ? "invalid" : "—";
}
