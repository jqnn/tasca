<!-- Generated from src/server/rest/openapi.ts by `bun run docs:api`. Do not edit by hand. -->

# tasca REST-API

*English version: [API.md](API.md)*

Teams, Projekte, Projektaufgaben und Prozesse von tasca aus Skripten und anderen Tools lesen und ändern.

**Authentifizierung.** Erstelle in tasca unter *API-Schlüssel* (Benutzermenü) einen API-Schlüssel und sende ihn bei jeder Anfrage mit, entweder als `Authorization: Bearer <key>` oder als `X-API-Key: <key>`. Ein Schlüssel handelt als der Benutzer, der ihn erstellt hat, mit dessen aktueller Rolle und Teammitgliedschaften: Er kann genau das sehen und ändern, was der Benutzer in der Weboberfläche kann. Schlüssel lassen sich jederzeit widerrufen und funktionieren nicht, solange der Benutzer deaktiviert ist.

**Rate-Limit.** Jeder API-Schlüssel darf pro Minute nur eine begrenzte Zahl von Anfragen senden, die ein Administrator festlegt. Kurze Spitzen bis zum Limit sind kein Problem; danach füllt sich das Limit im Lauf der Minute gleichmäßig wieder auf. Antworten enthalten `RateLimit-Limit`, `RateLimit-Remaining` und `RateLimit-Reset` (Sekunden, bis das volle Limit wieder verfügbar ist). Oberhalb des Limits schlagen Anfragen mit `429 TOO_MANY_REQUESTS` fehl; warte die in `Retry-After` angegebene Zahl von Sekunden, bevor du die nächste sendest.

**Anfragen.** Request-Bodies sind JSON (`Content-Type: application/json`). Unbekannte Felder werden abgelehnt, damit Tippfehler nicht unbemerkt bleiben. Ids sind positive Ganzzahlen, Zeitstempel sind ISO 8601 in UTC und Kalendertage (`dueDate`) sind `YYYY-MM-DD`.

**Antworten.** Erfolgreiche Antworten liefern das Ergebnis in `data` (auch Listen). `DELETE` antwortet mit `204 No Content`. Fehler liefern `{ "error": { "code", "message", "issues"? } }` mit passendem HTTP-Status.

## Inhalt

