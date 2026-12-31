const I = ({ d, fill, len }: { d: string; fill?: boolean; len?: number }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} pathLength={len} />
  </svg>
)
export const JournalIcon = () => <I d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.500 19V5A1.500 1.500 0 0 1 6 3.500ZM8.500 3.500v17M11.500 8.500h4M11.500 12h4" />
export const GoalIcon = () => <I d="M6 20.5V4M6 4.500h11.500l-2.500 4 2.500 4H6" />
export const TradeIcon = () => <I d="M7 4v3M7 15v4M5 7h4v8H5zM16.500 3.500V8M16.500 16v4.500M14.500 8h4v8h-4z" />
export const FinanceIcon = () => <I d="M4 7.500A2 2 0 0 1 6 5.500h11.500v3M4 7.500v9.500a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9.500a1 1 0 0 0-1-1H5a1 1 0 0 1-1-1ZM16 13.700h.01" />
export const FoodIcon = () => <I d="M12 8.200c-1.300-1.200-3-1.600-4.600-.9C5 8.300 4.300 11.300 5.200 14.300c.8 2.800 2.600 5.700 4.500 5.700.9 0 1.400-.5 2.300-.5s1.400.5 2.300.5c1.900 0 3.700-2.900 4.500-5.700.9-3 .2-6-2.200-7-1.600-.7-3.300-.3-4.600.9ZM12 8.200c0-2 .9-3.700 3-4.700" />
export const PeopleIcon = () => <I d="M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 19.500c.3-3.300 3-5.500 6.500-5.500s6.200 2.200 6.500 5.500M15.500 4.800a3.500 3.500 0 0 1 0 6.400M17.800 14.500c2.100.8 3.500 2.600 3.700 5" />
export const ScanIcon = () => <I d="M4 8.500V6a2 2 0 0 1 2-2h2.500M15.500 4H18a2 2 0 0 1 2 2v2.500M20 15.500V18a2 2 0 0 1-2 2h-2.500M8.500 20H6a2 2 0 0 1-2-2v-2.500M8.500 8.500v7M12 8.500v7M15.500 8.500v7" />
export const Left = () => <I d="m14.500 5.500-6.500 6.500 6.500 6.500" />
export const Right = () => <I d="m9.500 5.500 6.500 6.500-6.500 6.500" />
export const Plus = () => <I d="M12 5v14M5 12h14" />
export const Minus = () => <I d="M5 12h14" />
export const Check = () => <I len={1} d="m6 12.500 4 4 8-9" />
export const Close = () => <I d="m7 7 10 10M17 7 7 17" />
export const Chevron = () => <I d="m7 10 5 5 5-5" />
export const Grip = () => <I d="M8 9.5h8M8 14.5h8" />
export const UndoIcon = () => <I d="M9 5 4.500 9.500 9 14M5 9.500h8.500a5 5 0 0 1 0 10H9" />
export const Gear = () => <I d="M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
export const Star = ({ on }: { on: boolean }) => <I fill={on} d="m12 4 2.400 5 5.500.700-4 3.800 1 5.400L12 16.300l-4.900 2.600 1-5.400-4-3.800 5.500-.700z" />
export const Up = () => <I d="M12 19V5M6 11l6-6 6 6" />
export const Down = () => <I d="M12 5v14M6 13l6 6 6-6" />

const mouths = ['M8.300 16.600c1.900-2.300 5.500-2.300 7.400 0', 'M8.700 15.900c1.700-1.200 4.900-1.200 6.600 0', 'M8.800 15.200h6.400', 'M8.500 14.500c1.800 1.700 5.200 1.700 7 0', 'M7.800 13.700h8.400c-.300 5-8.100 5-8.400 0Z']
export const Face = ({ level }: { level: number }) => (
  <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9.500" />
    <path d="M9 9v1.200M15 9v1.200" strokeWidth="2" />
    <path d={mouths[level - 1]} />
  </svg>
)
