export const areas = {
  land: ['Land & documents', 'Plot purchase', 'Registration', 'Stamp duty', 'Legal'],
  design: ['Design & approvals', 'Survey', 'Architect', 'Structural engineer', 'Permits'],
  site: ['Site setup', 'Temporary power', 'Temporary water', 'Site clearing'],
  foundation: ['Foundation', 'Excavation', 'Footings', 'Base slab'],
  structure: ['Structure', 'Columns & beams', 'Concrete', 'Steel', 'Masonry'],
  roof: ['Roof & walls', 'Roofing', 'Walls', 'Waterproofing'],
  plumbing: ['Plumbing & drainage', 'Water pipes', 'Bathroom fittings', 'Drainage'],
  water: ['Water supply', 'Borewell', 'Water tank', 'Rainwater harvesting'],
  electrical: ['Electrical', 'Internal wiring', 'Switches & sockets', 'Lighting'],
  utilities: ['Utility connections', 'Electricity meter', 'Water connection', 'Sewer connection'],
  finishes: ['Finishes', 'Flooring', 'Painting', 'Plastering', 'Doors & windows'],
  interiors: ['Interiors', 'Kitchen', 'Wardrobes', 'Furniture'],
  outdoor: ['Outdoor works', 'Gate', 'Boundary wall', 'Garden', 'Driveway'],
};
export const costs = {
  materials: 'Materials',
  labour: 'Labour',
  fees: 'Fees & services',
  equipment: 'Equipment',
  other: 'Other',
};
export const methods = ['Cash', 'UPI', 'Bank', 'Card', 'Other'];
export type Area = keyof typeof areas;
export type Cost = keyof typeof costs;
export const areaKeys = Object.keys(areas) as Area[];
export const costKeys = Object.keys(costs) as Cost[];
export type Category = { area: Area; detail?: string; type: Cost };
export type Allocation = Category & { amountPaise: number };
type Entry = { requestId: string; date: string; reference?: string; receipt?: string };
export type Payment = Entry & { method: string; amountPaise: number };
export type Bill = Entry & {
  _id: string;
  revision?: number;
  description: string;
  totalPaise: number;
  allocations: Allocation[];
  payments: Payment[];
  vendor?: string;
  notes?: string;
  dueDate?: string;
};
export type Project = { budgetPaise?: number; stage?: Area; progress?: Partial<Record<Area, number>> };
export type Overview = { cleanupPending?: boolean; project: Project; bills: Bill[] };

const suggestions: [RegExp, Area, number, Cost?][] = [
  [/bore[\s-]*well|casing pipe|submersible|water pump/i, 'water', 1, 'fees'],
  [/stamp duty/i, 'land', 3, 'fees'],
  [/registr/i, 'land', 2, 'fees'],
  [/legal|lawyer|deed/i, 'land', 4, 'fees'],
  [/\b(land|plot)\b/i, 'land', 1, 'other'],
  [/survey/i, 'design', 1, 'fees'],
  [/architect|drawing|house plan/i, 'design', 2, 'fees'],
  [/engineer/i, 'design', 3, 'fees'],
  [/permit|approval/i, 'design', 4, 'fees'],
  [/temp.*water|site water/i, 'site', 2, 'fees'],
  [/temp.*(electri|power)|site power/i, 'site', 1, 'fees'],
  [/clear(ing)? site|site setup|site clearing/i, 'site', 3, 'labour'],
  [/water connection/i, 'utilities', 2, 'fees'],
  [/meter|electric.*connection|power connection/i, 'utilities', 1, 'fees'],
  [/excavat|digging/i, 'foundation', 1, 'labour'],
  [/foundation|footing/i, 'foundation', 2],
  [/compound|boundary wall/i, 'outdoor', 2],
  [/garden|landscap/i, 'outdoor', 3],
  [/\bgate\b/i, 'outdoor', 1],
  [/driveway/i, 'outdoor', 4],
  [/waterproof/i, 'roof', 3],
  [/roof/i, 'roof', 1],
  [/marble|floor|tile|granite/i, 'finishes', 1],
  [/paint/i, 'finishes', 2],
  [/plaster/i, 'finishes', 3],
  [/door|window/i, 'finishes', 4],
  [/brick|wall/i, 'roof', 2],
  [/water tank|sump/i, 'water', 2],
  [/drain|septic|sewage/i, 'plumbing', 3],
  [/bath|tap|sink|toilet/i, 'plumbing', 2],
  [/plumb|pipes?|pvc/i, 'plumbing', 1],
  [/socket|switch/i, 'electrical', 2],
  [/lights?|lamps?/i, 'electrical', 3],
  [/electric|wiring|wire|power/i, 'electrical', 1],
  [/kitchen/i, 'interiors', 1],
  [/wardrobe/i, 'interiors', 2],
  [/furniture|sofa|interior/i, 'interiors', 3],
  [/steel|rebar|tmt/i, 'structure', 3],
  [/cement|concrete|sand/i, 'structure', 2],
  [/mason/i, 'structure', 4, 'labour'],
  [/beam|column|pillar/i, 'structure', 1],
];

export function suggest(text: string, current?: Area): Category {
  const rule = suggestions.find(([test]) => test.test(text));
  const area = rule?.[1] ?? current ?? 'structure';
  let type: Cost = rule?.[3] ?? 'materials';
  if (/labou?r|wages?|plumber|electrician|painter|carpenter/i.test(text)) type = 'labour';
  else if (/hire|rental|equipment|crane/i.test(text)) type = 'equipment';
  else if (/casing|pump|pipe|material/i.test(text)) type = 'materials';
  else if (/fees?|contractor|drilling|service/i.test(text)) type = 'fees';
  return { area, detail: rule ? areas[area][rule[2]] : undefined, type };
}

export function label(c: Category) {
  return [areas[c.area][0], c.detail].filter(Boolean).join(' › ');
}

export function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export const shortDate = (day: string) =>
  new Date(day + 'T12:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: day.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric',
  });
export const money = (paise: number) =>
  '₹' +
  (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
export function parseAmount(input: string) {
  const value = input.trim().replace(/^₹\s*/, '');
  if (value.includes(',') && !/^(?:\d{1,2}(,\d{2})*,\d{3}|\d{1,3}(,\d{3})+)(\.\d{0,2})?$/.test(value))
    return 0;
  const raw = value.replaceAll(',', '');
  if (!/^\d{1,11}(\.\d{0,2})?$/.test(raw)) return 0;
  const amount = Math.round(Number(raw) * 100);
  return amount <= 1e12 ? amount : 0;
}

export const paid = (bill: Bill) => bill.payments.reduce((s, p) => s + p.amountPaise, 0);
export const due = (bill: Bill) => bill.totalPaise - paid(bill);
export const status = (bill: Bill) => (due(bill) === 0 ? 'Paid' : paid(bill) ? 'Part paid' : 'Unpaid');
export function totals(bills: Bill[]) {
  const byArea = Object.fromEntries(areaKeys.map((k) => [k, 0])) as Record<Area, number>;
  const byType = Object.fromEntries(costKeys.map((k) => [k, 0])) as Record<Cost, number>;
  let total = 0,
    payments = 0;
  for (const bill of bills) {
    total += bill.totalPaise;
    payments += paid(bill);
    for (const line of bill.allocations) {
      byArea[line.area] += line.amountPaise;
      byType[line.type] += line.amountPaise;
    }
  }
  return {
    total,
    paid: payments,
    due: total - payments,
    construction: total - byArea.land,
    byArea,
    byType,
  };
}