- [Erste Schritte](#erste-schritte)
- [Konventionen](#konventionen)
- [Fehler](#fehler)
- [Konto](#konto)
- [Teams](#teams)
- [Projekte](#projekte)
- [Projektaufgaben](#projektaufgaben)
- [Zeitbuchungen](#zeitbuchungen)
- [Projektstatus](#projektstatus)
- [Prozesse](#prozesse)
- [Wiederkehrende Prozesse](#wiederkehrende-prozesse)
- [Objekte](#objekte)

## Erste Schritte

### Basis-URL

Alle Endpunkte liegen unter `/api/v1` deiner tasca-Instanz, z. B. `https://tasca.example.com/api/v1`. Das OpenAPI-3.1-Dokument gibt es unter `/api/v1/openapi.json?lang=de` (ohne Schlüssel; ohne `?lang=de` auf Englisch); importiere es in Postman, Insomnia oder einen Client-Generator. Angemeldete Benutzer finden diese Dokumentation mit den URLs ihrer Instanz in tasca unter *API-Schlüssel → API-Dokumentation*.

### API-Schlüssel erstellen

1. Melde dich in tasca an und öffne das Benutzermenü (unten links) → **API-Schlüssel**.
2. Klicke auf **Neuer API-Schlüssel**, gib einen Namen ein (z. B. das Skript, das ihn verwendet) und wähle, wann er abläuft (30 Tage, 90 Tage, 1 Jahr oder nie).
3. Kopiere den Schlüssel. Er wird nur einmal angezeigt; tasca speichert nur einen Hash davon.

Schlüssel lassen sich auf derselben Seite jederzeit widerrufen. Ein Benutzer kann bis zu 25 Schlüssel haben. Mit einem Schlüssel lassen sich keine anderen Schlüssel erstellen oder verwalten.

### Schnellstart: Aufgabe in einem Projekt anlegen

```bash
export TASCA_API_KEY="tasca_…"
```

1. Das Team finden, zu dem das Projekt gehört:

```bash
curl "https://tasca.example.com/api/v1/teams" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

2. Das Projekt in diesem Team finden:

```bash
curl "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

3. Die Aufgabe anlegen. Nur `title` ist Pflicht:

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "assigneeId": 4,
    "dueDate": "2027-02-15"
  }'
```

## Konventionen

- Erfolgreiche Antworten liefern das Ergebnis in `data`, auch Listen. `DELETE` antwortet mit `204 No Content`.
- Request-Bodies sind JSON mit `Content-Type: application/json`. Unbekannte Felder werden mit `400` abgelehnt.
- Ids sind positive Ganzzahlen. Zeitstempel sind ISO 8601 in UTC; Kalendertage (`dueDate`) sind `YYYY-MM-DD`.
- `PATCH` ändert nur die gesendeten Felder; `null` leert ein optionales Feld.
- Prozesslisten sind seitenweise: Übergib `nextCursor` als `cursor`, um die nächste Seite zu laden; auf der letzten Seite ist er `null`.
- Die Teamberechtigungen sind dieselben wie in der Weboberfläche. Abgeschlossene Projekte und Prozesse sind schreibgeschützt, bis sie wieder geöffnet werden (`409`).
- Die Sprache der Standardstatus neuer Projekte richtet sich nach dem `Accept-Language`-Header (Englisch oder Deutsch).

## Fehler

Fehler verwenden die folgenden HTTP-Statuscodes und haben immer denselben Body. Validierungsfehler listen jedes Problem in `issues` auf. Die Fehlermeldungen (`message`) der API sind englisch.

| Status | Code | Bedeutung |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Ein Feld, ein Query-Parameter oder der Body ist ungültig. `issues` listet jedes Problem mit seinem Pfad auf. |
| 400 | `INVALID_JSON / BAD_REQUEST` | Der Body ist kein gültiges JSON, oder ein referenziertes Objekt (Status, Bearbeiter, …) ist für diese Ressource nicht gültig. |
| 401 | `UNAUTHORIZED` | Es wurde kein API-Schlüssel gesendet, oder er ist unbekannt, widerrufen oder abgelaufen. |
| 403 | `FORBIDDEN` | Du bist kein Mitglied des Teams, zu dem die Ressource gehört, oder deine Teamrolle reicht nicht aus. |
| 404 | `NOT_FOUND` | Der Endpunkt oder die Ressource existiert nicht. |
| 405 | `METHOD_NOT_ALLOWED` | Den Endpunkt gibt es, aber nicht mit dieser Methode; siehe den `Allow`-Header. |
| 409 | `CONFLICT` | Der Zustand der Ressource erlaubt die Änderung nicht, z. B. ist das Projekt abgeschlossen oder es sind noch nicht alle Aufgaben erledigt. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Es wurde ein Body ohne `Content-Type: application/json` gesendet. |
| 429 | `TOO_MANY_REQUESTS` | Der API-Schlüssel hat mehr Anfragen gesendet, als das Rate-Limit erlaubt; siehe den `Retry-After`-Header. |

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request failed validation.",
    "issues": [
      {
        "path": "body.title",
        "message": "String must contain at least 1 character(s)"
      }
    ]
  }
}
```

## Konto

Der Benutzer, dem der API-Schlüssel gehört.

### Aktuellen Benutzer abrufen

`GET /me`

Liefert den Benutzer, dem der API-Schlüssel gehört. Praktisch, um zu prüfen, ob ein Schlüssel funktioniert.

**Antwort** `200 OK` — [`Me`](#me). Der Benutzer. Mögliche Fehler: 401, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/me" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 4,
    "userName": "j.doe",
    "displayName": "Jane Doe",
    "role": "USER"
  }
}
```

## Teams

Teams, in denen der Benutzer Mitglied ist. Jede andere Ressource gehört zu genau einem Team.

### Eigene Teams auflisten

`GET /teams`

Alle Teams, in denen du Mitglied bist, einschließlich deines persönlichen Bereichs.

**Antwort** `200 OK` — Liste von [`Team`](#team). Die Teams. Mögliche Fehler: 401, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 3,
      "name": "IT",
      "description": "Arbeitsplatz und Infrastruktur",
      "personal": false,
      "createdAt": "2026-01-10T12:00:00.000Z",
      "memberCount": 6,
      "role": "MEMBER"
    }
  ]
}
```

### Team abrufen

`GET /teams/{teamId}`

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |

**Antwort** `200 OK` — [`Team`](#team). Das Team. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams/3" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 3,
    "name": "IT",
    "description": "Arbeitsplatz und Infrastruktur",
    "personal": false,
    "createdAt": "2026-01-10T12:00:00.000Z",
    "memberCount": 6,
    "role": "MEMBER"
  }
}
```

### Mitglieder eines Teams auflisten

`GET /teams/{teamId}/members`

Verwende die Benutzer-Ids als `assigneeId`, wenn du Projektaufgaben anlegst oder änderst.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |

**Antwort** `200 OK` — Liste von [`TeamMember`](#teammember). Die Mitglieder. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams/3/members" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "role": "OWNER",
      "joinedAt": "2026-01-10T12:00:00.000Z"
    }
  ]
}
```

## Projekte

Projekte mit frei formulierten Aufgaben. Aufgaben und Status lassen sich nur ändern, solange das Projekt offen ist.

### Projekte eines Teams auflisten

`GET /teams/{teamId}/projects`

Standardmäßig nur offene Projekte, sortiert nach Id.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |
| `includeCompleted` | Query | `boolean` | nein | Auch abgeschlossene Projekte zurückgeben. — Standard: false |

**Antwort** `200 OK` — Liste von [`Project`](#project). Die Projekte. Mögliche Fehler: 400, 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 12,
      "teamId": 3,
      "name": "Büroumzug",
      "description": "Umzug ins neue Gebäude im März.",
      "status": "OPEN",
      "createdById": 4,
      "progress": {
        "total": 8,
        "completed": 3
      }
    }
  ]
}
```

### Projekt anlegen

`POST /teams/{teamId}/projects`

Das Projekt startet mit den Standardstatus „Offen“, „In Bearbeitung“ und „Erledigt“ (benannt in der Sprache des `Accept-Language`-Headers, Englisch oder Deutsch). Mit einer `templateId` werden die Schritte dieser Prozessvorlage zu den ersten Aufgaben des Projekts; eine deaktivierte Vorlage schlägt mit 409 fehl.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |

**Request-Body** (`CreateProject`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `name` | `string` | ja | 1–100 Zeichen |
| `description` | `string \| null` | nein | max. 2000 Zeichen |
| `templateId` | `integer \| null` | nein | Eine Prozessvorlage desselben Teams. Ihre Schritte werden zu offenen Aufgaben des Projekts. |

**Antwort** `201 Created` — [`ProjectDetail`](#projectdetail). Das angelegte Projekt. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/teams/3/projects" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Büroumzug",
    "description": "Umzug ins neue Gebäude im März."
  }'
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Büroumzug",
    "description": "Umzug ins neue Gebäude im März.",
    "status": "OPEN",
    "createdById": 4,
    "progress": {
      "total": 0,
      "completed": 0
    },
    "statuses": [
      {
        "id": 31,
        "name": "Offen",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In Bearbeitung",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Erledigt",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

### Projekt abrufen

`GET /projects/{projectId}`

Enthält die Status des Projekts.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |

**Antwort** `200 OK` — [`ProjectDetail`](#projectdetail). Das Projekt. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/projects/12" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Büroumzug",
    "description": "Umzug ins neue Gebäude im März.",
    "status": "OPEN",
    "createdById": 4,
    "progress": {
      "total": 8,
      "completed": 3
    },
    "statuses": [
      {
        "id": 31,
        "name": "Offen",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In Bearbeitung",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Erledigt",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

### Projekt abschließen oder wieder öffnen

`PATCH /projects/{projectId}`

Ein Projekt lässt sich nur abschließen, wenn alle seine Aufgaben erledigt sind (sonst 409). Ein abgeschlossenes Projekt ist schreibgeschützt, bis es wieder geöffnet wird.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |

**Request-Body** (`UpdateState`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `status` | `"OPEN" \| "COMPLETED"` | ja |  |

**Antwort** `200 OK` — [`ProjectDetail`](#projectdetail). Das geänderte Projekt. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/projects/12" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "COMPLETED"
  }'
```

```json
{
  "data": {
    "id": 12,
    "teamId": 3,
    "name": "Büroumzug",
    "description": "Umzug ins neue Gebäude im März.",
    "status": "COMPLETED",
    "createdById": 4,
    "progress": {
      "total": 8,
      "completed": 8
    },
    "statuses": [
      {
        "id": 31,
        "name": "Offen",
        "color": "gray",
        "order": 0,
        "done": false
      },
      {
        "id": 32,
        "name": "In Bearbeitung",
        "color": "blue",
        "order": 1,
        "done": false
      },
      {
        "id": 33,
        "name": "Erledigt",
        "color": "green",
        "order": 2,
        "done": true
      }
    ]
  }
}
```

## Projektaufgaben

Aufgaben eines Projekts. Jede Aufgabe steht in einem der Status des Projekts; sie gilt als erledigt, wenn ihr Status ein Erledigt-Status ist.

### Aufgaben eines Projekts auflisten

`GET /projects/{projectId}/tasks`

Sortiert nach Id. Die Filter lassen sich kombinieren.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |
| `completed` | Query | `boolean` | nein | Nur erledigte (`true`) oder nur offene (`false`) Aufgaben. |
| `statusId` | Query | `integer` | nein | Nur Aufgaben in diesem Status. |
| `assigneeId` | Query | `integer \| "none"` | nein | Nur Aufgaben dieses Bearbeiters, oder `none` für nicht zugewiesene Aufgaben. |

**Antwort** `200 OK` — Liste von [`Task`](#task). Die Aufgaben. Mögliche Fehler: 400, 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 140,
      "projectId": 12,
      "title": "Umzugskartons bestellen",
      "description": "60 Kartons, Lieferung in den 2. Stock.",
      "completed": false,
      "status": {
        "id": 31,
        "name": "Offen",
        "color": "gray",
        "order": 0,
        "done": false
      },
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueDate": "2027-02-15",
      "trackedMinutes": 90,
      "createdAt": "2026-12-13T09:30:00.000Z",
      "updatedAt": "2026-12-13T09:30:00.000Z"
    }
  ]
}
```

### Aufgabe anlegen

`POST /projects/{projectId}/tasks`

Nur `title` ist Pflicht. Ohne `statusId` startet die Aufgabe im ersten offenen Status des Projekts.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |

**Request-Body** (`CreateTask`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `title` | `string` | ja | 1–100 Zeichen |
| `description` | `string \| null` | nein | Mehrzeiliger Text; Zeilenumbrüche bleiben erhalten. — max. 10000 Zeichen |
| `statusId` | `integer` | nein | Ein Status des Projekts. Standard ist der erste offene Status. |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams, zu dem das Projekt gehört. |
| `dueDate` | `string (date) \| null` | nein | Kalendertag, YYYY-MM-DD. |

**Antwort** `201 Created` — [`Task`](#task). Die angelegte Aufgabe. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "assigneeId": 4,
    "dueDate": "2027-02-15"
  }'
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Offen",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Aufgabe abrufen

`GET /tasks/{taskId}`

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Antwort** `200 OK` — [`Task`](#task). Die Aufgabe. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Offen",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Aufgabe ändern

`PATCH /tasks/{taskId}`

Ändert nur die gesendeten Felder. Wird die Aufgabe in einen Erledigt-Status verschoben, ist sie erledigt.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Request-Body** (`UpdateTask`)

Nur die gesendeten Felder ändern sich. `null` leert Beschreibung, Bearbeiter oder Fälligkeitsdatum.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `title` | `string` | nein | 1–100 Zeichen |
| `description` | `string \| null` | nein | max. 10000 Zeichen |
| `statusId` | `integer` | nein |  |
| `assigneeId` | `integer \| null` | nein |  |
| `dueDate` | `string (date) \| null` | nein |  |

**Antwort** `200 OK` — [`Task`](#task). Die geänderte Aufgabe. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "statusId": 32,
    "assigneeId": null
  }'
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "completed": false,
    "status": {
      "id": 32,
      "name": "In Bearbeitung",
      "color": "blue",
      "order": 1,
      "done": false
    },
    "assignee": null,
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Aufgabe erledigen

`POST /tasks/{taskId}/complete`

Verschiebt die Aufgabe in den ersten Erledigt-Status des Projekts, wie das Abhaken in der Weboberfläche. Ohne Request-Body.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Antwort** `200 OK` — [`Task`](#task). Die geänderte Aufgabe. Mögliche Fehler: 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/complete" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "completed": true,
    "status": {
      "id": 33,
      "name": "Erledigt",
      "color": "green",
      "order": 2,
      "done": true
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Aufgabe wieder öffnen

`POST /tasks/{taskId}/reopen`

Verschiebt die Aufgabe zurück in den ersten offenen Status des Projekts. Ohne Request-Body.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Antwort** `200 OK` — [`Task`](#task). Die geänderte Aufgabe. Mögliche Fehler: 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/reopen" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 140,
    "projectId": 12,
    "title": "Umzugskartons bestellen",
    "description": "60 Kartons, Lieferung in den 2. Stock.",
    "completed": false,
    "status": {
      "id": 31,
      "name": "Offen",
      "color": "gray",
      "order": 0,
      "done": false
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2027-02-15",
    "trackedMinutes": 90,
    "createdAt": "2026-12-13T09:30:00.000Z",
    "updatedAt": "2026-12-13T09:30:00.000Z"
  }
}
```

### Aufgabe löschen

`DELETE /tasks/{taskId}`

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Antwort** `204 No Content` — kein Inhalt. Die Aufgabe wurde gelöscht. Mögliche Fehler: 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/tasks/140" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Zeitbuchungen

Auf Projektaufgaben gebuchte Zeit. Eine Aufgabe kann beliebig viele Buchungen haben; ihr `trackedMinutes` ist deren Summe. Jedes Teammitglied kann Zeit für sich selbst buchen. Ändern oder löschen können eine Buchung nur ihr Autor oder ein Administrator des Teams, und nur solange das Projekt offen ist.

### Zeitbuchungen einer Aufgabe auflisten

`GET /tasks/{taskId}/time-entries`

Neuester Tag zuerst.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Antwort** `200 OK` — Liste von [`TimeEntry`](#timeentry). Die Zeitbuchungen. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/tasks/140/time-entries" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 610,
      "taskId": 140,
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "date": "2026-12-14",
      "minutes": 90,
      "note": "Angebote von drei Anbietern verglichen.",
      "createdAt": "2026-12-14T15:10:00.000Z",
      "updatedAt": "2026-12-14T15:10:00.000Z"
    }
  ]
}
```

### Zeit auf eine Aufgabe buchen

`POST /tasks/{taskId}/time-entries`

Bucht Zeit für den Benutzer des Schlüssels. `trackedMinutes` der Aufgabe wächst um `minutes`.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `taskId` | Pfad | `integer` | ja | Id der Aufgabe. |

**Request-Body** (`CreateTimeEntry`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `minutes` | `integer` | ja | Dauer in ganzen Minuten, höchstens ein Tag. — 1–1440 |
| `date` | `string (date)` | ja | Tag, an dem gearbeitet wurde, YYYY-MM-DD. |
| `note` | `string \| null` | nein | max. 191 Zeichen |

**Antwort** `201 Created` — [`TimeEntry`](#timeentry). Die angelegte Zeitbuchung. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/tasks/140/time-entries" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "minutes": 90,
    "date": "2026-12-14",
    "note": "Angebote von drei Anbietern verglichen."
  }'
```

```json
{
  "data": {
    "id": 610,
    "taskId": 140,
    "user": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "date": "2026-12-14",
    "minutes": 90,
    "note": "Angebote von drei Anbietern verglichen.",
    "createdAt": "2026-12-14T15:10:00.000Z",
    "updatedAt": "2026-12-14T15:10:00.000Z"
  }
}
```

### Zeitbuchung ändern

`PATCH /time-entries/{timeEntryId}`

Ändert nur die gesendeten Felder. Nur der Autor oder ein Administrator des Teams darf eine Buchung ändern (sonst 403).

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `timeEntryId` | Pfad | `integer` | ja | Id der Zeitbuchung. |

**Request-Body** (`UpdateTimeEntry`)

Nur die gesendeten Felder ändern sich. `null` leert die Notiz.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `minutes` | `integer` | nein | 1–1440 |
| `date` | `string (date)` | nein |  |
| `note` | `string \| null` | nein | max. 191 Zeichen |

**Antwort** `200 OK` — [`TimeEntry`](#timeentry). Die geänderte Zeitbuchung. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/time-entries/610" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "minutes": 120
  }'
```

```json
{
  "data": {
    "id": 610,
    "taskId": 140,
    "user": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "date": "2026-12-14",
    "minutes": 120,
    "note": "Angebote von drei Anbietern verglichen.",
    "createdAt": "2026-12-14T15:10:00.000Z",
    "updatedAt": "2026-12-14T15:10:00.000Z"
  }
}
```

### Zeitbuchung löschen

`DELETE /time-entries/{timeEntryId}`

Nur der Autor oder ein Administrator des Teams darf eine Buchung löschen (sonst 403).

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `timeEntryId` | Pfad | `integer` | ja | Id der Zeitbuchung. |

**Antwort** `204 No Content` — kein Inhalt. Die Zeitbuchung wurde gelöscht. Mögliche Fehler: 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/time-entries/610" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Projektstatus

Die Spalten des Boards eines Projekts, z. B. „Offen“, „In Prüfung“, „Erledigt“. Ein Projekt hat höchstens 20 Status und behält immer mindestens einen offenen und einen Erledigt-Status.

### Status eines Projekts auflisten

`GET /projects/{projectId}/statuses`

Sortiert wie auf dem Board.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |

**Antwort** `200 OK` — Liste von [`Status`](#status). Die Status. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/projects/12/statuses" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 31,
      "name": "Offen",
      "color": "gray",
      "order": 0,
      "done": false
    },
    {
      "id": 32,
      "name": "In Bearbeitung",
      "color": "blue",
      "order": 1,
      "done": false
    },
    {
      "id": 33,
      "name": "Erledigt",
      "color": "green",
      "order": 2,
      "done": true
    }
  ]
}
```

### Status anlegen

`POST /projects/{projectId}/statuses`

Der Status wird am Ende des Boards angefügt.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `projectId` | Pfad | `integer` | ja | Id des Projekts. |

**Request-Body** (`CreateStatus`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `name` | `string` | ja | 1–40 Zeichen |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | ja |  |
| `done` | `boolean` | ja |  |

**Antwort** `201 Created` — [`Status`](#status). Der angelegte Status. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/statuses" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "In Prüfung",
    "color": "amber",
    "done": false
  }'
```

```json
{
  "data": {
    "id": 34,
    "name": "In Prüfung",
    "color": "amber",
    "order": 3,
    "done": false
  }
}
```

### Status ändern

`PATCH /statuses/{statusId}`

Ändert nur die gesendeten Felder. Den letzten offenen oder den letzten Erledigt-Status in die jeweils andere Art umzuwandeln, wird mit 409 abgelehnt.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `statusId` | Pfad | `integer` | ja | Id des Status. |

**Request-Body** (`UpdateStatus`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `name` | `string` | nein | 1–40 Zeichen |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | nein |  |
| `done` | `boolean` | nein | Eine Änderung ändert auch `completed` der Aufgaben in diesem Status. |

**Antwort** `200 OK` — [`Status`](#status). Der geänderte Status. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/statuses/34" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Prüfung"
  }'
```

```json
{
  "data": {
    "id": 34,
    "name": "Prüfung",
    "color": "amber",
    "order": 3,
    "done": false
  }
}
```

### Status löschen

`DELETE /statuses/{statusId}`

Seine Aufgaben wandern in den ersten verbleibenden Status derselben Art (offen oder erledigt). Der letzte offene und der letzte Erledigt-Status lassen sich nicht löschen (409).

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `statusId` | Pfad | `integer` | ja | Id des Status. |

**Antwort** `204 No Content` — kein Inhalt. Der Status wurde gelöscht. Mögliche Fehler: 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/statuses/34" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Prozesse

Vorlagen und die daraus gestarteten Prozesse: Checklisten aus Aufgaben und Feldern, die nacheinander abgearbeitet werden.

### Vorlagen eines Teams auflisten

`GET /teams/{teamId}/templates`

Sortiert nach Id, einschließlich deaktivierter Vorlagen (`active` ist false), aus denen sich kein Prozess starten lässt.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |

**Antwort** `200 OK` — Liste von [`Template`](#template). Die Vorlagen. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams/3/templates" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 9,
      "teamId": 3,
      "name": "Laptop einrichten",
      "description": "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten.",
      "needsSignature": false,
      "active": true,
      "createdAt": "2026-02-01T10:00:00.000Z",
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      }
    }
  ]
}
```

### Vorlage abrufen

`GET /templates/{templateId}`

Enthält ihre Aufgaben und Felder mit deren Ids, z. B. um beim Starten eines Prozesses Startwerte mitzugeben. Erfordert die Teamrolle ADMINISTRATOR oder OWNER.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `templateId` | Pfad | `integer` | ja | Id der Vorlage. |

**Antwort** `200 OK` — [`TemplateDetail`](#templatedetail). Die Vorlage. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/templates/9" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 9,
    "teamId": 3,
    "name": "Laptop einrichten",
    "description": "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten.",
    "needsSignature": false,
    "active": true,
    "createdAt": "2026-02-01T10:00:00.000Z",
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "tasks": [
      {
        "id": 41,
        "title": "Betriebssystem installieren",
        "description": "Das aktuelle Firmen-Image verwenden.",
        "order": 0,
        "condition": null,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueAfterDays": 2
      }
    ],
    "fields": [
      {
        "id": 21,
        "label": "Seriennummer",
        "placeholder": "z. B. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "defaultValue": null,
        "order": 0
      }
    ]
  }
}
```

### Prozesse eines Teams auflisten

`GET /teams/{teamId}/processes`

Standardmäßig nur offene Prozesse, sortiert nach Id. Die Filter lassen sich kombinieren. Seitenweise: Übergib den zurückgegebenen `nextCursor` als `cursor`, um die nächste Seite zu laden. Auf der letzten Seite ist `nextCursor` `null`.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |
| `includeCompleted` | Query | `boolean` | nein | Auch abgeschlossene und abgebrochene Prozesse zurückgeben. Zusammen mit `status` ohne Wirkung. — Standard: false |
| `status` | Query | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | nein | Nur Prozesse mit diesem Status. |
| `templateId` | Query | `integer` | nein | Nur Prozesse, die aus dieser Vorlage gestartet wurden. |
| `assigneeId` | Query | `integer \| "none"` | nein | Nur Prozesse dieses Bearbeiters, oder `none` für Prozesse ohne Bearbeiter. |
| `startedFrom` | Query | `string (date)` | nein | Nur Prozesse, die an diesem Tag oder später gestartet wurden (YYYY-MM-DD, in der Zeitzone des Servers). |
| `startedTo` | Query | `string (date)` | nein | Nur Prozesse, die an diesem Tag oder früher gestartet wurden (YYYY-MM-DD, in der Zeitzone des Servers). |
| `query` | Query | `string` | nein | Nur Prozesse, in denen jedes Wort vorkommt: im Namen der Vorlage, in einem Feldwert oder im Namen des Bearbeiters oder der Person, die den Prozess gestartet hat. — max. 64 Zeichen |
| `limit` | Query | `integer` | nein | Seitengröße. — 1–100, Standard: 50 |
| `cursor` | Query | `integer` | nein | `nextCursor` der vorherigen Seite. |

**Antwort** `200 OK` — Seite von [`Process`](#process) mit `nextCursor`. Eine Seite mit Prozessen. Mögliche Fehler: 400, 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/teams/3/processes" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 57,
      "teamId": 3,
      "template": {
        "id": 9,
        "name": "Laptop einrichten"
      },
      "status": "OPEN",
      "createdAt": "2026-12-12T08:00:00.000Z",
      "closedAt": null,
      "cancelReason": null,
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueDate": "2026-12-18",
      "scheduleId": null,
      "progress": {
        "total": 2,
        "completed": 1
      }
    }
  ],
  "nextCursor": null
}
```

### Prozess starten

`POST /teams/{teamId}/processes`

Legt einen Prozess aus einer Vorlage des Teams an, mit allen Aufgaben offen. Ein Feld startet mit seinem Wert in `values`, sonst mit dem Standardwert der Vorlage, sonst leer. Ist die Vorlage deaktiviert, schlägt das mit 409 fehl.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `teamId` | Pfad | `integer` | ja | Id des Teams. |

**Request-Body** (`CreateProcess`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `templateId` | `integer` | ja | Eine Vorlage desselben Teams. |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams. |
| `dueDate` | `string (date) \| null` | nein | Kalendertag, YYYY-MM-DD. |
| `values` | `object[]` | nein | Startwerte nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`). Andere Felder starten mit dem Standardwert der Vorlage. |

