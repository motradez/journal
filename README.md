# ASCEND

Private Web-App für Tagesplanung, Ziele, Trading, Finanzen und Ernährung. Synchron auf Handy und Computer.

**Wichtig:** In dieses Repository gehört nur der Code. Deine Einträge liegen in deiner Supabase-Datenbank, geschützt durch deinen Login.

## Einrichten

### 1. Supabase
1. Auf [supabase.com](https://supabase.com) ein Konto und ein neues Projekt anlegen, Region in der EU (z. B. Frankfurt).
2. Im **SQL Editor** den Inhalt von `supabase/schema.sql` einfügen und ausführen.
3. In den Projekteinstellungen unter den API-Angaben **Project URL** und **Publishable Key** kopieren. Beide dürfen öffentlich sein. Den **Secret Key** (`service_role`) niemals eintragen oder weitergeben.

### 2. Lokal starten
`.env.example` nach `.env` kopieren, beide Werte eintragen, dann:

```bash
npm install
```

```bash
npm run dev
```

Ohne `.env` läuft die App auch, speichert aber nur in diesem Browser.

### 3. GitHub Pages
1. Repository anlegen und den Code auf `main` hochladen. Im kostenlosen GitHub-Tarif braucht Pages ein öffentliches Repository.
2. **Settings → Pages → Source:** „GitHub Actions“.
3. **Settings → Secrets and variables → Actions → Variables:** `VITE_SUPABASE_URL` und `VITE_SUPABASE_KEY` anlegen.
4. Unter **Actions** den Ablauf „Veröffentlichen“ starten.
5. In Supabase unter **Authentication → URL Configuration** die Pages-Adresse als Site URL und Redirect URL eintragen, damit die Links in den E-Mails stimmen.

### 4. Konto anlegen und Tür schließen
In der App ein Konto anlegen und die E-Mail bestätigen. Danach in Supabase unter **Authentication** neue Registrierungen abschalten, damit nur du die App nutzen kannst.

Auf dem iPhone: Seite in Safari öffnen, **Teilen → Zum Home-Bildschirm**.

### 5. KI-Spartipps (optional)
1. Auf [platform.claude.com](https://platform.claude.com) einen API-Schlüssel anlegen. Die Nutzung kostet pro Anfrage.
2. In Supabase unter **Edge Functions** eine Funktion `finance-tips` anlegen, den Inhalt von `supabase/functions/finance-tips/index.ts` einfügen und veröffentlichen. Die JWT-Prüfung der Funktion darf aus sein, sie prüft den Login selbst.
3. Den Schlüssel dort als Secret `ANTHROPIC_API_KEY` speichern. Nie in `.env` oder GitHub.

Gesendet werden nur Monatssummen je Kategorie und Budgets.

### 6. Community (optional)
Reihenfolge einhalten, sonst kann sich kurz jeder ein Konto anlegen:
1. Im **SQL Editor** den Inhalt von `supabase/community.sql` ausführen. Ab dann entsteht ein Konto nur noch mit einer E-Mail, die du freigegeben hast. Freigeben darf das älteste Konto, die Abfrage am Ende zeigt dessen E-Mail.
2. Unter **Authentication** neue Registrierungen erlauben und die E-Mail-Bestätigung abschalten.
3. In der App unter **Community** einen Namen eintragen, dann in den **Einstellungen** die E-Mail des Freundes freigeben und ihm die Adresse der App schicken. Danach findet ihr euch über die Suche, oder du schickst einen Einladungslink, der euch gleich verbindet.

Freunde sehen nur Summen je Woche und Monat und das Foto mit Text, das du als Erinnerung der Woche teilst, und deine Beiträge im Feed, nie Einträge oder Finanzen. Freunde mit Konto findest du über E-Mail oder Kontoname, sie müssen die Anfrage annehmen. Neue Beiträge gibt es sonntags von 15 Uhr bis Mitternacht, Berliner Zeit. Gab es die Community schon in einer älteren Fassung, führe `supabase/community.sql` einfach noch einmal aus. Wer die Datenbank betreibt, kann technisch alles lesen. Ohne eigenen E-Mail-Dienst können Freunde ein vergessenes Passwort nicht selbst zurücksetzen.

## Gut zu wissen
- Einträge landen zuerst auf dem Gerät und werden dann abgeglichen, auch nach Offline-Zeiten. Ändern zwei Geräte dasselbe Feld, gewinnt die zuletzt übertragene Fassung.
- **Einstellungen → Daten als Datei sichern** legt ein Backup an.
- Alle Beträge sind in Euro.
- Beim Scannen eines Strichcodes bleibt das Kamerabild auf dem Gerät. Nur die Nummer geht an Open Food Facts.

## Technik
Vite, React, TypeScript, Supabase. Prüfen mit `npm test` und `npm run build`.
