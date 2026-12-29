import {
  BookOpen,
  Coffee,
  Gift,
  House,
  Landmark,
  ChartNoAxesCombined,
  ShoppingBasket,
  ReceiptText,
  Plane,
  Utensils,
  Fuel,
  Car,
  Headphones,
  Heart,
  TrainFront,
  TreePalm,
  Mountain,
  Laptop,
  Tag,
  BriefcaseBusiness,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export function Brand() {
  return (
    <Link className="brand" to="/home">
      <svg aria-hidden="true" viewBox="0 0 40 28" fill="currentColor">
        <path d="M0 25 5 3Q6 0 9 2L35 23 29 27Q28 28 26 27L8 13 4 26Q0 29 0 25Z" />
        <path
          d="M40 25 35 3Q34 0 31 2L5 23 11 27Q12 28 14 27L32 13 36 26Q40 29 40 25Z"
          opacity=".87"
        />
      </svg>
      M-Track
    </Link>
  );
}

const symbols: Record<string, LucideIcon> = {
  needs: ShoppingBasket,
  wants: Coffee,
  rent: House,
  emis: Landmark,
  extra: Gift,
  invest: ChartNoAxesCombined,
  journals: BookOpen,
  tags: Tag,
};
const hints: [RegExp, LucideIcon, string][] = [
  [/coffee|café|cafe|tea\b/i, Coffee, 'wants'],
  [/dinner|food|dining|lunch|restaurant/i, Utensils, 'wants'],
  [/fuel|petrol|diesel/i, Fuel, 'needs'],
  [/metro|train|commute/i, TrainFront, 'needs'],
  [/grocer|market/i, ShoppingBasket, 'needs'],
  [/gift|birthday/i, Gift, 'extra'],
  [/car\b/i, Car, 'emis'],
  [/laptop/i, Laptop, 'emis'],
  [/headphone/i, Headphones, 'wants'],
  [/health|pharmacy/i, Heart, 'extra'],
  [/goa|beach/i, TreePalm, 'needs'],
  [/travel|flight|trip/i, Plane, 'reports'],
  [/ooty|weekend|hill/i, Mountain, 'emis'],
  [/work\b/i, BriefcaseBusiness, 'invest'],
];

export function SymbolIcon({ kind, text = '' }: { kind?: string; text?: string }) {
  const hint = hints.find(([pattern]) => pattern.test(text));
  const Icon = hint?.[1] ?? symbols[kind ?? ''] ?? ReceiptText;
  return (
    <span
      className="symbol"
      data-tone={kind === 'tags' || kind === 'journals' ? (hint?.[2] ?? kind) : kind}
    >
      <Icon />
    </span>
  );
}

export function Art({ type }: { type: 'house' | 'book' | 'wallet' | 'receipt' }) {
  return <span aria-hidden="true" className={'art art-' + type} />;
}