**Antwort** `201 Created` — [`ProcessDetail`](#processdetail). Der gestartete Prozess. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/teams/3/processes" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "templateId": 9,
    "assigneeId": 4,
    "dueDate": "2026-12-18",
    "values": [
      {
        "fieldId": 21,
        "value": "5CG1234XYZ"
      }
    ]
  }'
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop einrichten",
      "description": "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten."
    },
    "status": "OPEN",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": null,
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 0
    },
    "closedBy": null,
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Betriebssystem installieren",
        "description": "Das aktuelle Firmen-Image verwenden.",
        "order": 0,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "In die Domäne aufnehmen",
        "description": "",
        "order": 1,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Seriennummer",
        "placeholder": "z. B. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### Prozess abrufen

`GET /processes/{processId}`

Enthält seine Aufgaben und Felder in der Reihenfolge der Vorlage.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `processId` | Pfad | `integer` | ja | Id des Prozesses. |

**Antwort** `200 OK` — [`ProcessDetail`](#processdetail). Der Prozess. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/processes/57" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop einrichten",
      "description": "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten."
    },
    "status": "OPEN",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": null,
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 1
    },
    "closedBy": null,
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Betriebssystem installieren",
        "description": "Das aktuelle Firmen-Image verwenden.",
        "order": 0,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": "Image 2026-11",
        "completedAt": "2026-12-12T08:20:00.000Z",
        "completedBy": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "In die Domäne aufnehmen",
        "description": "",
        "order": 1,
        "completed": false,
        "status": "OPEN",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Seriennummer",
        "placeholder": "z. B. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### Prozess ändern, abschließen, abbrechen oder wieder öffnen

