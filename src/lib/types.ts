export type DayGoal = { text: string; done: boolean }
export type Todo = { id: string; text: string; done: boolean }
/** start und len zählen 30-Minuten-Schritte ab 0:00 */
export type Block = { id: string; start: number; len: number; title: string; done?: boolean }

export type GoalLevel = 'year' | 'month' | 'week'
/** model: 3D-Modell auf dem Vision Board; fehlt es, entscheidet der Titel, '' heißt keins */
export type Goal = { level: GoalLevel; period: string; title: string; done: boolean; parent: string | null; at: number; area?: string; model?: string }

/** days: Montag = 0; from: erster Tag, der zählt */
export type Habit = { title: string; days: number[]; from: string; at: number }

export type Trade = { date: string; pnl: number; rr: number | null; side: 'long' | 'short'; at: number }
export type Payout = { date: string; amount: number; at: number }

export type Tx = {
  type: 'income' | 'expense'
  date: string
  category: string
  amount: number
  note: string
  monthly: boolean
  /** letzter Monat einer monatlichen Buchung */
  until: string | null
  at: number
}

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'
/** Nährwerte je 100 g */
export type Food = { name: string; brand?: string; kcal: number; protein: number; carbs: number; portion?: number; /** Strichcode */ code?: string }
export type FoodEntry = Food & { grams: number; meal: Meal; at: number }
export type Nutrition = { kcal: number | null; protein: number | null; carbs: number | null; water: number; fruit: number }

export type Item<T> = { id: string; data: T }
