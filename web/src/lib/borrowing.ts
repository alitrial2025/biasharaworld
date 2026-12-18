export type Terms = { monthly: string; months: string; fees: string };

// Work in cents and reject partial parses, including exponent notation.
function cents(raw: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, part = ""] = raw.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

export function compareTerms(cash: string, terms: Terms) {
  const received = cents(cash);
  const monthly = cents(terms.monthly);
  const fees = cents(terms.fees || "0");
  const count = Number(terms.months);
  if (
    !received ||
    !monthly ||
    fees === null ||
    !/^\d{1,3}$/.test(terms.months) ||
    count < 1 ||
    count > 360
  )
    return null;
  const total = monthly * count + fees;
  if (total < received) return null;
  return { total, cost: total - received };
}