`PATCH /processes/{processId}`

Ein Prozess lässt sich nur abschließen, wenn jede zutreffende Aufgabe erledigt oder als nicht zutreffend markiert ist, alle Pflichtfelder ausgefüllt sind und eine nötige Unterschrift geleistet ist (sonst 409). Ein offener Prozess lässt sich auch abbrechen, mit einem `cancelReason`. Ein abgeschlossener oder abgebrochener Prozess ist schreibgeschützt, bis er wieder geöffnet wird.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `processId` | Pfad | `integer` | ja | Id des Prozesses. |

**Request-Body** (`UpdateProcess`)

Nur die gesendeten Felder ändern sich. Bearbeiter und Fälligkeitsdatum lassen sich nur ändern, solange der Prozess offen ist (oder zusammen mit `status: OPEN`). Scheitert eine der Änderungen, wird keine gespeichert.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | nein |  |
| `cancelReason` | `string` | nein | Warum der Prozess abgebrochen wird. Pflicht mit `status: CANCELLED`, sonst nicht erlaubt. — 1–1000 Zeichen |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams; `null` entfernt den Bearbeiter. |
| `dueDate` | `string (date) \| null` | nein | Kalendertag, YYYY-MM-DD; `null` entfernt ihn. |

**Antwort** `200 OK` — [`ProcessDetail`](#processdetail). Der geänderte Prozess. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "COMPLETED"
  }'
