const I = ({ d, fill, len }: { d: string; fill?: boolean; len?: number }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} pathLength={len} />
  </svg>
)
export const JournalIcon = () => <I d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.500 19V5A1.500 1.500 0 0 1 6 3.500ZM8.500 3.500v17M11.500 8.500h4M11.500 12h4" />
export const GoalIcon = () => <I d="M6 20.5V4M6 4.500h11.500l-2.500 4 2.500 4H6" />
/** Steht ohne Beschriftung in der Leiste und ist deshalb größer als die anderen. */
export const DollarIcon = () => <svg className="dollar" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2.500v19M16.700 7.300C16 5.800 14.300 5 12 5 9.200 5 7.200 6.300 7.200 8.400c0 4.900 9.800 2.300 9.800 7.200 0 2.200-2.100 3.500-5 3.500-2.600 0-4.500-1-5.200-2.800" /></svg>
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

export const ReplyIcon = () => <I d="M20.500 11.500a7.500 7.500 0 0 1-7.500 7.500h-.5v3c-4.500-2-9-5.500-9-10.500A7.500 7.500 0 0 1 11 4h2a7.500 7.500 0 0 1 7.500 7.500Z" />
export const RepostIcon = () => <I d="M3.500 8.500 7 5l3.500 3.500M7 5v11a2.500 2.500 0 0 0 2.500 2.500H13M20.500 15.500 17 19l-3.500-3.500M17 19V8a2.500 2.500 0 0 0-2.500-2.500H11" />
export const Heart = ({ on }: { on?: boolean }) => <I fill={on} d="M12 20.300C7 16.800 3.500 13.300 3.500 9.300A4.800 4.800 0 0 1 8.300 4.500c1.500 0 2.900.8 3.700 2.100.8-1.300 2.200-2.100 3.700-2.100a4.800 4.800 0 0 1 4.800 4.800c0 4-3.500 7.500-8.500 11Z" />
export const ViewsIcon = () => <I d="M5 20v-7M10 20V4M15 20v-10M20 20V7" />
export const Mark = ({ on }: { on?: boolean }) => <I fill={on} d="M6.500 4h11a1 1 0 0 1 1 1v15.500L12 16l-6.500 4.500V5a1 1 0 0 1 1-1Z" />
export const Bell = () => <I d="M6 10a6 6 0 0 1 12 0c0 4.500 1.500 6 2 7H4c.5-1 2-2.500 2-7ZM9.500 20a2.700 2.700 0 0 0 5 0" />
export const Dots = () => <I d="M5.500 12h.01M12 12h.01M18.500 12h.01" />
export const Picture = () => <I d="M5.500 4h13A1.500 1.500 0 0 1 20 5.500v13a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500v-13A1.500 1.500 0 0 1 5.500 4ZM4 16l4.500-4.500 8 8.500M14 15l2-2 4 4M15 8.500h.01" />
export const AddPerson = () => <I d="M10 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM3.500 19.500c.3-3.300 3-5.500 6.500-5.500s6.200 2.200 6.500 5.500M19 8v6M16 11h6" />
export const Pen = () => <I d="m5 19 1-4L16.500 4.500l3 3L9 18l-4 1ZM14.500 6.500l3 3" />
/** Krone für Platz 1 */
export const Crown = () => <svg className="crown" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.500 8.200 8 11.500l4-6.500 4 6.500 4.500-3.300-1.700 9.300H5.200zM5.200 19h13.600v1.500H5.200z" /></svg>
