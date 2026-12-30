import { parse } from './dates'

/** Ein Gedanke je Tag, selbst geschrieben. */
export const THOUGHTS = [
  'Ein ruhiger Kopf trifft bessere Entscheidungen als ein schneller.',
  'Fang klein an, aber fang heute an.',
  'Du musst nicht alles schaffen. Nur das Richtige.',
  'Dein Plan ist nur so gut wie deine Geduld mit ihm.',
  'Ein Fehler, den du aufschreibst, passiert dir seltener zweimal.',
  'Pausen gehören zur Arbeit, nicht zum Feierabend.',
  'Heute eine Stunde ohne Handy ist eine Stunde für dich.',
  'Fortschritt sieht von Nahem oft wie Stillstand aus.',
  'Was du jeden Tag tust, zählt mehr als das, was du einmal tust.',
  'Erst atmen, dann antworten.',
  'Kein Trade ist auch eine Entscheidung.',
  'Lob dich für das, was du gelassen hast.',
  'Schwierig heißt nur: noch nicht geübt.',
  'Ordnung auf dem Tisch schafft Platz im Kopf.',
  'Du darfst deine Meinung ändern, wenn du Neues weißt.',
  'Mach das Unangenehme zuerst, dann gehört der Tag dir.',
  'Schlaf ist der Anfang von morgen.',
  'Vergleiche dich mit dir von letztem Monat.',
  'Eine gute Frage bringt dich weiter als eine schnelle Antwort.',
  'Was du messen kannst, kannst du auch feiern.',
  'Sag öfter Nein, damit dein Ja etwas wert ist.',
  'Heute reicht ein Schritt in die richtige Richtung.',
  'Regeln schützen dich an den Tagen, an denen dir danach nicht ist.',
  'Ein Spaziergang löst mehr Knoten als der Bildschirm.',
  'Frag nach Hilfe, bevor es brennt.',
  'Nicht jeder Tag muss gut sein, um ein guter Tag zu werden.',
  'Dranbleiben schlägt durchstarten.',
  'Zeit für Menschen ist nie verlorene Zeit.',
  'Mach es einfacher, dann machst du es öfter.',
  'Auch ein kleiner Gewinn ist ein Gewinn.',
  'Schau kurz zurück: So weit warst du noch nie.',
]
export const thoughtOf = (date: string) => THOUGHTS[Math.round(+parse(date) / 864e5) % THOUGHTS.length]

/** Ein Zitat je Monat, alle gemeinfrei. */
const QUOTES: [string, string][] = [
  ['Was mich nicht umbringt, macht mich stärker.', 'Friedrich Nietzsche'],
  ['Es ist nicht genug, zu wissen, man muss auch anwenden; es ist nicht genug, zu wollen, man muss auch tun.', 'Johann Wolfgang von Goethe'],
  ['Wer gar zu viel bedenkt, wird wenig leisten.', 'Friedrich Schiller'],
  ['Habe Mut, dich deines eigenen Verstandes zu bedienen!', 'Immanuel Kant'],
  ['Es irrt der Mensch, solang er strebt.', 'Johann Wolfgang von Goethe'],
  ['Früh übt sich, was ein Meister werden will.', 'Friedrich Schiller'],
  ['Kein Mensch muss müssen.', 'Gotthold Ephraim Lessing'],
  ['Der Worte sind genug gewechselt, lasst mich auch endlich Taten sehn!', 'Johann Wolfgang von Goethe'],
  ['Es ist der Geist, der sich den Körper baut.', 'Friedrich Schiller'],
  ['Nicht weil es schwer ist, wagen wir es nicht, sondern weil wir es nicht wagen, ist es schwer.', 'Seneca'],
  ['Was du ererbt von deinen Vätern hast, erwirb es, um es zu besitzen.', 'Johann Wolfgang von Goethe'],
  ['Wer immer strebend sich bemüht, den können wir erlösen.', 'Johann Wolfgang von Goethe'],
]
export const quoteOf = (month: string) => QUOTES[+month.slice(5) - 1]