```

```json
{
  "data": {
    "id": 57,
    "teamId": 3,
    "template": {
      "id": 9,
      "name": "Laptop einrichten",
      "description": "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten."
    },
    "status": "COMPLETED",
    "createdAt": "2026-12-12T08:00:00.000Z",
    "closedAt": "2026-12-12T09:00:00.000Z",
    "cancelReason": null,
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-18",
    "scheduleId": null,
    "progress": {
      "total": 2,
      "completed": 2
    },
    "closedBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "templateChanged": false,
    "tasks": [
      {
        "id": 801,
        "title": "Betriebssystem installieren",
        "description": "Das aktuelle Firmen-Image verwenden.",
        "order": 0,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "dueDate": "2026-12-14",
        "note": "Image 2026-11",
        "completedAt": "2026-12-12T08:20:00.000Z",
        "completedBy": {
          "id": 4,
          "userName": "j.doe",
          "displayName": "Jane Doe"
        },
        "updatedAt": "2026-12-12T08:20:00.000Z"
      },
      {
        "id": 802,
        "title": "In die Domäne aufnehmen",
        "description": "",
        "order": 1,
        "completed": true,
        "status": "COMPLETED",
        "applicable": true,
        "assignee": null,
        "dueDate": null,
        "note": null,
        "completedAt": null,
        "completedBy": null,
        "updatedAt": "2026-12-12T08:00:00.000Z"
      }
    ],
    "fields": [
      {
        "id": 402,
        "label": "Seriennummer",
        "placeholder": "z. B. 5CG1234XYZ",
        "type": "TEXT",
        "options": null,
        "required": true,
        "order": 0,
        "value": "5CG1234XYZ",
        "updatedAt": "2026-12-12T08:05:00.000Z"
      }
    ],
    "signature": {
      "required": false,
      "signed": false,
      "signerName": null,
      "signedAt": null,
      "signedBy": null,
      "changedAfterSigning": null
    }
  }
}
```

### Verlauf eines Prozesses auflisten

`GET /processes/{processId}/history`

Neueste Einträge zuerst und seitenweise wie die Liste der Prozesse: wer den Prozess gestartet, abgeschlossen, abgebrochen oder unterschrieben hat und wer welchen Wert, welche Aufgabe, welchen Bearbeiter oder welche Fälligkeit geändert hat. Änderungen desselben Werts durch denselben Benutzer innerhalb weniger Minuten sind ein Eintrag.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `processId` | Pfad | `integer` | ja | Id des Prozesses. |
| `limit` | Query | `integer` | nein | Seitengröße. — 1–100, Standard: 50 |
| `cursor` | Query | `integer` | nein | `nextCursor` der vorherigen Seite. |

**Antwort** `200 OK` — Seite von [`ProcessEvent`](#processevent) mit `nextCursor`. Eine Seite mit Einträgen. Mögliche Fehler: 400, 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/processes/57/history" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 1204,
      "type": "STEP_COMPLETED",
      "createdAt": "2026-12-12T08:20:00.000Z",
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "targetId": 801,
      "targetName": "Betriebssystem installieren",
      "oldValue": null,
      "newValue": null
    },
    {
      "id": 1203,
      "type": "FIELD_CHANGED",
      "createdAt": "2026-12-12T08:05:00.000Z",
      "user": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "targetId": 402,
      "targetName": "Seriennummer",
      "oldValue": null,
      "newValue": "5CG1234XYZ"
    }
  ],
  "nextCursor": null
}
```

### Prozessaufgabe ändern

`PATCH /processes/{processId}/tasks/{taskId}`

Erledigt eine Aufgabe oder öffnet sie wieder, markiert sie als nicht zutreffend oder ändert ihre Notiz, ihren Bearbeiter oder ihre Fälligkeit.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `processId` | Pfad | `integer` | ja | Id des Prozesses. |
| `taskId` | Pfad | `integer` | ja | Id der Prozessaufgabe. |

**Request-Body** (`UpdateProcessTask`)

Nur die gesendeten Felder ändern sich. Sende `completed` oder `status`, nicht beides.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `completed` | `boolean` | nein | `true` erledigt die Aufgabe, `false` öffnet sie wieder. |
| `status` | `"OPEN" \| "COMPLETED" \| "SKIPPED"` | nein | SKIPPED markiert die Aufgabe als nicht zutreffend. |
| `note` | `string \| null` | nein | `null` oder ein leerer Text entfernt die Notiz. — max. 2000 Zeichen |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams; `null` entfernt den Bearbeiter. |
| `dueDate` | `string (date) \| null` | nein | Kalendertag, YYYY-MM-DD; `null` entfernt ihn. |

