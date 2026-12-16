# tasca

## 🇬🇧 | English

### 🛠️ Introduction

**tasca** is a tool for creating and completing templates. Users can create custom templates with defined steps that must be completed one by one.  
This is perfect for:

- setting up PCs
- performing maintenance processes
- managing recurring tasks (e.g. check the backup on the 1st of every month: add a schedule to a template and tasca starts the process automatically)

---

### ⚙️ Installation

#### 📥 Clone the project

```bash
git clone https://github.com/jqnn/tasca
cd tasca
```

#### 📦 Install dependencies

Requires [Bun](https://bun.sh) (package manager) and Node.js 22 or later (runtime).

```bash
bun install
```

#### 🧾 Configure environment variables

Create a `.env` file in the project root and add the following variables:

| **Variable**       | **Required** | Description                                                                                                  | Example                                    |
|--------------------|:------------:|--------------------------------------------------------------------------------------------------------------|--------------------------------------------|
| `AUTH_SECRET`      |      ✅      | Key for signing session cookies. Generate with `openssl rand -base64 32`.                                     | `kq7…` (random, 32+ bytes)                 |
| `DATABASE_URL`     |      ✅      | URL to connect to the database (URL-encode special characters in the password).                              | `mysql://user:password@host:port/database` |
| `AUTH_URL`         |      ❌      | Public base URL of tasca. Recommended in production. `NEXTAUTH_URL` is accepted as a legacy alias.            | `https://tasca.example.com`                |
| `AUTH_TRUST_HOST`  |      ❌      | Trust `X-Forwarded-*` headers of a reverse proxy.                                                             | `true`                                     |
| `ADMIN_PASSWORD`   |      ❌      | Password of the `admin` account in demo mode (only with `DEMO=true`). Regular instances create their first administrator on the setup page. | `admin1234`                                |
| `DEMO`             |      ❌      | Demo mode. ⚠️ `true` **replaces all data with sample data on every start and every reset** – public demo only! See "Demo mode" below. | `false` |
| `DEMO_PASSWORD`    |      ❌      | Password of the `demo` account (only with `DEMO=true`).                                                       | `demo1234`                                 |
| `DEMO_RESET_INTERVAL` |   ❌      | Minutes between automatic resets of the demo data (only with `DEMO=true`, `0` = only on start).               | `60`                                       |
| `DEMO_LOCALE`      |      ❌      | Language of the sample data: `en-US` or `de-DE` (only with `DEMO=true`).                                      | `en-US`                                    |
| `SKIP_MIGRATIONS`  |      ❌      | `true` skips applying pending migrations on start (e.g. when migrating out of band).                          | `false`                                    |
| `DB_WAIT_RETRIES`  |      ❌      | How often to try to reach the database on start, 2 seconds apart.                                             | `30`                                       |
| `TZ`               |      ❌      | Time zone of the server. Recurring processes start shortly after midnight in this time zone (default: UTC).   | `Europe/Berlin`                            |
| `SMTP_HOST`        |      ❌      | SMTP server for e-mail notifications. E-mails are only sent when `SMTP_HOST` and `SMTP_FROM` are set.          | `smtp.example.com`                         |
| `SMTP_PORT`        |      ❌      | Port of the SMTP server (default: 465 with `SMTP_SECURE=true`, else 587).                                      | `587`                                      |
| `SMTP_SECURE`      |      ❌      | `true` for implicit TLS (usually port 465); otherwise STARTTLS is used when offered.                          | `false`                                    |
| `SMTP_USER` / `SMTP_PASSWORD` | ❌ | Login at the SMTP server, if it needs one.                                                                    | `tasca`                                    |
| `SMTP_FROM`        |      ❌      | Sender of the e-mails.                                                                                        | `tasca <tasca@example.com>`                |
| `MARIADB_PASSWORD` |  ✅ (Compose) | Only for `docker-compose.yml`: password of the MariaDB user; `DATABASE_URL` is built from it.               | output of `openssl rand -hex 24`           |

#### 🗄️ Database schema & migrations

The schema is managed with **Prisma Migrate** (`prisma/migrations`). The server applies pending migrations itself on every start (also with `bun run dev`), so the Prisma CLI is only needed to create new migrations.

| Command              | Purpose                                                                                       |
|----------------------|-----------------------------------------------------------------------------------------------|
| `bun run db:migrate` | Apply pending migrations manually (`prisma migrate deploy`), e.g. together with `SKIP_MIGRATIONS=true`. |
| `bun run db:generate`| Create a new migration after changing `prisma/schema.prisma` (`prisma migrate dev`). Dev only. |
| `bun run db:push`    | Sync the schema without a migration (`prisma db push`). **Development only** – never use it on a production database; start the dev server with `SKIP_MIGRATIONS=true` afterwards. |

#### 🐳 Docker

```bash
cp .env.example .env   # set AUTH_SECRET, MARIADB_PASSWORD (and AUTH_URL)
docker compose up -d
```

On every start the server waits for the database (`DB_WAIT_RETRIES`) and applies pending migrations before it serves requests (like `prisma migrate deploy`, never drops data; the image contains no Prisma CLI). It only sets up an empty database or one tasca already manages (or created with `db push` by an older image). If that does not work – database not reachable, other tables, a failed migration – the server still starts, logs the reason and shows it on the setup page. Set `SKIP_MIGRATIONS=true` to skip this step.

**First start:** open tasca in the browser. As long as no user exists, it redirects to the setup page (`/setup`), where you create the first administrator (user name, display name, email and password); you are signed in right after. If the database was not ready at start, the page explains why and offers **Try again**, which reruns the migrations (and on demo instances loads the demo data). Afterwards the setup page is no longer reachable. Until then, anyone who can reach tasca can complete the setup, so do it right after the first start. In demo mode there is no setup page: the `admin` and `demo` accounts are created on start.

> **Reverse proxy:** tasca limits failed logins per user name and client IP, and requests per minute to the website and the REST API (adjustable under *Settings → Rate limits*; per user, per API key or, for sign-ins and visitors who are not signed in, per client IP). The client IP is read from `X-Forwarded-For` / `X-Real-IP`, so run tasca behind a reverse proxy that overwrites these headers; otherwise clients can spoof them and bypass the limits. The limits are kept in memory per instance.

#### ⬆️ Upgrading an existing installation

Older tasca images created the schema with `prisma db push --accept-data-loss` on every start. The current image uses migrations instead:

1. **Back up the database** (e.g. `docker exec mariadb mariadb-dump -u tasca -p tasca > tasca.sql`).
2. Update `.env`/`docker-compose.yml`: the compose file no longer contains default secrets, so `AUTH_SECRET` and `MARIADB_PASSWORD` must be set in `.env`. Keep `MARIADB_PASSWORD` equal to the password your existing database volume was initialised with (the old default was `passwort` – change it afterwards with `ALTER USER`).
3. Check for duplicate rows, which would block the new unique constraints:

   ```sql
   SELECT instanceId, fieldId, COUNT(*) AS n FROM InstanceField GROUP BY instanceId, fieldId HAVING n > 1;
   SELECT instanceId, taskId,  COUNT(*) AS n FROM InstanceTask  GROUP BY instanceId, taskId  HAVING n > 1;
   ```

   If rows are returned, review them and keep one row per pair, e.g. the newest one:

   ```sql
   DELETE a FROM InstanceField a JOIN InstanceField b ON a.instanceId = b.instanceId AND a.fieldId = b.fieldId AND a.id < b.id;
   DELETE a FROM InstanceTask  a JOIN InstanceTask  b ON a.instanceId = b.instanceId AND a.taskId  = b.taskId  AND a.id < b.id;
   ```

4. Pull and start the new image. On the first start tasca detects a database without migration history, marks the baseline migration `0_init` as applied once and then applies the pending migrations. Existing users are kept, so no setup page is shown. `ADMIN_PASSWORD` is only used in demo mode now and no longer resets the `admin` password on start.

Troubleshooting:

- **Migration `…_updated_at_and_constraints` failed with "Subquery returns more than 1 row"** – duplicates exist (step 3). Nothing was changed. Remove the duplicates, mark the migration as rolled back and start the container again:

  ```sql
  UPDATE _prisma_migrations SET rolled_back_at = CURRENT_TIMESTAMP(3)
  WHERE migration_name = '20261211000000_updated_at_and_constraints' AND finished_at IS NULL;
  ```

  The same applies to any other failed migration (the log names it); first revert changes it already made, if any. From a source checkout, `bunx prisma migrate resolve --rolled-back <name>` does the same.
- **"The database has no migration history and does not match the baseline schema"** – the database was created by a very old tasca version. Start the last image without migrations once so it syncs the schema, then upgrade again.
- Outside Docker, `bun run start` (or `bun run dev`) applies the migrations the same way.

---

### 🔌 REST API

Users can create personal **API keys** (user menu → *API keys*) and use them to work with tasca from scripts and other tools, e.g. to create tasks in a project:

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Order moving boxes", "dueDate": "2027-02-15"}'
```

A key acts as the user who created it, with that user's current permissions. The full reference is in [docs/API.md](docs/API.md) (German: [docs/API.de.md](docs/API.de.md)), in tasca under *API keys → API documentation*, and as an OpenAPI 3.1 document at `/api/v1/openapi.json` (German descriptions with `?lang=de`).

---

### 🌐 Online Demo

Try out **tasca** in your browser:

🔗 **[Open tasca demo](https://tasca.alytic.de)**

**Login credentials for the demo environment:**

- 🛡️ **Admin user:**  
  Username: `admin`  
  Password: `admin1234`

- 👤 **Demo user:**  
  Username: `demo`  
  Password: `demo1234`

#### 🧪 Demo mode

With `DEMO=true`, tasca runs as a public demo:

- **Sample data:** three teams with templates, open and completed processes (incl. a signed handover), projects, members and pending invitations, plus the accounts `admin`, `demo` and three sample colleagues (who cannot sign in). The language is set with `DEMO_LOCALE`.
- **Automatic reset:** all data is replaced on every start and every `DEMO_RESET_INTERVAL` minutes (aligned to the clock, e.g. every full hour). The `admin` and `demo` accounts and the sample teams keep their ids, so visitors stay signed in.
- **One-click sign-in:** the login page shows the `demo` and `admin` accounts with their passwords. The sidebar shows a countdown to the next reset.
- **Protected:** the `admin` and `demo` accounts cannot be deleted or have their role changed, and no AD/LDAP connections can be added (they would let visitors make the server connect to any host).

---

## 🇩🇪 | Deutsch

### 🛠️ Einführung

**tasca** ist ein Tool zur Erstellung und Abarbeitung von Vorlagen (_Templates_). Nutzer können eigene Templates mit definierten Schritten erstellen, die dann nacheinander abgearbeitet werden.  
Dies eignet sich hervorragend für:

- das Einrichten von PCs
- das Durchführen von Wartungsprozessen
- das Verwalten wiederkehrender Aufgaben (z. B. jeden Monat am 1. die Datensicherung prüfen: Wiederholung an der Vorlage anlegen, tasca startet den Prozess automatisch)

---

### ⚙️ Installation

#### 📥 Projekt klonen

```bash
git clone https://github.com/jqnn/tasca
cd tasca
```

#### 📦 Abhängigkeiten installieren

Benötigt [Bun](https://bun.sh) (Paketmanager) und Node.js 22 oder neuer (Laufzeit).

```bash
bun install
```

#### 🧾 Umgebungsvariablen konfigurieren

Erstelle eine `.env`-Datei im Projektverzeichnis und füge folgende Variablen hinzu:

| **Variable**       | **Erforderlich** | Beschreibung                                                                                                        | Beispiel                                     |
|--------------------|:----------------:|---------------------------------------------------------------------------------------------------------------------|----------------------------------------------|
| `AUTH_SECRET`      |        ✅        | Schlüssel zum Signieren der Sitzungscookies. Erzeugen mit `openssl rand -base64 32`.                                | `kq7…` (zufällig, 32+ Bytes)                 |
| `DATABASE_URL`     |        ✅        | URL zur Verbindung mit der Datenbank (Sonderzeichen im Passwort URL-kodieren).                                      | `mysql://benutzer:passwort@host:port/dbname` |
| `AUTH_URL`         |        ❌        | Öffentliche Basis-URL von tasca. Für Produktion empfohlen. `NEXTAUTH_URL` wird als Alias akzeptiert.                 | `https://tasca.example.com`                  |
| `AUTH_TRUST_HOST`  |        ❌        | `X-Forwarded-*`-Headern eines Reverse Proxys vertrauen.                                                              | `true`                                       |
| `ADMIN_PASSWORD`   |        ❌        | Passwort für das `admin`-Konto im Demo-Modus (nur mit `DEMO=true`). Reguläre Instanzen legen den ersten Administrator auf der Einrichtungsseite an. | `admin1234`                                  |
| `DEMO`             |        ❌        | Demo-Modus. ⚠️ `true` **ersetzt bei jedem Start und jedem Reset alle Daten durch Beispieldaten** – nur für öffentliche Demos! Siehe „Demo-Modus“ unten. | `false` |
| `DEMO_PASSWORD`    |        ❌        | Passwort für das `demo`-Konto (nur mit `DEMO=true`).                                                                 | `demo1234`                                   |
| `DEMO_RESET_INTERVAL` |     ❌        | Minuten zwischen zwei automatischen Resets der Demodaten (nur mit `DEMO=true`, `0` = nur beim Start).                | `60`                                         |
| `DEMO_LOCALE`      |        ❌        | Sprache der Beispieldaten: `en-US` oder `de-DE` (nur mit `DEMO=true`).                                               | `de-DE`                                      |
| `SKIP_MIGRATIONS`  |        ❌        | `true` überspringt das Anwenden ausstehender Migrationen beim Start (z. B. wenn separat migriert wird).               | `false`                                      |
| `DB_WAIT_RETRIES`  |        ❌        | Wie oft beim Start versucht wird, die Datenbank zu erreichen (alle 2 Sekunden).                                      | `30`                                         |
| `TZ`               |        ❌        | Zeitzone des Servers. Wiederkehrende Prozesse starten kurz nach Mitternacht in dieser Zeitzone (Standard: UTC).     | `Europe/Berlin`                              |
| `SMTP_HOST`        |        ❌        | SMTP-Server für E-Mail-Benachrichtigungen. E-Mails werden nur verschickt, wenn `SMTP_HOST` und `SMTP_FROM` gesetzt sind. | `smtp.example.com`                      |
| `SMTP_PORT`        |        ❌        | Port des SMTP-Servers (Standard: 465 mit `SMTP_SECURE=true`, sonst 587).                                             | `587`                                        |
| `SMTP_SECURE`      |        ❌        | `true` für implizites TLS (meist Port 465); sonst wird STARTTLS genutzt, wenn der Server es anbietet.                | `false`                                      |
| `SMTP_USER` / `SMTP_PASSWORD` | ❌    | Anmeldung am SMTP-Server, falls nötig.                                                                               | `tasca`                                      |
| `SMTP_FROM`        |        ❌        | Absender der E-Mails.                                                                                                | `tasca <tasca@example.com>`                  |
| `MARIADB_PASSWORD` |   ✅ (Compose)   | Nur für `docker-compose.yml`: Passwort des MariaDB-Benutzers; daraus wird `DATABASE_URL` gebaut.                     | Ausgabe von `openssl rand -hex 24`           |

#### 🗄️ Datenbankschema & Migrationen

Das Schema wird mit **Prisma Migrate** verwaltet (`prisma/migrations`). Der Server wendet ausstehende Migrationen bei jedem Start selbst an (auch mit `bun run dev`); die Prisma-CLI wird nur zum Erstellen neuer Migrationen gebraucht.

| Befehl               | Zweck                                                                                                      |
|----------------------|------------------------------------------------------------------------------------------------------------|
| `bun run db:migrate` | Ausstehende Migrationen manuell anwenden (`prisma migrate deploy`), z. B. zusammen mit `SKIP_MIGRATIONS=true`. |
| `bun run db:generate`| Neue Migration nach Änderungen an `prisma/schema.prisma` erstellen (`prisma migrate dev`). Nur Entwicklung. |
| `bun run db:push`    | Schema ohne Migration synchronisieren (`prisma db push`). **Nur für die Entwicklung** – nie auf einer Produktivdatenbank verwenden; den Dev-Server danach mit `SKIP_MIGRATIONS=true` starten. |

#### 🐳 Docker

```bash
cp .env.example .env   # AUTH_SECRET, MARIADB_PASSWORD (und AUTH_URL) setzen
docker compose up -d
```

Bei jedem Start wartet der Server auf die Datenbank (`DB_WAIT_RETRIES`) und wendet ausstehende Migrationen an, bevor er Anfragen beantwortet (wie `prisma migrate deploy`, löscht nie Daten; das Image enthält keine Prisma-CLI). Eingerichtet werden nur leere Datenbanken oder solche, die tasca schon verwaltet (bzw. mit `db push` von einem älteren Image angelegt wurden). Klappt das nicht – Datenbank nicht erreichbar, fremde Tabellen, fehlgeschlagene Migration –, startet der Server trotzdem, schreibt den Grund ins Log und zeigt ihn auf der Einrichtungsseite. Mit `SKIP_MIGRATIONS=true` lässt sich dieser Schritt überspringen.

**Erster Start:** tasca im Browser öffnen. Solange noch kein Benutzer existiert, leitet es auf die Einrichtungsseite (`/setup`) weiter, auf der der erste Administrator angelegt wird (Benutzername, Anzeigename, E-Mail-Adresse und Passwort); danach ist man direkt angemeldet. War die Datenbank beim Start nicht bereit, erklärt die Seite den Grund und bietet **Erneut versuchen** an – das wiederholt die Migrationen (und lädt im Demo-Modus die Demodaten). Danach ist die Einrichtungsseite nicht mehr erreichbar. Bis dahin kann jeder, der tasca erreicht, die Einrichtung abschließen – also direkt nach dem ersten Start erledigen. Im Demo-Modus gibt es keine Einrichtungsseite: Die Konten `admin` und `demo` werden beim Start angelegt.

> **Reverse Proxy:** tasca begrenzt fehlgeschlagene Logins pro Benutzername und Client-IP sowie die Anfragen pro Minute an Website und REST-API (einstellbar unter *Einstellungen → Anfragebegrenzung*; pro Benutzer, pro API-Schlüssel bzw. für Anmeldeversuche und nicht angemeldete Besucher pro Client-IP). Die IP wird aus `X-Forwarded-For` / `X-Real-IP` gelesen – tasca daher hinter einem Reverse Proxy betreiben, der diese Header überschreibt, sonst können Clients sie fälschen und die Limits umgehen. Die Limits werden pro Instanz im Speicher gehalten.

#### ⬆️ Bestehende Installation aktualisieren

Ältere tasca-Images haben das Schema bei jedem Start mit `prisma db push --accept-data-loss` erzeugt. Das aktuelle Image verwendet stattdessen Migrationen:

1. **Datenbank sichern** (z. B. `docker exec mariadb mariadb-dump -u tasca -p tasca > tasca.sql`).
2. `.env`/`docker-compose.yml` anpassen: Die Compose-Datei enthält keine Standard-Secrets mehr, `AUTH_SECRET` und `MARIADB_PASSWORD` müssen in `.env` gesetzt werden. `MARIADB_PASSWORD` muss dem Passwort entsprechen, mit dem das bestehende Datenbank-Volume initialisiert wurde (bisheriger Standard: `passwort` – danach per `ALTER USER` ändern).
3. Auf doppelte Einträge prüfen, die die neuen Unique-Constraints blockieren würden:

   ```sql
   SELECT instanceId, fieldId, COUNT(*) AS n FROM InstanceField GROUP BY instanceId, fieldId HAVING n > 1;
   SELECT instanceId, taskId,  COUNT(*) AS n FROM InstanceTask  GROUP BY instanceId, taskId  HAVING n > 1;
   ```

   Falls Zeilen zurückkommen, diese prüfen und pro Paar nur eine Zeile behalten, z. B. die neueste:

   ```sql
   DELETE a FROM InstanceField a JOIN InstanceField b ON a.instanceId = b.instanceId AND a.fieldId = b.fieldId AND a.id < b.id;
   DELETE a FROM InstanceTask  a JOIN InstanceTask  b ON a.instanceId = b.instanceId AND a.taskId  = b.taskId  AND a.id < b.id;
   ```

4. Neues Image ziehen und starten. Beim ersten Start erkennt tasca eine Datenbank ohne Migrationshistorie, markiert die Basis-Migration `0_init` einmalig als angewendet und wendet anschließend die ausstehenden Migrationen an. Bestehende Benutzer bleiben erhalten, daher erscheint keine Einrichtungsseite. `ADMIN_PASSWORD` wird nur noch im Demo-Modus verwendet und setzt das `admin`-Passwort beim Start nicht mehr zurück.

Fehlerbehebung:

- **Migration `…_updated_at_and_constraints` schlägt mit „Subquery returns more than 1 row“ fehl** – es gibt Duplikate (Schritt 3). Es wurde nichts verändert. Duplikate entfernen, die Migration als zurückgerollt markieren und den Container neu starten:

  ```sql
  UPDATE _prisma_migrations SET rolled_back_at = CURRENT_TIMESTAMP(3)
  WHERE migration_name = '20261211000000_updated_at_and_constraints' AND finished_at IS NULL;
  ```

  Das gilt für jede andere fehlgeschlagene Migration ebenso (das Log nennt sie); vorher ggf. bereits vorgenommene Änderungen rückgängig machen. Aus einem Quellcode-Checkout erledigt `bunx prisma migrate resolve --rolled-back <name>` dasselbe.
- **„The database has no migration history and does not match the baseline schema“** – die Datenbank stammt von einer sehr alten tasca-Version. Einmal das letzte Image ohne Migrationen starten, damit es das Schema synchronisiert, danach erneut aktualisieren.
- Ohne Docker wendet `bun run start` (bzw. `bun run dev`) die Migrationen genauso an.

---

### 🔌 REST-API

Benutzer können persönliche **API-Schlüssel** erstellen (Benutzermenü → *API-Schlüssel*) und damit aus Skripten und anderen Tools mit tasca arbeiten, z. B. Aufgaben in einem Projekt anlegen:

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Umzugskartons bestellen", "dueDate": "2027-02-15"}'
```

Ein Schlüssel handelt als der Benutzer, der ihn erstellt hat, mit dessen aktuellen Berechtigungen. Die vollständige Referenz steht in [docs/API.de.md](docs/API.de.md) (englisch: [docs/API.md](docs/API.md)), in tasca unter *API-Schlüssel → API-Dokumentation* und als OpenAPI-3.1-Dokument unter `/api/v1/openapi.json?lang=de`.

---

### 🌐 Online-Demo

Teste **tasca** direkt im Browser:

🔗 **[tasca Demo öffnen](https://tasca.alytic.de)**

**Zugangsdaten für die Demo-Umgebung:**

- 🛡️ **Admin-Benutzer:**  
  Benutzername: `admin`  
  Passwort: `admin1234`

- 👤 **Demo-Benutzer:**  
  Benutzername: `demo`  
  Passwort: `demo1234`

#### 🧪 Demo-Modus

Mit `DEMO=true` läuft tasca als öffentliche Demo:

- **Beispieldaten:** drei Teams mit Vorlagen, offenen und abgeschlossenen Prozessen (inkl. unterschriebener Übergabe), Projekten, Mitgliedern und offenen Einladungen, dazu die Konten `admin`, `demo` und drei Beispiel-Kolleg/innen (ohne Anmeldung). Die Sprache wird über `DEMO_LOCALE` gesetzt.
- **Automatischer Reset:** alle Daten werden bei jedem Start und alle `DEMO_RESET_INTERVAL` Minuten ersetzt (an der Uhrzeit ausgerichtet, z. B. zu jeder vollen Stunde). `admin`, `demo` und die Beispielteams behalten ihre IDs, Besucher bleiben also angemeldet.
- **Anmeldung per Klick:** die Login-Seite zeigt die Konten `demo` und `admin` mit Passwort. In der Seitenleiste läuft ein Countdown bis zum nächsten Reset.
- **Geschützt:** die Konten `admin` und `demo` können weder gelöscht noch in ihrer Rolle geändert werden, und es lassen sich keine AD-/LDAP-Anbindungen anlegen (sonst könnten Besucher den Server beliebige Hosts ansprechen lassen).
