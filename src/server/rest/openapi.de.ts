/**
 * German texts of the API description in `openapi.ts`. Field names, enum
 * values and error codes stay English: they are part of the API itself.
 */
import { PROJECT_STATUS_MAX } from "~/lib/project-status";
import { SCHEDULES_PER_TEMPLATE_MAX } from "~/lib/validators/limits";
import type { ApiTranslation } from "./localize";

export const API_TRANSLATION_DE: ApiTranslation = {
  title: "tasca REST-API",
  intro: [
    "Teams, Projekte, Projektaufgaben und Prozesse von tasca aus Skripten und anderen Tools lesen und ändern.",
    "",
    "**Authentifizierung.** Erstelle in tasca unter *API-Schlüssel* (Benutzermenü) einen API-Schlüssel und sende ihn bei jeder Anfrage mit, entweder als `Authorization: Bearer <key>` oder als `X-API-Key: <key>`. Ein Schlüssel handelt als der Benutzer, der ihn erstellt hat, mit dessen aktueller Rolle und Teammitgliedschaften: Er kann genau das sehen und ändern, was der Benutzer in der Weboberfläche kann. Schlüssel lassen sich jederzeit widerrufen und funktionieren nicht, solange der Benutzer deaktiviert ist.",
    "",
    "**Rate-Limit.** Jeder API-Schlüssel darf pro Minute nur eine begrenzte Zahl von Anfragen senden, die ein Administrator festlegt. Kurze Spitzen bis zum Limit sind kein Problem; danach füllt sich das Limit im Lauf der Minute gleichmäßig wieder auf. Antworten enthalten `RateLimit-Limit`, `RateLimit-Remaining` und `RateLimit-Reset` (Sekunden, bis das volle Limit wieder verfügbar ist). Oberhalb des Limits schlagen Anfragen mit `429 TOO_MANY_REQUESTS` fehl; warte die in `Retry-After` angegebene Zahl von Sekunden, bevor du die nächste sendest.",
    "",
    "**Anfragen.** Request-Bodies sind JSON (`Content-Type: application/json`). Unbekannte Felder werden abgelehnt, damit Tippfehler nicht unbemerkt bleiben. Ids sind positive Ganzzahlen, Zeitstempel sind ISO 8601 in UTC und Kalendertage (`dueDate`) sind `YYYY-MM-DD`.",
    "",
    '**Antworten.** Erfolgreiche Antworten liefern das Ergebnis in `data` (auch Listen). `DELETE` antwortet mit `204 No Content`. Fehler liefern `{ "error": { "code", "message", "issues"? } }` mit passendem HTTP-Status.',
  ].join("\n"),

  tags: {
    Account: {
      name: "Konto",
      description: "Der Benutzer, dem der API-Schlüssel gehört.",
    },
    Teams: {
      name: "Teams",
      description:
        "Teams, in denen der Benutzer Mitglied ist. Jede andere Ressource gehört zu genau einem Team.",
    },
    Projects: {
      name: "Projekte",
      description:
        "Projekte mit frei formulierten Aufgaben. Aufgaben und Status lassen sich nur ändern, solange das Projekt offen ist.",
    },
    "Project tasks": {
      name: "Projektaufgaben",
      description:
        "Aufgaben eines Projekts. Jede Aufgabe steht in einem der Status des Projekts; sie gilt als erledigt, wenn ihr Status ein Erledigt-Status ist.",
    },
    "Time entries": {
      name: "Zeitbuchungen",
      description:
        "Auf Projektaufgaben gebuchte Zeit. Eine Aufgabe kann beliebig viele Buchungen haben; ihr `trackedMinutes` ist deren Summe. Jedes Teammitglied kann Zeit für sich selbst buchen. Ändern oder löschen können eine Buchung nur ihr Autor oder ein Administrator des Teams, und nur solange das Projekt offen ist.",
    },
    "Project statuses": {
      name: "Projektstatus",
      description: `Die Spalten des Boards eines Projekts, z. B. „Offen“, „In Prüfung“, „Erledigt“. Ein Projekt hat höchstens ${PROJECT_STATUS_MAX} Status und behält immer mindestens einen offenen und einen Erledigt-Status.`,
    },
    Processes: {
      name: "Prozesse",
      description:
        "Vorlagen und die daraus gestarteten Prozesse: Checklisten aus Aufgaben und Feldern, die nacheinander abgearbeitet werden.",
    },
    "Recurring processes": {
      name: "Wiederkehrende Prozesse",
      description: `Wiederholungen, die automatisch einen Prozess aus einer Vorlage starten, z. B. jeden Monat am 1. Nur Administratoren des Teams können sie sehen und ändern. Tage sind Kalendertage in der Zeitzone des Servers; ein fälliger Prozess startet kurz nach Mitternacht. War der Server aus, werden verpasste Tage mit einem einzigen Prozess nachgeholt. Eine Vorlage hat höchstens ${SCHEDULES_PER_TEMPLATE_MAX} Wiederholungen.`,
    },
  },

  pathParameters: {
    teamId: "Id des Teams.",
    projectId: "Id des Projekts.",
    taskId: "Id der Aufgabe.",
    statusId: "Id des Status.",
    timeEntryId: "Id der Zeitbuchung.",
    processId: "Id des Prozesses.",
    templateId: "Id der Vorlage.",
    scheduleId: "Id der Wiederholung.",
  },

  endpoints: {
    getMe: {
      summary: "Aktuellen Benutzer abrufen",
      description:
        "Liefert den Benutzer, dem der API-Schlüssel gehört. Praktisch, um zu prüfen, ob ein Schlüssel funktioniert.",
      response: "Der Benutzer.",
    },
    listTeams: {
      summary: "Eigene Teams auflisten",
      description:
        "Alle Teams, in denen du Mitglied bist, einschließlich deines persönlichen Bereichs.",
      response: "Die Teams.",
    },
    getTeam: {
      summary: "Team abrufen",
      response: "Das Team.",
    },
    listTeamMembers: {
      summary: "Mitglieder eines Teams auflisten",
      description:
        "Verwende die Benutzer-Ids als `assigneeId`, wenn du Projektaufgaben anlegst oder änderst.",
      response: "Die Mitglieder.",
    },
    listProjects: {
      summary: "Projekte eines Teams auflisten",
      description: "Standardmäßig nur offene Projekte, sortiert nach Id.",
      response: "Die Projekte.",
      parameters: {
        includeCompleted: "Auch abgeschlossene Projekte zurückgeben.",
      },
    },
    createProject: {
      summary: "Projekt anlegen",
      description:
        "Das Projekt startet mit den Standardstatus „Offen“, „In Bearbeitung“ und „Erledigt“ (benannt in der Sprache des `Accept-Language`-Headers, Englisch oder Deutsch). Mit einer `templateId` werden die Schritte dieser Prozessvorlage zu den ersten Aufgaben des Projekts; eine deaktivierte Vorlage schlägt mit 409 fehl.",
      response: "Das angelegte Projekt.",
    },
    getProject: {
      summary: "Projekt abrufen",
      description: "Enthält die Status des Projekts.",
      response: "Das Projekt.",
    },
    updateProject: {
      summary: "Projekt abschließen oder wieder öffnen",
      description:
        "Ein Projekt lässt sich nur abschließen, wenn alle seine Aufgaben erledigt sind (sonst 409). Ein abgeschlossenes Projekt ist schreibgeschützt, bis es wieder geöffnet wird.",
      response: "Das geänderte Projekt.",
    },
    listTasks: {
      summary: "Aufgaben eines Projekts auflisten",
      description: "Sortiert nach Id. Die Filter lassen sich kombinieren.",
      response: "Die Aufgaben.",
      parameters: {
        completed: "Nur erledigte (`true`) oder nur offene (`false`) Aufgaben.",
        statusId: "Nur Aufgaben in diesem Status.",
        assigneeId:
          "Nur Aufgaben dieses Bearbeiters, oder `none` für nicht zugewiesene Aufgaben.",
      },
    },
    createTask: {
      summary: "Aufgabe anlegen",
      description:
        "Nur `title` ist Pflicht. Ohne `statusId` startet die Aufgabe im ersten offenen Status des Projekts.",
      response: "Die angelegte Aufgabe.",
    },
    getTask: {
      summary: "Aufgabe abrufen",
      response: "Die Aufgabe.",
    },
    updateTask: {
      summary: "Aufgabe ändern",
      description:
        "Ändert nur die gesendeten Felder. Wird die Aufgabe in einen Erledigt-Status verschoben, ist sie erledigt.",
      response: "Die geänderte Aufgabe.",
    },
    completeTask: {
      summary: "Aufgabe erledigen",
      description:
        "Verschiebt die Aufgabe in den ersten Erledigt-Status des Projekts, wie das Abhaken in der Weboberfläche. Ohne Request-Body.",
      response: "Die geänderte Aufgabe.",
    },
    reopenTask: {
      summary: "Aufgabe wieder öffnen",
      description:
        "Verschiebt die Aufgabe zurück in den ersten offenen Status des Projekts. Ohne Request-Body.",
      response: "Die geänderte Aufgabe.",
    },
    deleteTask: {
      summary: "Aufgabe löschen",
      response: "Die Aufgabe wurde gelöscht.",
    },
    listTimeEntries: {
      summary: "Zeitbuchungen einer Aufgabe auflisten",
      description: "Neuester Tag zuerst.",
      response: "Die Zeitbuchungen.",
    },
    createTimeEntry: {
      summary: "Zeit auf eine Aufgabe buchen",
      description:
        "Bucht Zeit für den Benutzer des Schlüssels. `trackedMinutes` der Aufgabe wächst um `minutes`.",
      response: "Die angelegte Zeitbuchung.",
    },
    updateTimeEntry: {
      summary: "Zeitbuchung ändern",
      description:
        "Ändert nur die gesendeten Felder. Nur der Autor oder ein Administrator des Teams darf eine Buchung ändern (sonst 403).",
      response: "Die geänderte Zeitbuchung.",
    },
    deleteTimeEntry: {
      summary: "Zeitbuchung löschen",
      description:
        "Nur der Autor oder ein Administrator des Teams darf eine Buchung löschen (sonst 403).",
      response: "Die Zeitbuchung wurde gelöscht.",
    },
    listSchedules: {
      summary: "Wiederholungen einer Vorlage auflisten",
      description:
        "Älteste zuerst. Erfordert die Teamrolle ADMINISTRATOR oder OWNER.",
      response: "Die Wiederholungen.",
    },
    createSchedule: {
      summary: "Wiederholung anlegen",
      description:
        "Ist heute einer der Tage der Wiederholung, startet der erste Prozess heute. Deaktivierte Vorlagen bekommen keine neuen Wiederholungen (409); ihre bestehenden Wiederholungen warten, bis die Vorlage wieder aktiviert ist.",
      response: "Die angelegte Wiederholung.",
    },
    getSchedule: {
      summary: "Wiederholung abrufen",
      response: "Die Wiederholung.",
    },
    updateSchedule: {
      summary: "Wiederholung ändern, pausieren oder fortsetzen",
      description: "Ändert nur die gesendeten Felder.",
      response: "Die geänderte Wiederholung.",
    },
    deleteSchedule: {
      summary: "Wiederholung löschen",
      description:
        "Von der Wiederholung gestartete Prozesse bleiben erhalten; ihr `scheduleId` wird `null`.",
      response: "Die Wiederholung wurde gelöscht.",
    },
    listStatuses: {
      summary: "Status eines Projekts auflisten",
      description: "Sortiert wie auf dem Board.",
      response: "Die Status.",
    },
    createStatus: {
      summary: "Status anlegen",
      description: "Der Status wird am Ende des Boards angefügt.",
      response: "Der angelegte Status.",
    },
    updateStatus: {
      summary: "Status ändern",
      description:
        "Ändert nur die gesendeten Felder. Den letzten offenen oder den letzten Erledigt-Status in die jeweils andere Art umzuwandeln, wird mit 409 abgelehnt.",
      response: "Der geänderte Status.",
    },
    deleteStatus: {
      summary: "Status löschen",
      description:
        "Seine Aufgaben wandern in den ersten verbleibenden Status derselben Art (offen oder erledigt). Der letzte offene und der letzte Erledigt-Status lassen sich nicht löschen (409).",
      response: "Der Status wurde gelöscht.",
    },
    listTemplates: {
      summary: "Vorlagen eines Teams auflisten",
      description:
        "Sortiert nach Id, einschließlich deaktivierter Vorlagen (`active` ist false), aus denen sich kein Prozess starten lässt.",
      response: "Die Vorlagen.",
    },
    getTemplate: {
      summary: "Vorlage abrufen",
      description:
        "Enthält ihre Aufgaben und Felder mit deren Ids, z. B. um beim Starten eines Prozesses Startwerte mitzugeben. Erfordert die Teamrolle ADMINISTRATOR oder OWNER.",
      response: "Die Vorlage.",
    },
    listProcesses: {
      summary: "Prozesse eines Teams auflisten",
      description:
        "Standardmäßig nur offene Prozesse, sortiert nach Id. Die Filter lassen sich kombinieren. Seitenweise: Übergib den zurückgegebenen `nextCursor` als `cursor`, um die nächste Seite zu laden. Auf der letzten Seite ist `nextCursor` `null`.",
      response: "Eine Seite mit Prozessen.",
      parameters: {
        includeCompleted:
          "Auch abgeschlossene und abgebrochene Prozesse zurückgeben. Zusammen mit `status` ohne Wirkung.",
        status: "Nur Prozesse mit diesem Status.",
        templateId: "Nur Prozesse, die aus dieser Vorlage gestartet wurden.",
        assigneeId:
          "Nur Prozesse dieses Bearbeiters, oder `none` für Prozesse ohne Bearbeiter.",
        startedFrom:
          "Nur Prozesse, die an diesem Tag oder später gestartet wurden (YYYY-MM-DD, in der Zeitzone des Servers).",
        startedTo:
          "Nur Prozesse, die an diesem Tag oder früher gestartet wurden (YYYY-MM-DD, in der Zeitzone des Servers).",
        query:
          "Nur Prozesse, in denen jedes Wort vorkommt: im Namen der Vorlage, in einem Feldwert oder im Namen des Bearbeiters oder der Person, die den Prozess gestartet hat.",
        limit: "Seitengröße.",
        cursor: "`nextCursor` der vorherigen Seite.",
      },
    },
    createProcess: {
      summary: "Prozess starten",
      description:
        "Legt einen Prozess aus einer Vorlage des Teams an, mit allen Aufgaben offen. Ein Feld startet mit seinem Wert in `values`, sonst mit dem Standardwert der Vorlage, sonst leer. Ist die Vorlage deaktiviert, schlägt das mit 409 fehl.",
      response: "Der gestartete Prozess.",
    },
    getProcess: {
      summary: "Prozess abrufen",
      description:
        "Enthält seine Aufgaben und Felder in der Reihenfolge der Vorlage.",
      response: "Der Prozess.",
    },
    updateProcess: {
      summary: "Prozess ändern, abschließen, abbrechen oder wieder öffnen",
      description:
        "Ein Prozess lässt sich nur abschließen, wenn jede zutreffende Aufgabe erledigt oder als nicht zutreffend markiert ist, alle Pflichtfelder ausgefüllt sind und eine nötige Unterschrift geleistet ist (sonst 409). Ein offener Prozess lässt sich auch abbrechen, mit einem `cancelReason`. Ein abgeschlossener oder abgebrochener Prozess ist schreibgeschützt, bis er wieder geöffnet wird.",
      response: "Der geänderte Prozess.",
    },
    listProcessHistory: {
      summary: "Verlauf eines Prozesses auflisten",
      description:
        "Neueste Einträge zuerst und seitenweise wie die Liste der Prozesse: wer den Prozess gestartet, abgeschlossen, abgebrochen oder unterschrieben hat und wer welchen Wert, welche Aufgabe, welchen Bearbeiter oder welche Fälligkeit geändert hat. Änderungen desselben Werts durch denselben Benutzer innerhalb weniger Minuten sind ein Eintrag.",
      response: "Eine Seite mit Einträgen.",
      parameters: {
        limit: "Seitengröße.",
        cursor: "`nextCursor` der vorherigen Seite.",
      },
    },
    updateProcessTask: {
      summary: "Prozessaufgabe ändern",
      description:
        "Erledigt eine Aufgabe oder öffnet sie wieder, markiert sie als nicht zutreffend oder ändert ihre Notiz, ihren Bearbeiter oder ihre Fälligkeit.",
      response: "Die geänderte Aufgabe.",
      parameters: { taskId: "Id der Prozessaufgabe." },
    },
    updateProcessField: {
      summary: "Prozessfeld ausfüllen",
      description:
        "Der Wert wird als Text gespeichert: Zahlen als Ziffern, DATE-Felder als YYYY-MM-DD und SELECT-Felder als eine ihrer `options`. Ein leerer Text leert das Feld.",
      response: "Das geänderte Feld.",
      parameters: { fieldId: "Id des Prozessfelds." },
    },
  },

  schemas: {
    User: { description: "Öffentliches Profil eines Benutzers." },
    Template: {
      properties: {
        active:
          "Deaktivierte Vorlagen (false) starten keine neuen Prozesse, Wiederholungen oder Projekte; ihre bestehenden Prozesse bleiben erhalten.",
      },
    },
    TemplateTask: {
      properties: {
        description:
          "Anleitung, mit Zeilenumbrüchen. Kann Links und Befehle in Backticks enthalten, die die Weboberfläche formatiert.",
        condition:
          "Die Aufgabe trifft nur zu, solange das SELECT-Feld `fieldId` einen der `values` hat; `null`, wenn sie immer zutrifft.",
        assignee: "Wer sich in neuen Prozessen um die Aufgabe kümmert.",
        dueAfterDays:
          "Fälligkeit der Aufgabe in neuen Prozessen, in Tagen nach deren Start.",
      },
    },
    TemplateField: {
      properties: {
        options: "Nur SELECT: die Auswahlmöglichkeiten.",
        required:
          "Ob das Feld ausgefüllt sein muss, bevor ein Prozess abgeschlossen werden kann.",
        defaultValue: "Wert, mit dem das Feld in neuen Prozessen startet.",
      },
    },
    Me: { properties: { role: "Globale Rolle." } },
    Team: {
      properties: {
        personal: "Persönlicher Bereich eines einzelnen Benutzers.",
        role: "Deine Rolle im Team.",
      },
    },
    ProjectDetail: { properties: { statuses: "Sortiert wie auf dem Board." } },
    Status: {
      properties: { done: "Aufgaben in diesem Status gelten als erledigt." },
    },
    Task: {
      properties: {
        completed: "Ob der Status der Aufgabe ein Erledigt-Status ist.",
        trackedMinutes: "Summe der Zeitbuchungen der Aufgabe, in Minuten.",
      },
    },
    TimeEntry: {
      properties: {
        user: "Wer die Zeit aufgewendet hat.",
        date: "Tag, an dem gearbeitet wurde.",
      },
    },
    CreateTimeEntry: {
      properties: {
        minutes: "Dauer in ganzen Minuten, höchstens ein Tag.",
        date: "Tag, an dem gearbeitet wurde, YYYY-MM-DD.",
      },
    },
    UpdateTimeEntry: {
      description:
        "Nur die gesendeten Felder ändern sich. `null` leert die Notiz.",
    },
    Process: {
      properties: {
        closedAt: "Wann der Prozess abgeschlossen oder abgebrochen wurde.",
        cancelReason: "Warum der Prozess abgebrochen wurde; sonst `null`.",
        scheduleId:
          "Die Wiederholung, die den Prozess gestartet hat; `null`, wenn er von Hand gestartet wurde.",
        assignee: "Teammitglied, das für den Prozess verantwortlich ist.",
        dueDate: "Tag, bis zu dem der Prozess abgeschlossen sein soll.",
        progress:
          "Zählt nur zutreffende Aufgaben; als nicht zutreffend markierte Aufgaben zählen als erledigt.",
      },
    },
    Schedule: {
      properties: {
        interval:
          "Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal.",
        weekday: "Nur WEEKLY: 1 (Montag) bis 7 (Sonntag).",
        dayOfMonth:
          "Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats.",
        month: "Nur YEARLY: 1 (Januar) bis 12.",
        startDate:
          "Erster Tag, an dem die Wiederholung laufen darf; Intervalle zählen ab hier.",
        active: "Pausierte Wiederholungen starten keine Prozesse.",
        nextRunOn:
          "Tag, an dem der nächste Prozess startet, falls die Wiederholung aktiv ist.",
        lastRunAt: "Wann die Wiederholung zuletzt einen Prozess gestartet hat.",
        lastProcess: "Der zuletzt von der Wiederholung gestartete Prozess.",
        assignee: "Bearbeiter der Prozesse, die die Wiederholung startet.",
        dueAfterDays:
          "Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start.",
        values:
          "Was in den gestarteten Prozessen schon ausgefüllt ist; andere Felder starten mit dem Standardwert der Vorlage.",
      },
    },
    CreateSchedule: {
      description:
        "`weekday` ist für WEEKLY nötig, `dayOfMonth` für MONTHLY, `month` und `dayOfMonth` für YEARLY. Felder, die die Häufigkeit nicht nutzt, werden ignoriert.",
      properties: {
        interval:
          "Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal.",
        weekday: "Nur WEEKLY: 1 (Montag) bis 7 (Sonntag).",
        dayOfMonth:
          "Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats.",
        month: "Nur YEARLY: 1 (Januar) bis 12.",
        startDate:
          "Erster Tag, an dem die Wiederholung laufen darf, YYYY-MM-DD. Standard ist heute.",
        active: "`false` legt die Wiederholung pausiert an.",
        assigneeId:
          "Ein Mitglied des Teams der Vorlage; Bearbeiter der Prozesse, die die Wiederholung startet.",
        dueAfterDays:
          "Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start.",
        values:
          "Was in den gestarteten Prozessen schon ausgefüllt ist, nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`), z. B. immer derselbe Server. Andere Felder starten mit dem Standardwert der Vorlage. Ersetzt alle Werte; eine leere Liste entfernt sie.",
      },
    },
    UpdateSchedule: {
      description:
        "Nur die gesendeten Felder ändern sich; die Regel muss danach vollständig sein (z. B. braucht ein Wechsel zu WEEKLY einen `weekday`). Eine geänderte Regel setzt `nextRunOn` auf ihren nächsten Tag ab heute. Fortsetzen (`active: true`) holt die pausierten Tage nicht nach.",
      properties: {
        interval:
          "Alle wie viele Tage, Wochen, Monate oder Jahre, z. B. 3 mit MONTHLY = jedes Quartal.",
        weekday: "Nur WEEKLY: 1 (Montag) bis 7 (Sonntag).",
        dayOfMonth:
          "Nur MONTHLY und YEARLY. In kürzeren Monaten der letzte Tag des Monats.",
        month: "Nur YEARLY: 1 (Januar) bis 12.",
        assigneeId:
          "Ein Mitglied des Teams der Vorlage; Bearbeiter der Prozesse, die die Wiederholung startet.",
        dueAfterDays:
          "Fälligkeit der Prozesse, die die Wiederholung startet, in Tagen nach ihrem Start.",
        values:
          "Was in den gestarteten Prozessen schon ausgefüllt ist, nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`), z. B. immer derselbe Server. Andere Felder starten mit dem Standardwert der Vorlage. Ersetzt alle Werte; eine leere Liste entfernt sie.",
      },
    },
    ProcessDetail: {
      properties: {
        closedBy: "Wer den Prozess abgeschlossen oder abgebrochen hat.",
        signature:
          "Unterschriften lassen sich nur in der Weboberfläche leisten; das Bild wird nicht ausgegeben.",
        signerName: "Name, den die unterschreibende Person angegeben hat.",
        signedBy: "Benutzer, dessen Konto zum Unterschreiben verwendet wurde.",
        changedAfterSigning:
          "Wann nach der Unterschrift zuletzt ein Feldwert geändert wurde; `null`, wenn keiner geändert wurde.",
        templateChanged:
          "Die Vorlage wurde geändert, seit der Prozess gestartet wurde. Ein Prozess behält die Felder und Aufgaben, mit denen er gestartet wurde; in der Weboberfläche lässt er sich auf den aktuellen Stand der Vorlage bringen.",
      },
    },
    ProcessTask: {
      properties: {
        description:
          "Anleitung, mit Zeilenumbrüchen. Kann Links und Befehle in Backticks enthalten, die die Weboberfläche formatiert.",
        assignee:
          "Teammitglied, das sich um die Aufgabe kümmert; bei `null` übernimmt das der Bearbeiter des Prozesses.",
        dueDate: "Tag, bis zu dem die Aufgabe erledigt sein soll.",
        status: "SKIPPED = als nicht zutreffend markiert.",
        applicable:
          "`false` bei einer bedingten Aufgabe, deren Bedingung (ein Wert eines Auswahlfelds) nicht erfüllt ist. Solche Aufgaben verhindern nicht, dass der Prozess abgeschlossen wird.",
        completedAt:
          "Wann die Aufgabe erledigt oder als nicht zutreffend markiert wurde.",
      },
    },
    ProcessField: {
      properties: {
        value: "Leer, bis das Feld ausgefüllt ist.",
        options: "Nur SELECT: die Auswahlmöglichkeiten.",
        required:
          "Ob das Feld ausgefüllt sein muss, bevor der Prozess abgeschlossen werden kann.",
      },
    },
    ProcessEvent: {
      properties: {
        user: "Wer es war; `null` bei einer Wiederholung oder wenn es nicht bekannt ist.",
        targetId: "Id der Aufgabe oder des Felds, um das es geht.",
        targetName:
          "Titel der Aufgabe oder Bezeichnung des Felds zu diesem Zeitpunkt.",
        oldValue:
          "Was ein Wert, eine Notiz, ein Bearbeiter (mit Namen) oder eine Fälligkeit vorher war; `null`, wenn es leer war.",
        newValue:
          "Was daraus wurde. Bei SIGNED der Name der unterschreibenden Person, bei CANCELLED der Grund.",
      },
    },
    CreateTask: {
      properties: {
        description: "Mehrzeiliger Text; Zeilenumbrüche bleiben erhalten.",
        statusId:
          "Ein Status des Projekts. Standard ist der erste offene Status.",
        assigneeId: "Ein Mitglied des Teams, zu dem das Projekt gehört.",
        dueDate: "Kalendertag, YYYY-MM-DD.",
      },
    },
    UpdateTask: {
      description:
        "Nur die gesendeten Felder ändern sich. `null` leert Beschreibung, Bearbeiter oder Fälligkeitsdatum.",
    },
    UpdateStatus: {
      properties: {
        done: "Eine Änderung ändert auch `completed` der Aufgaben in diesem Status.",
      },
    },
    CreateProject: {
      properties: {
        templateId:
          "Eine Prozessvorlage desselben Teams. Ihre Schritte werden zu offenen Aufgaben des Projekts.",
      },
    },
    CreateProcess: {
      properties: {
        templateId: "Eine Vorlage desselben Teams.",
        assigneeId: "Ein Mitglied des Teams.",
        dueDate: "Kalendertag, YYYY-MM-DD.",
        values:
          "Startwerte nach Vorlagenfeld (Ids wie in `GET /templates/{templateId}`). Andere Felder starten mit dem Standardwert der Vorlage.",
      },
    },
    UpdateProcess: {
      description:
        "Nur die gesendeten Felder ändern sich. Bearbeiter und Fälligkeitsdatum lassen sich nur ändern, solange der Prozess offen ist (oder zusammen mit `status: OPEN`). Scheitert eine der Änderungen, wird keine gespeichert.",
      properties: {
        cancelReason:
          "Warum der Prozess abgebrochen wird. Pflicht mit `status: CANCELLED`, sonst nicht erlaubt.",
        assigneeId: "Ein Mitglied des Teams; `null` entfernt den Bearbeiter.",
        dueDate: "Kalendertag, YYYY-MM-DD; `null` entfernt ihn.",
      },
    },
    UpdateProcessTask: {
      description:
        "Nur die gesendeten Felder ändern sich. Sende `completed` oder `status`, nicht beides.",
      properties: {
        completed: "`true` erledigt die Aufgabe, `false` öffnet sie wieder.",
        status: "SKIPPED markiert die Aufgabe als nicht zutreffend.",
        note: "`null` oder ein leerer Text entfernt die Notiz.",
        assigneeId: "Ein Mitglied des Teams; `null` entfernt den Bearbeiter.",
        dueDate: "Kalendertag, YYYY-MM-DD; `null` entfernt ihn.",
      },
    },
    Error: {
      properties: {
        issues: "Nur bei VALIDATION_ERROR.",
        path: 'z. B. "body.title" oder "query.limit"',
      },
    },
  },

  errors: {
    VALIDATION_ERROR:
      "Ein Feld, ein Query-Parameter oder der Body ist ungültig. `issues` listet jedes Problem mit seinem Pfad auf.",
    "INVALID_JSON / BAD_REQUEST":
      "Der Body ist kein gültiges JSON, oder ein referenziertes Objekt (Status, Bearbeiter, …) ist für diese Ressource nicht gültig.",
    UNAUTHORIZED:
      "Es wurde kein API-Schlüssel gesendet, oder er ist unbekannt, widerrufen oder abgelaufen.",
    FORBIDDEN:
      "Du bist kein Mitglied des Teams, zu dem die Ressource gehört, oder deine Teamrolle reicht nicht aus.",
    NOT_FOUND: "Der Endpunkt oder die Ressource existiert nicht.",
    METHOD_NOT_ALLOWED:
      "Den Endpunkt gibt es, aber nicht mit dieser Methode; siehe den `Allow`-Header.",
    CONFLICT:
      "Der Zustand der Ressource erlaubt die Änderung nicht, z. B. ist das Projekt abgeschlossen oder es sind noch nicht alle Aufgaben erledigt.",
    UNSUPPORTED_MEDIA_TYPE:
      "Es wurde ein Body ohne `Content-Type: application/json` gesendet.",
    TOO_MANY_REQUESTS:
      "Der API-Schlüssel hat mehr Anfragen gesendet, als das Rate-Limit erlaubt; siehe den `Retry-After`-Header.",
  },

  errorResponses: {
    400: "Ungültige Anfrage (VALIDATION_ERROR, INVALID_JSON oder BAD_REQUEST).",
    401: "Fehlender, ungültiger oder abgelaufener API-Schlüssel.",
    403: "Für deine Teamrolle nicht erlaubt.",
    404: "Die Ressource existiert nicht.",
    409: "Der Zustand der Ressource erlaubt die Änderung nicht.",
    429: "Rate-Limit überschritten; siehe den `Retry-After`-Header.",
  },

  examples: {
    "Workplace and infrastructure": "Arbeitsplatz und Infrastruktur",
    "Office move": "Büroumzug",
    "Move to the new building in March.": "Umzug ins neue Gebäude im März.",
    "Order moving boxes": "Umzugskartons bestellen",
    "60 boxes, delivered to the 2nd floor.":
      "60 Kartons, Lieferung in den 2. Stock.",
    "Compared offers from three suppliers.":
      "Angebote von drei Anbietern verglichen.",
    Open: "Offen",
    "In progress": "In Bearbeitung",
    Done: "Erledigt",
    "In review": "In Prüfung",
    Review: "Prüfung",
    "Laptop setup": "Laptop einrichten",
    "Prepare a laptop for a new colleague.":
      "Einen Laptop für neue Kolleginnen und Kollegen vorbereiten.",
    "Install operating system": "Betriebssystem installieren",
    "Use the current company image.": "Das aktuelle Firmen-Image verwenden.",
    "Join the domain": "In die Domäne aufnehmen",
    "Serial number": "Seriennummer",
    "e.g. 5CG1234XYZ": "z. B. 5CG1234XYZ",
    "Image 2026-11": "Image 2026-11",
  },
};