**Antwort** `200 OK` — [`ProcessTask`](#processtask). Die geänderte Aufgabe. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57/tasks/801" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "completed": true
  }'
```

```json
{
  "data": {
    "id": 801,
    "title": "Betriebssystem installieren",
    "description": "Das aktuelle Firmen-Image verwenden.",
    "order": 0,
    "completed": true,
    "status": "COMPLETED",
    "applicable": true,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueDate": "2026-12-14",
    "note": "Image 2026-11",
    "completedAt": "2026-12-12T08:20:00.000Z",
    "completedBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "updatedAt": "2026-12-12T08:20:00.000Z"
  }
}
```

### Prozessfeld ausfüllen

`PATCH /processes/{processId}/fields/{fieldId}`

Der Wert wird als Text gespeichert: Zahlen als Ziffern, DATE-Felder als YYYY-MM-DD und SELECT-Felder als eine ihrer `options`. Ein leerer Text leert das Feld.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `processId` | Pfad | `integer` | ja | Id des Prozesses. |
| `fieldId` | Pfad | `integer` | ja | Id des Prozessfelds. |

**Request-Body** (`UpdateProcessField`)

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `value` | `string` | ja | max. 10000 Zeichen |

**Antwort** `200 OK` — [`ProcessField`](#processfield). Das geänderte Feld. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/processes/57/fields/402" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "value": "5CG1234XYZ"
  }'
```

```json
{
  "data": {
    "id": 402,
    "label": "Seriennummer",
    "placeholder": "z. B. 5CG1234XYZ",
    "type": "TEXT",
    "options": null,
    "required": true,
    "order": 0,
    "value": "5CG1234XYZ",
    "updatedAt": "2026-12-12T08:05:00.000Z"
  }
}
```

## Wiederkehrende Prozesse

Wiederholungen, die automatisch einen Prozess aus einer Vorlage starten, z. B. jeden Monat am 1. Nur Administratoren des Teams können sie sehen und ändern. Tage sind Kalendertage in der Zeitzone des Servers; ein fälliger Prozess startet kurz nach Mitternacht. War der Server aus, werden verpasste Tage mit einem einzigen Prozess nachgeholt. Eine Vorlage hat höchstens 20 Wiederholungen.

### Wiederholungen einer Vorlage auflisten

`GET /templates/{templateId}/schedules`

Älteste zuerst. Erfordert die Teamrolle ADMINISTRATOR oder OWNER.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `templateId` | Pfad | `integer` | ja | Id der Vorlage. |

**Antwort** `200 OK` — Liste von [`Schedule`](#schedule). Die Wiederholungen. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/templates/9/schedules" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": [
    {
      "id": 15,
      "templateId": 9,
      "frequency": "MONTHLY",
      "interval": 1,
      "weekday": null,
      "dayOfMonth": 1,
      "month": null,
      "startDate": "2026-12-13",
      "active": true,
      "nextRunOn": "2027-01-01",
      "lastRunAt": null,
      "lastProcess": null,
      "assignee": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "dueAfterDays": 7,
      "values": [
        {
          "fieldId": 21,
          "label": "Seriennummer",
          "value": "5CG1234XYZ"
        }
      ],
      "createdBy": {
        "id": 4,
        "userName": "j.doe",
        "displayName": "Jane Doe"
      },
      "createdAt": "2026-12-13T10:00:00.000Z",
      "updatedAt": "2026-12-13T10:00:00.000Z"
    }
  ]
}
```

### Wiederholung anlegen

`POST /templates/{templateId}/schedules`

Ist heute einer der Tage der Wiederholung, startet der erste Prozess heute. Deaktivierte Vorlagen bekommen keine neuen Wiederholungen (409); ihre bestehenden Wiederholungen warten, bis die Vorlage wieder aktiviert ist.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `templateId` | Pfad | `integer` | ja | Id der Vorlage. |

**Request-Body** (`CreateSchedule`)

`weekday` ist für WEEKLY nötig, `dayOfMonth` für MONTHLY, `month` und `dayOfMonth` für YEARLY. Felder, die die Häufigkeit nicht nutzt, werden ignoriert.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | ja |  |
| `interval` | `integer` | nein | Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal. — 1–365, Standard: 1 |
| `weekday` | `integer \| null` | nein | Nur WEEKLY: 1 (Montag) bis 7 (Sonntag). — 1–7 |
| `dayOfMonth` | `integer \| null` | nein | Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats. — 1–31 |
| `month` | `integer \| null` | nein | Nur YEARLY: 1 (Januar) bis 12. — 1–12 |
| `startDate` | `string (date)` | nein | Erster Tag, an dem die Wiederholung laufen darf, YYYY-MM-DD. Standard ist heute. |
| `active` | `boolean` | nein | `false` legt die Wiederholung pausiert an. — Standard: true |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams der Vorlage; Bearbeiter der Prozesse, die die Wiederholung startet. |
| `dueAfterDays` | `integer \| null` | nein | Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start. — 0–365 |
| `values` | `object[]` | nein | Was in den gestarteten Prozessen schon ausgefüllt ist, nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`), z. B. immer derselbe Server. Andere Felder starten mit dem Standardwert der Vorlage. Ersetzt alle Werte; eine leere Liste entfernt sie. |

**Antwort** `201 Created` — [`Schedule`](#schedule). Die angelegte Wiederholung. Mögliche Fehler: 400, 401, 403, 404, 409, 429.

**Beispiel**

```bash
curl -X POST "https://tasca.example.com/api/v1/templates/9/schedules" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "frequency": "MONTHLY",
    "dayOfMonth": 1,
    "assigneeId": 4,
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "value": "5CG1234XYZ"
      }
    ]
  }'
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": true,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Seriennummer",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Wiederholung abrufen

`GET /schedules/{scheduleId}`

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `scheduleId` | Pfad | `integer` | ja | Id der Wiederholung. |

**Antwort** `200 OK` — [`Schedule`](#schedule). Die Wiederholung. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": true,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Seriennummer",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Wiederholung ändern, pausieren oder fortsetzen

`PATCH /schedules/{scheduleId}`

Ändert nur die gesendeten Felder.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `scheduleId` | Pfad | `integer` | ja | Id der Wiederholung. |

**Request-Body** (`UpdateSchedule`)

Nur die gesendeten Felder ändern sich; die Regel muss danach vollständig sein (z. B. braucht ein Wechsel zu WEEKLY einen `weekday`). Eine geänderte Regel setzt `nextRunOn` auf ihren nächsten Tag ab heute. Fortsetzen (`active: true`) holt die pausierten Tage nicht nach.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | nein |  |
| `interval` | `integer` | nein | Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal. — 1–365 |
| `weekday` | `integer \| null` | nein | Nur WEEKLY: 1 (Montag) bis 7 (Sonntag). — 1–7 |
| `dayOfMonth` | `integer \| null` | nein | Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats. — 1–31 |
| `month` | `integer \| null` | nein | Nur YEARLY: 1 (Januar) bis 12. — 1–12 |
| `startDate` | `string (date)` | nein |  |
| `active` | `boolean` | nein |  |
| `assigneeId` | `integer \| null` | nein | Ein Mitglied des Teams der Vorlage; Bearbeiter der Prozesse, die die Wiederholung startet. |
| `dueAfterDays` | `integer \| null` | nein | Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start. — 0–365 |
| `values` | `object[]` | nein | Was in den gestarteten Prozessen schon ausgefüllt ist, nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`), z. B. immer derselbe Server. Andere Felder starten mit dem Standardwert der Vorlage. Ersetzt alle Werte; eine leere Liste entfernt sie. |

