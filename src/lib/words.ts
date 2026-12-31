import { parse } from './dates'
import { tr } from './lang'

/** Ein Gedanke je Tag, selbst geschrieben. */
export const THOUGHTS = [
  tr('Ein ruhiger Kopf trifft bessere Entscheidungen als ein schneller.'),
  tr('Fang klein an, aber fang heute an.'),
  tr('Du musst nicht alles schaffen. Nur das Richtige.'),
  tr('Dein Plan ist nur so gut wie deine Geduld mit ihm.'),
  tr('Ein Fehler, den du aufschreibst, passiert dir seltener zweimal.'),
  tr('Pausen gehören zur Arbeit, nicht zum Feierabend.'),
  tr('Heute eine Stunde ohne Handy ist eine Stunde für dich.'),
  tr('Fortschritt sieht von Nahem oft wie Stillstand aus.'),
  tr('Was du jeden Tag tust, zählt mehr als das, was du einmal tust.'),
  tr('Erst atmen, dann antworten.'),
  tr('Kein Trade ist auch eine Entscheidung.'),
  tr('Lob dich für das, was du gelassen hast.'),
  tr('Schwierig heißt nur: noch nicht geübt.'),
  tr('Ordnung auf dem Tisch schafft Platz im Kopf.'),
  tr('Du darfst deine Meinung ändern, wenn du Neues weißt.'),
  tr('Mach das Unangenehme zuerst, dann gehört der Tag dir.'),
  tr('Schlaf ist der Anfang von morgen.'),
  tr('Vergleiche dich mit dir von letztem Monat.'),
  tr('Eine gute Frage bringt dich weiter als eine schnelle Antwort.'),
  tr('Was du messen kannst, kannst du auch feiern.'),
  tr('Sag öfter Nein, damit dein Ja etwas wert ist.'),
  tr('Heute reicht ein Schritt in die richtige Richtung.'),
  tr('Regeln schützen dich an den Tagen, an denen dir danach nicht ist.'),
  tr('Ein Spaziergang löst mehr Knoten als der Bildschirm.'),
  tr('Frag nach Hilfe, bevor es brennt.'),
  tr('Nicht jeder Tag muss gut sein, um ein guter Tag zu werden.'),
  tr('Dranbleiben schlägt durchstarten.'),
  tr('Zeit für Menschen ist nie verlorene Zeit.'),
  tr('Mach es einfacher, dann machst du es öfter.'),
  tr('Auch ein kleiner Gewinn ist ein Gewinn.'),
  tr('Schau kurz zurück: So weit warst du noch nie.'),
]
export const thoughtOf = (date: string) => THOUGHTS[Math.round(+parse(date) / 864e5) % THOUGHTS.length]

/** Ein Zitat je Monat, alle gemeinfrei. */
const QUOTES: [string, string][] = [
  [tr('Was mich nicht umbringt, macht mich stärker.'), 'Friedrich Nietzsche'],
  [tr('Es ist nicht genug, zu wissen, man muss auch anwenden; es ist nicht genug, zu wollen, man muss auch tun.'), 'Johann Wolfgang von Goethe'],
  [tr('Wer gar zu viel bedenkt, wird wenig leisten.'), 'Friedrich Schiller'],
  [tr('Habe Mut, dich deines eigenen Verstandes zu bedienen!'), 'Immanuel Kant'],
  [tr('Es irrt der Mensch, solang er strebt.'), 'Johann Wolfgang von Goethe'],
  [tr('Früh übt sich, was ein Meister werden will.'), 'Friedrich Schiller'],
  [tr('Kein Mensch muss müssen.'), 'Gotthold Ephraim Lessing'],
  [tr('Der Worte sind genug gewechselt, lasst mich auch endlich Taten sehn!'), 'Johann Wolfgang von Goethe'],
  [tr('Es ist der Geist, der sich den Körper baut.'), 'Friedrich Schiller'],
  [tr('Nicht weil es schwer ist, wagen wir es nicht, sondern weil wir es nicht wagen, ist es schwer.'), 'Seneca'],
  [tr('Was du ererbt von deinen Vätern hast, erwirb es, um es zu besitzen.'), 'Johann Wolfgang von Goethe'],
  [tr('Wer immer strebend sich bemüht, den können wir erlösen.'), 'Johann Wolfgang von Goethe'],
]
export const quoteOf = (month: string) => QUOTES[+month.slice(5) - 1]
