import type { Micro } from './nutrients';
import type { Macros } from './plan';
export interface Per100 extends Macros {
  fibre: number;
}
export type Source = 'usda' | 'off' | 'custom' | 'ai' | 'quick';
export interface Portion {
  label: string;
  grams: number;
}
export interface Food {
  id: string;
  name: string;
  brand?: string;
  per100: Per100;
  source: Source;
  portions: Portion[];
  rank: number;
  barcode?: string;
  /** Vitamins, minerals and so on per 100 g. Missing means unknown, not zero. */
  micro?: Micro;
}