**Antwort** `200 OK` — [`Schedule`](#schedule). Die geänderte Wiederholung. Mögliche Fehler: 400, 401, 403, 404, 429.

**Beispiel**

```bash
curl -X PATCH "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "active": false
  }'
```

```json
{
  "data": {
    "id": 15,
    "templateId": 9,
    "frequency": "MONTHLY",
    "interval": 1,
    "weekday": null,
    "dayOfMonth": 1,
    "month": null,
    "startDate": "2026-12-13",
    "active": false,
    "nextRunOn": "2027-01-01",
    "lastRunAt": null,
    "lastProcess": null,
    "assignee": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "dueAfterDays": 7,
    "values": [
      {
        "fieldId": 21,
        "label": "Seriennummer",
        "value": "5CG1234XYZ"
      }
    ],
    "createdBy": {
      "id": 4,
      "userName": "j.doe",
      "displayName": "Jane Doe"
    },
    "createdAt": "2026-12-13T10:00:00.000Z",
    "updatedAt": "2026-12-13T10:00:00.000Z"
  }
}
```

### Wiederholung löschen

`DELETE /schedules/{scheduleId}`

Von der Wiederholung gestartete Prozesse bleiben erhalten; ihr `scheduleId` wird `null`.

**Parameter**

| Name | Ort | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- | --- |
| `scheduleId` | Pfad | `integer` | ja | Id der Wiederholung. |

**Antwort** `204 No Content` — kein Inhalt. Die Wiederholung wurde gelöscht. Mögliche Fehler: 401, 403, 404, 429.

**Beispiel**

```bash
curl -X DELETE "https://tasca.example.com/api/v1/schedules/15" \
  -H "Authorization: Bearer $TASCA_API_KEY"
```

## Objekte

Die Objekte, die die Endpunkte zurückgeben.

### User

Öffentliches Profil eines Benutzers.

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `userName` | `string` | ja |  |
| `displayName` | `string \| null` | ja |  |

### Me

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `userName` | `string` | ja |  |
| `displayName` | `string \| null` | ja |  |
| `role` | `"ADMINISTRATOR" \| "OPERATOR" \| "USER"` | ja | Globale Rolle. |

### Team

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `personal` | `boolean` | ja | Persönlicher Bereich eines einzelnen Benutzers. |
| `createdAt` | `string (date-time)` | ja |  |
| `memberCount` | `integer` | ja |  |
| `role` | `"OWNER" \| "ADMINISTRATOR" \| "MEMBER"` | ja | Deine Rolle im Team. |

### TeamMember

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `user` | `User` | ja |  |
| `role` | `"OWNER" \| "ADMINISTRATOR" \| "MEMBER"` | ja |  |
| `joinedAt` | `string (date-time)` | ja |  |

### Progress

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `total` | `integer` | ja |  |
| `completed` | `integer` | ja |  |

### Project

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `status` | `"OPEN" \| "COMPLETED"` | ja |  |
| `createdById` | `integer \| null` | ja |  |
| `progress` | `Progress` | ja |  |

### ProjectDetail

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `status` | `"OPEN" \| "COMPLETED"` | ja |  |
| `createdById` | `integer \| null` | ja |  |
| `progress` | `Progress` | ja |  |
| `statuses` | `Status[]` | ja | Sortiert wie auf dem Board. |

### Status

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `color` | `"gray" \| "blue" \| "violet" \| "amber" \| "orange" \| "red" \| "green" \| "teal"` | ja |  |
| `order` | `integer` | ja |  |
| `done` | `boolean` | ja | Aufgaben in diesem Status gelten als erledigt. |

### Task

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `projectId` | `integer` | ja |  |
| `title` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `completed` | `boolean` | ja | Ob der Status der Aufgabe ein Erledigt-Status ist. |
| `status` | `Status \| null` | ja |  |
| `assignee` | `User \| null` | ja |  |
| `dueDate` | `string (date) \| null` | ja |  |
| `trackedMinutes` | `integer` | ja | Summe der Zeitbuchungen der Aufgabe, in Minuten. |
| `createdAt` | `string (date-time)` | ja |  |
| `updatedAt` | `string (date-time)` | ja |  |

### TimeEntry

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `taskId` | `integer` | ja |  |
| `user` | `User \| null` | ja | Wer die Zeit aufgewendet hat. |
| `date` | `string (date)` | ja | Tag, an dem gearbeitet wurde. |
| `minutes` | `integer` | ja | 1–1440 |
| `note` | `string \| null` | ja |  |
| `createdAt` | `string (date-time)` | ja |  |
| `updatedAt` | `string (date-time)` | ja |  |

### Template

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `needsSignature` | `boolean` | ja |  |
| `active` | `boolean` | ja | Deaktivierte Vorlagen (false) starten keine neuen Prozesse, Wiederholungen oder Projekte; ihre bestehenden Prozesse bleiben erhalten. |
| `createdAt` | `string (date-time)` | ja |  |
| `createdBy` | `User \| null` | ja |  |

### TemplateDetail

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `name` | `string` | ja |  |
| `description` | `string \| null` | ja |  |
| `needsSignature` | `boolean` | ja |  |
| `active` | `boolean` | ja | Deaktivierte Vorlagen (false) starten keine neuen Prozesse, Wiederholungen oder Projekte; ihre bestehenden Prozesse bleiben erhalten. |
| `createdAt` | `string (date-time)` | ja |  |
| `createdBy` | `User \| null` | ja |  |
| `tasks` | `TemplateTask[]` | ja |  |
| `fields` | `TemplateField[]` | ja |  |

### TemplateTask

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `title` | `string` | ja |  |
| `description` | `string` | ja | Anleitung, mit Zeilenumbrüchen. Kann Links und Befehle in Backticks enthalten, die die Weboberfläche formatiert. |
| `order` | `integer` | ja |  |
| `condition` | `object \| null` | ja | Die Aufgabe trifft nur zu, solange das SELECT-Feld `fieldId` einen der `values` hat; `null`, wenn sie immer zutrifft. |
| `assignee` | `User \| null` | ja | Wer sich in neuen Prozessen um die Aufgabe kümmert. |
| `dueAfterDays` | `integer \| null` | ja | Fälligkeit der Aufgabe in neuen Prozessen, in Tagen nach deren Start. — 0–365 |

### TemplateField

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `label` | `string` | ja |  |
| `placeholder` | `string \| null` | ja |  |
| `type` | `"TEXT" \| "NUMBER" \| "DATE" \| "SELECT"` | ja |  |
| `options` | `string[] \| null` | ja | Nur SELECT: die Auswahlmöglichkeiten. |
| `required` | `boolean` | ja | Ob das Feld ausgefüllt sein muss, bevor ein Prozess abgeschlossen werden kann. |
| `defaultValue` | `string \| null` | ja | Wert, mit dem das Feld in neuen Prozessen startet. |
| `order` | `integer` | ja |  |

### Process

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `template` | `object` | ja |  |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | ja |  |
| `createdAt` | `string (date-time)` | ja |  |
| `closedAt` | `string (date-time) \| null` | ja | Wann der Prozess abgeschlossen oder abgebrochen wurde. |
| `cancelReason` | `string \| null` | ja | Warum der Prozess abgebrochen wurde; sonst `null`. |
| `createdBy` | `User \| null` | ja |  |
| `assignee` | `User \| null` | ja | Teammitglied, das für den Prozess verantwortlich ist. |
| `dueDate` | `string (date) \| null` | ja | Tag, bis zu dem der Prozess abgeschlossen sein soll. |
| `scheduleId` | `integer \| null` | ja | Die Wiederholung, die den Prozess gestartet hat; `null`, wenn er von Hand gestartet wurde. |
| `progress` | `Progress` | ja | Zählt nur zutreffende Aufgaben; als nicht zutreffend markierte Aufgaben zählen als erledigt. |

### ProcessDetail

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `teamId` | `integer` | ja |  |
| `template` | `object` | nein |  |
| `status` | `"OPEN" \| "COMPLETED" \| "CANCELLED"` | ja |  |
| `createdAt` | `string (date-time)` | ja |  |
| `closedAt` | `string (date-time) \| null` | ja | Wann der Prozess abgeschlossen oder abgebrochen wurde. |
| `cancelReason` | `string \| null` | ja | Warum der Prozess abgebrochen wurde; sonst `null`. |
| `createdBy` | `User \| null` | ja |  |
| `assignee` | `User \| null` | ja | Teammitglied, das für den Prozess verantwortlich ist. |
| `dueDate` | `string (date) \| null` | ja | Tag, bis zu dem der Prozess abgeschlossen sein soll. |
| `scheduleId` | `integer \| null` | ja | Die Wiederholung, die den Prozess gestartet hat; `null`, wenn er von Hand gestartet wurde. |
| `progress` | `Progress` | ja | Zählt nur zutreffende Aufgaben; als nicht zutreffend markierte Aufgaben zählen als erledigt. |
| `closedBy` | `User \| null` | ja | Wer den Prozess abgeschlossen oder abgebrochen hat. |
| `templateChanged` | `boolean` | ja | Die Vorlage wurde geändert, seit der Prozess gestartet wurde. Ein Prozess behält die Felder und Aufgaben, mit denen er gestartet wurde; in der Weboberfläche lässt er sich auf den aktuellen Stand der Vorlage bringen. |
| `tasks` | `ProcessTask[]` | ja |  |
| `fields` | `ProcessField[]` | ja |  |
| `signature` | `object` | ja | Unterschriften lassen sich nur in der Weboberfläche leisten; das Bild wird nicht ausgegeben. |

### ProcessTask

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `title` | `string` | ja |  |
| `description` | `string` | ja | Anleitung, mit Zeilenumbrüchen. Kann Links und Befehle in Backticks enthalten, die die Weboberfläche formatiert. |
| `order` | `integer` | ja |  |
| `completed` | `boolean` | ja |  |
| `status` | `"OPEN" \| "COMPLETED" \| "SKIPPED"` | ja | SKIPPED = als nicht zutreffend markiert. |
| `applicable` | `boolean` | ja | `false` bei einer bedingten Aufgabe, deren Bedingung (ein Wert eines Auswahlfelds) nicht erfüllt ist. Solche Aufgaben verhindern nicht, dass der Prozess abgeschlossen wird. |
| `assignee` | `User \| null` | ja | Teammitglied, das sich um die Aufgabe kümmert; bei `null` übernimmt das der Bearbeiter des Prozesses. |
| `dueDate` | `string (date) \| null` | ja | Tag, bis zu dem die Aufgabe erledigt sein soll. |
| `note` | `string \| null` | ja |  |
| `completedAt` | `string (date-time) \| null` | ja | Wann die Aufgabe erledigt oder als nicht zutreffend markiert wurde. |
| `completedBy` | `User \| null` | ja |  |
| `updatedAt` | `string (date-time)` | ja |  |

### ProcessField

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `label` | `string` | ja |  |
| `placeholder` | `string \| null` | ja |  |
| `type` | `"TEXT" \| "NUMBER" \| "DATE" \| "SELECT"` | ja |  |
| `options` | `string[] \| null` | ja | Nur SELECT: die Auswahlmöglichkeiten. |
| `required` | `boolean` | ja | Ob das Feld ausgefüllt sein muss, bevor der Prozess abgeschlossen werden kann. |
| `order` | `integer` | ja |  |
| `value` | `string` | ja | Leer, bis das Feld ausgefüllt ist. |
| `updatedAt` | `string (date-time)` | ja |  |

### ProcessEvent

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `type` | `"STARTED" \| "SCHEDULED" \| "FIELD_CHANGED" \| "FIELD_REMOVED" \| "STEP_COMPLETED" \| "STEP_SKIPPED" \| "STEP_REOPENED" \| "STEP_NOTE_CHANGED" \| "STEP_ASSIGNEE_CHANGED" \| "STEP_DUE_DATE_CHANGED" \| "ASSIGNEE_CHANGED" \| "DUE_DATE_CHANGED" \| "SIGNED" \| "COMPLETED" \| "CANCELLED" \| "REOPENED" \| "TEMPLATE_UPDATED"` | ja |  |
| `createdAt` | `string (date-time)` | ja |  |
| `user` | `User \| null` | ja | Wer es war; `null` bei einer Wiederholung oder wenn es nicht bekannt ist. |
| `targetId` | `integer \| null` | ja | Id der Aufgabe oder des Felds, um das es geht. |
| `targetName` | `string \| null` | ja | Titel der Aufgabe oder Bezeichnung des Felds zu diesem Zeitpunkt. |
| `oldValue` | `string \| null` | ja | Was ein Wert, eine Notiz, ein Bearbeiter (mit Namen) oder eine Fälligkeit vorher war; `null`, wenn es leer war. |
| `newValue` | `string \| null` | ja | Was daraus wurde. Bei SIGNED der Name der unterschreibenden Person, bei CANCELLED der Grund. |

### Schedule

| Feld | Typ | Pflicht | Beschreibung |
| --- | --- | --- | --- |
| `id` | `integer` | ja |  |
| `templateId` | `integer` | ja |  |
| `frequency` | `"DAILY" \| "WEEKLY" \| "MONTHLY" \| "YEARLY"` | ja |  |
| `interval` | `integer` | ja | Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal. — 1–365 |
| `weekday` | `integer \| null` | ja | Nur WEEKLY: 1 (Montag) bis 7 (Sonntag). — 1–7 |
| `dayOfMonth` | `integer \| null` | ja | Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats. — 1–31 |
| `month` | `integer \| null` | ja | Nur YEARLY: 1 (Januar) bis 12. — 1–12 |
| `startDate` | `string (date)` | ja | Erster Tag, an dem die Wiederholung laufen darf; Intervalle zählen ab hier. |
| `active` | `boolean` | ja | Pausierte Wiederholungen starten keine Prozesse. |
| `nextRunOn` | `string (date)` | ja | Tag, an dem der nächste Prozess startet, falls die Wiederholung aktiv ist. |
| `lastRunAt` | `string (date-time) \| null` | ja | Wann die Wiederholung zuletzt einen Prozess gestartet hat. |
| `lastProcess` | `object \| null` | ja | Der zuletzt von der Wiederholung gestartete Prozess. |
| `assignee` | `User \| null` | ja | Bearbeiter der Prozesse, die die Wiederholung startet. |
| `dueAfterDays` | `integer \| null` | ja | Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start. — 0–365 |
| `values` | `object[]` | ja | Was in den gestarteten Prozessen schon ausgefüllt ist; andere Felder starten mit dem Standardwert der Vorlage. |
| `createdBy` | `User \| null` | ja |  |
| `createdAt` | `string (date-time)` | ja |  |
| `updatedAt` | `string (date-time)` | ja |  |
