/** What the arrows look like. The journey changes them as it goes: arrows, then snakes, and so on. */
export type FormId = 'arrow' | 'snake' | 'train' | 'caterpillar' | 'shark' | 'dragon' | 'rocket';
/** What a wrong tap does, beyond the crash itself. */
export type Hit = 'bump' | 'bite' | 'crash' | 'nibble' | 'chomp' | 'fire' | 'blast';

export interface Form {
  id: FormId;
  /** Journey level where it first appears, and from where it can be bought for every level. */
  from: number;
  price: number;
  hit: Hit;
}

export const FORMS: Form[] = [
  { id: 'arrow', from: 1, price: 0, hit: 'bump' },
  { id: 'snake', from: 21, price: 300, hit: 'bite' },
  { id: 'train', from: 61, price: 500, hit: 'crash' },
  { id: 'caterpillar', from: 101, price: 700, hit: 'nibble' },
  { id: 'shark', from: 141, price: 900, hit: 'chomp' },
  { id: 'dragon', from: 161, price: 1200, hit: 'fire' },
  { id: 'rocket', from: 201, price: 1600, hit: 'blast' },
];

export const formById = (id: string): Form => FORMS.find((f) => f.id === id) ?? FORMS[0];
