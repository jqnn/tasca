/**
 * Sample data of a demo instance. Every text is given in English and German;
 * `DEMO_LOCALE` picks the language when the data is seeded.
 *
 * Pure data, no imports with side effects.
 */
import type { FieldType, TeamRole } from "@prisma/client";

/** `[english, german]` */
export type DemoText = readonly [en: string, de: string];

export type DemoUserKey = "admin" | "demo" | "anna" | "james" | "sara";

export type DemoUser = {
  key: DemoUserKey;
  userName: string;
  displayName: DemoText;
};

export type DemoTemplate = {
  key: string;
  name: DemoText;
  description: DemoText;
  needsSignature?: boolean;
  fields: {
    label: DemoText;
    placeHolder?: DemoText;
    type?: FieldType;
    /** SELECT fields only. */
    options?: DemoText[];
    /** May be empty when a process is completed. */
    optional?: boolean;
    /** What new processes start with. */
    defaultValue?: DemoText;
  }[];
  tasks: {
    task: DemoText;
    description: DemoText;
    /** Only applies if field number `field` (0-based) holds one of `values`. */
    condition?: { field: number; values: DemoText[] };
    /** Who takes care of the step, and until when, in days after the start. */
    assignee?: DemoUserKey;
    dueAfterDays?: number;
  }[];
  schedules?: DemoSchedule[];
};

/** Starts a process every month, on the same day as the last time. */
export type DemoSchedule = {
  createdBy: DemoUserKey;
  /** At most 27, so the next process is still to come. */
  lastRunDaysAgo: number;
  assignee?: DemoUserKey;
  dueAfterDays?: number;
  /** Fixed value per template field; an empty string for none. */
  values: DemoValue[];
};

/** A field value: text, or for DATE fields a day relative to the seed run. */
export type DemoValue = DemoText | string | { inDays: number };

export type DemoProcess = {
  template: string;
  createdBy: DemoUserKey;
  /** Days before the seed run the process was started. */
  startedDaysAgo: number;
  /** Set if schedule number `schedule` (0-based) of the template started it. */
  schedule?: number;
  /** One value per template field; an empty string leaves the field open. */
  values: DemoValue[];
  /** Number of leading tasks that are ticked off, as far as they apply. */
  done: number;
  /** Set for completed processes: days before the seed run it was closed. */
  closedDaysAgo?: number;
  /** Who signed, for completed processes that need a signature. */
  signedBy?: DemoText;
  /** Set for cancelled processes. */
  cancelled?: { daysAgo: number; by: DemoUserKey; reason: DemoText };
  assignee?: DemoUserKey;
  /** Due date relative to the seed run (negative: overdue). */
  dueInDays?: number;
  /** Values that were different before, for the history. */
  corrections?: (
    | { by: DemoUserKey; field: number; from: DemoValue }
    | { by: DemoUserKey; dueInDays: number }
  )[];
  /** Notes on steps, by the number of the step (0-based). */
  notes?: { step: number; note: DemoText }[];
};

export type DemoProject = {
  name: DemoText;
  description: DemoText;
  createdBy: DemoUserKey;
  completed?: boolean;
  tasks: {
    task: DemoText;
    description?: DemoText;
    editor?: DemoUserKey;
    done?: boolean;
    /** Puts an open task into the "In progress" status. */
    inProgress?: boolean;
    /** Due date relative to the seed run (negative: overdue). */
    dueInDays?: number;
  }[];
};

export type DemoTeam = {
  name: DemoText;
  description: DemoText;
  owner: DemoUserKey;
  members: { user: DemoUserKey; role: TeamRole }[];
  invites?: DemoUserKey[];
  templates?: DemoTemplate[];
  processes?: DemoProcess[];
  projects?: DemoProject[];
};

export const DEMO_USERS: readonly DemoUser[] = [
  {
    key: "admin",
    userName: "admin",
    displayName: ["Administrator", "Administrator"],
  },
  {
    key: "demo",
    userName: "demo",
    displayName: ["Demo User", "Demo-Benutzer"],
  },
  {
    key: "anna",
    userName: "a.weber",
    displayName: ["Anna Weber", "Anna Weber"],
  },
  {
    key: "james",
    userName: "j.carter",
    displayName: ["James Carter", "Jonas Becker"],
  },
  {
    key: "sara",
    userName: "s.patel",
    displayName: ["Sara Patel", "Sara Klein"],
  },
];

/** Personal space of the demo user. */
export const DEMO_PERSONAL_TEMPLATES: readonly DemoTemplate[] = [
  {
    key: "weekly-review",
    name: ["Weekly review", "Wochenrückblick"],
    description: [
      "A short checklist to close the week.",
      "Kurze Checkliste zum Wochenabschluss.",
    ],
    fields: [{ label: ["Calendar week", "Kalenderwoche"], type: "NUMBER" }],
    tasks: [
      {
        task: ["Clear the inbox", "Posteingang leeren"],
        description: [
          "Answer, delegate or archive every open mail.",
          "Jede offene Mail beantworten, delegieren oder archivieren.",
        ],
      },
      {
        task: ["Update open tickets", "Offene Tickets aktualisieren"],
        description: [
          "Add a status note to every ticket assigned to you.",
          "Jedem eigenen Ticket einen Statusvermerk hinzufügen.",
        ],
      },
      {
        task: ["Plan next week", "Nächste Woche planen"],
        description: [
          "Block time for the three most important topics.",
          "Zeit für die drei wichtigsten Themen blocken.",
        ],
      },
    ],
  },
];

export const DEMO_PERSONAL_PROCESSES: readonly DemoProcess[] = [
  {
    template: "weekly-review",
    createdBy: "demo",
    startedDaysAgo: 0,
    values: ["50"],
    done: 1,
  },
];

const workstation: DemoTemplate = {
  key: "workstation",
  name: ["Set up workstation", "Arbeitsplatz-PC einrichten"],
  description: [
    "Standard setup of a new or reinstalled office PC, including handover to the employee.",
    "Standardeinrichtung eines neuen oder neu aufgesetzten Büro-PCs inklusive Übergabe.",
  ],
  needsSignature: true,
  fields: [
    {
      label: ["Asset tag", "Inventarnummer"],
      placeHolder: ["e.g. PC-0142", "z. B. PC-0142"],
    },
    {
      label: ["Employee", "Mitarbeiter/in"],
      placeHolder: ["First and last name", "Vor- und Nachname"],
    },
    {
      label: ["Ticket number", "Ticketnummer"],
      type: "NUMBER",
      optional: true,
    },
    {
      label: ["Device type", "Gerätetyp"],
      type: "SELECT",
      options: [
        ["Desktop", "Desktop"],
        ["Laptop", "Laptop"],
      ],
      defaultValue: ["Laptop", "Laptop"],
    },
  ],
  tasks: [
    {
      task: ["Check hardware for damage", "Hardware auf Schäden prüfen"],
      description: [
        "Check case, display and cables; note the serial number.",
        "Gehäuse, Display und Kabel prüfen; Seriennummer notieren.",
      ],
    },
    {
      task: ["Roll out Windows image", "Windows-Image ausrollen"],
      description: [
        "Boot via PXE and install the current standard image. All settings are in the [image guide](https://wiki.example.com/windows-image).",
        "Per PXE booten und das aktuelle Standard-Image installieren. Alle Einstellungen stehen in der [Image-Anleitung](https://wiki.example.com/windows-image).",
      ],
    },
    {
      task: ["Join device to domain", "Gerät in Domäne aufnehmen"],
      description: [
        "Join the device:\n`Add-Computer -DomainName corp.example.com -Restart`\nThen move it to the correct OU.",
        "Gerät aufnehmen:\n`Add-Computer -DomainName corp.example.com -Restart`\nDanach in die richtige OU verschieben.",
      ],
    },
    {
      task: ["Enable disk encryption", "Festplattenverschlüsselung aktivieren"],
      description: [
        "Enable BitLocker:\n`manage-bde -on C: -RecoveryPassword`\nCheck that the recovery key is stored in the directory.",
        "BitLocker aktivieren:\n`manage-bde -on C: -RecoveryPassword`\nPrüfen, ob der Wiederherstellungsschlüssel im Verzeichnis liegt.",
      ],
      condition: { field: 3, values: [["Laptop", "Laptop"]] },
    },
    {
      task: ["Install standard software", "Standardsoftware installieren"],
      description: [
        "Office, browser, PDF reader and VPN client.",
        "Office, Browser, PDF-Reader und VPN-Client.",
      ],
    },
    {
      task: ["Set up printer", "Drucker einrichten"],
      description: [
        "Connect the floor printer and print a test page.",
        "Etagendrucker verbinden und Testseite drucken.",
      ],
    },
    {
      task: ["Hand over to employee", "Übergabe an Mitarbeiter/in"],
      description: [
        "Explain the first login and have the handover signed.",
        "Erste Anmeldung erklären und Übergabe unterschreiben lassen.",
      ],
    },
  ],
};

const onboarding: DemoTemplate = {
  key: "onboarding",
  name: ["Employee onboarding", "Onboarding neuer Mitarbeiter"],
  description: [
    "Everything IT has to prepare before a new colleague's first day.",
    "Alles, was die IT vor dem ersten Arbeitstag vorbereiten muss.",
  ],
  fields: [
    { label: ["Name", "Name"] },
    { label: ["Department", "Abteilung"] },
    { label: ["First working day", "Erster Arbeitstag"], type: "DATE" },
  ],
  tasks: [
    {
      task: ["Create user account", "Benutzerkonto anlegen"],
      description: [
        "Create the account and add it to the department groups.",
        "Konto anlegen und den Abteilungsgruppen hinzufügen.",
      ],
      assignee: "james",
      dueAfterDays: 1,
    },
    {
      task: ["Set up mailbox", "Postfach einrichten"],
      description: [
        "Create the mailbox and the shared calendars.",
        "Postfach und freigegebene Kalender einrichten.",
      ],
      assignee: "james",
      dueAfterDays: 1,
    },
    {
      task: ["Assign licenses", "Lizenzen zuweisen"],
      description: [
        "Office and department-specific licenses. What each department gets is in the [license list](https://wiki.example.com/licenses).",
        "Office- und abteilungsspezifische Lizenzen. Was welche Abteilung bekommt, steht in der [Lizenzliste](https://wiki.example.com/lizenzen).",
      ],
      assignee: "demo",
      dueAfterDays: 3,
    },
    {
      task: ["Order phone", "Telefon bestellen"],
      description: [
        "Order a desk phone or mobile, depending on the role.",
        "Je nach Rolle Tisch- oder Mobiltelefon bestellen.",
      ],
      assignee: "demo",
      dueAfterDays: 2,
    },
    {
      task: ["Prepare desk and keys", "Arbeitsplatz und Schlüssel vorbereiten"],
      description: [
        "Desk, chair and locker; have the key issued by facility management.",
        "Schreibtisch, Stuhl und Schließfach; Schlüssel von der Haustechnik ausgeben lassen.",
      ],
      assignee: "anna",
      dueAfterDays: 5,
    },
    {
      task: ["Prepare welcome package", "Willkommenspaket vorbereiten"],
      description: [
        "Credentials letter, IT guidelines and headset.",
        "Zugangsdaten-Brief, IT-Richtlinien und Headset.",
      ],
    },
  ],
};

const maintenance: DemoTemplate = {
  key: "maintenance",
  name: ["Monthly server maintenance", "Monatliche Serverwartung"],
  description: [
    "Recurring patch day for all production servers.",
    "Wiederkehrender Patchday für alle Produktivserver.",
  ],
  fields: [
    { label: ["Server", "Server"], placeHolder: ["Host name", "Hostname"] },
    {
      label: ["Maintenance window", "Wartungsfenster"],
      placeHolder: ["e.g. Sat 06:00–08:00", "z. B. Sa 06:00–08:00"],
      defaultValue: ["Sat 06:00–08:00", "Sa 06:00–08:00"],
    },
    { label: ["Remarks", "Bemerkungen"], optional: true },
  ],
  schedules: [
    {
      createdBy: "admin",
      lastRunDaysAgo: 2,
      dueAfterDays: 1,
      values: ["SRV-FILE01", "", ""],
    },
    {
      createdBy: "admin",
      lastRunDaysAgo: 20,
      assignee: "james",
      dueAfterDays: 3,
      values: ["SRV-DC01", ["Sun 05:00–06:00", "So 05:00–06:00"], ""],
    },
  ],
  tasks: [
    {
      task: ["Check last backup", "Letzte Sicherung prüfen"],
      description: [
        "The last full backup must be successful and not older than 24 h:\n`Get-WBSummary | Format-List LastSuccessfulBackupTime`",
        "Die letzte Vollsicherung muss erfolgreich und höchstens 24 h alt sein:\n`Get-WBSummary | Format-List LastSuccessfulBackupTime`",
      ],
    },
    {
      task: ["Create snapshot", "Snapshot erstellen"],
      description: [
        "Create a VM snapshot before installing updates.",
        "Vor den Updates einen VM-Snapshot erstellen.",
      ],
    },
    {
      task: ["Install updates", "Updates installieren"],
      description: [
        "Install all approved security and quality updates. What is approved is in the [patch calendar](https://wiki.example.com/patchday).",
        "Alle freigegebenen Sicherheits- und Qualitätsupdates installieren. Was freigegeben ist, steht im [Patchkalender](https://wiki.example.com/patchday).",
      ],
    },
    {
      task: ["Reboot server", "Server neu starten"],
      description: [
        "Reboot, then check that all services are up again:\n```\nGet-Service |\n  Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }\n```\nThe list has to be empty.",
        "Neu starten, dann prüfen, ob alle Dienste wieder laufen:\n```\nGet-Service |\n  Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }\n```\nDie Liste muss leer sein.",
      ],
    },
    {
      task: ["Check event logs", "Ereignisprotokolle prüfen"],
      description: [
        "Look for new errors since the reboot.",
        "Auf neue Fehler seit dem Neustart prüfen.",
      ],
    },
    {
      task: ["Delete snapshot", "Snapshot löschen"],
      description: [
        "Remove the snapshot once everything works.",
        "Snapshot entfernen, sobald alles funktioniert.",
      ],
    },
  ],
};

const offboarding: DemoTemplate = {
  key: "offboarding",
  name: ["Employee offboarding", "Offboarding"],
  description: [
    "Revoke access and collect hardware when someone leaves.",
    "Zugänge entziehen und Hardware einsammeln, wenn jemand geht.",
  ],
  fields: [
    { label: ["Name", "Name"] },
    { label: ["Last working day", "Letzter Arbeitstag"] },
  ],
  tasks: [
    {
      task: ["Disable user account", "Benutzerkonto deaktivieren"],
      description: [
        "Disable the account at the end of the last working day.",
        "Konto am Ende des letzten Arbeitstags deaktivieren.",
      ],
    },
    {
      task: ["Forward mailbox", "Postfach weiterleiten"],
      description: [
        "Set up the forwarding and the out-of-office reply.",
        "Weiterleitung und Abwesenheitsnotiz einrichten.",
      ],
    },
    {
      task: ["Collect hardware", "Hardware einsammeln"],
      description: [
        "Laptop, phone, badge and tokens.",
        "Laptop, Telefon, Ausweis und Token.",
      ],
    },
  ],
};

const fireSafety: DemoTemplate = {
  key: "fire-safety",
  name: ["Fire safety inspection", "Brandschutzbegehung"],
  description: [
    "Quarterly walk-through per building.",
    "Quartalsweise Begehung je Gebäude.",
  ],
  fields: [
    { label: ["Building", "Gebäude"] },
    { label: ["Inspector", "Prüfer/in"] },
  ],
  tasks: [
    {
      task: ["Check escape routes", "Fluchtwege prüfen"],
      description: [
        "Escape routes must be free and signs must be lit.",
        "Fluchtwege frei, Beschilderung beleuchtet.",
      ],
    },
    {
      task: ["Check fire extinguishers", "Feuerlöscher prüfen"],
      description: [
        "Seal intact and inspection date not exceeded.",
        "Plombe intakt, Prüfdatum nicht überschritten.",
      ],
    },
    {
      task: ["Check fire doors", "Brandschutztüren prüfen"],
      description: [
        "Doors close on their own and are not wedged open.",
        "Türen schließen selbstständig und sind nicht verkeilt.",
      ],
    },
    {
      task: ["Write report", "Protokoll schreiben"],
      description: [
        "Document all defects with photos.",
        "Alle Mängel mit Fotos dokumentieren.",
      ],
    },
  ],
};

export const DEMO_TEAMS: readonly DemoTeam[] = [
  {
    name: ["IT Service Desk", "IT-Servicedesk"],
    description: [
      "First-level support, workstations and server operations.",
      "First-Level-Support, Arbeitsplätze und Serverbetrieb.",
    ],
    owner: "admin",
    members: [
      { user: "demo", role: "ADMINISTRATOR" },
      { user: "james", role: "MEMBER" },
      { user: "anna", role: "MEMBER" },
    ],
    templates: [workstation, onboarding, maintenance, offboarding],
    processes: [
      {
        template: "workstation",
        createdBy: "demo",
        startedDaysAgo: 1,
        values: [
          "PC-0142",
          ["Lena Fischer", "Lena Fischer"],
          "4711",
          ["Laptop", "Laptop"],
        ],
        done: 3,
        assignee: "demo",
        dueInDays: 2,
        corrections: [
          { by: "demo", field: 1, from: ["Lena Fisher", "Lena Fischr"] },
          { by: "admin", dueInDays: 1 },
        ],
        notes: [
          {
            step: 0,
            note: [
              "Scratch on the lid, photographed.",
              "Kratzer am Deckel, fotografiert.",
            ],
          },
        ],
      },
      {
        template: "workstation",
        createdBy: "james",
        startedDaysAgo: 4,
        values: ["PC-0143", "", "", ["Laptop", "Laptop"]],
        done: 0,
        assignee: "james",
        dueInDays: -1,
      },
      {
        template: "workstation",
        createdBy: "james",
        startedDaysAgo: 6,
        values: [
          "PC-0139",
          ["Maria Lopez", "Maria Schulz"],
          "4702",
          ["Desktop", "Desktop"],
        ],
        done: 1,
        assignee: "james",
        cancelled: {
          daysAgo: 5,
          by: "james",
          reason: [
            "The power supply is defective, the device goes back to the dealer.",
            "Das Netzteil ist defekt, das Gerät geht zurück an den Händler.",
          ],
        },
      },
      {
        template: "workstation",
        createdBy: "james",
        startedDaysAgo: 9,
        values: [
          "PC-0137",
          ["Tom Wagner", "Tom Wagner"],
          "4689",
          ["Desktop", "Desktop"],
        ],
        done: 7,
        closedDaysAgo: 8,
        signedBy: ["Tom Wagner", "Tom Wagner"],
      },
      {
        template: "onboarding",
        createdBy: "admin",
        startedDaysAgo: 3,
        values: [
          ["Lena Fischer", "Lena Fischer"],
          ["Marketing", "Marketing"],
          { inDays: 5 },
        ],
        done: 2,
        assignee: "admin",
        dueInDays: 4,
      },
      {
        template: "maintenance",
        createdBy: "admin",
        startedDaysAgo: 2,
        schedule: 0,
        values: ["SRV-FILE01", ["Sat 06:00–08:00", "Sa 06:00–08:00"], ""],
        done: 0,
        dueInDays: -1,
      },
      {
        template: "maintenance",
        createdBy: "admin",
        startedDaysAgo: 20,
        schedule: 1,
        values: ["SRV-DC01", ["Sun 05:00–06:00", "So 05:00–06:00"], ""],
        done: 6,
        closedDaysAgo: 20,
        assignee: "james",
        dueInDays: -17,
      },
      {
        template: "offboarding",
        createdBy: "admin",
        startedDaysAgo: 14,
        values: [
          ["Peter Brown", "Peter Braun"],
          ["last Friday", "letzter Freitag"],
        ],
        done: 3,
        closedDaysAgo: 10,
      },
    ],
    projects: [
      {
        name: ["Windows 11 migration", "Migration auf Windows 11"],
        description: [
          "Move all 120 office PCs to Windows 11 before the end of support.",
          "Alle 120 Büro-PCs vor Supportende auf Windows 11 umstellen.",
        ],
        createdBy: "admin",
        tasks: [
          {
            task: [
              "Check hardware compatibility",
              "Hardware-Kompatibilität prüfen",
            ],
            description: [
              "TPM 2.0 and CPU support for every device.",
              "TPM 2.0 und CPU-Unterstützung je Gerät.",
            ],
            editor: "james",
            done: true,
          },
          {
            task: ["Build and test image", "Image erstellen und testen"],
            editor: "demo",
            done: true,
          },
          {
            task: ["Pilot with IT department", "Pilot mit der IT-Abteilung"],
            description: [
              "Upgrade the IT department first and collect feedback.\n\n- Check line-of-business apps\n- Note driver issues\n- Update the rollout guide",
              "Zuerst die IT-Abteilung umstellen und Feedback sammeln.\n\n- Fachanwendungen prüfen\n- Treiberprobleme notieren\n- Rollout-Anleitung anpassen",
            ],
            editor: "demo",
            inProgress: true,
            dueInDays: 3,
          },
          {
            task: [
              "Roll out to all departments",
              "Rollout in allen Abteilungen",
            ],
            description: [
              "Ten devices per day, department by department.",
              "Zehn Geräte pro Tag, Abteilung für Abteilung.",
            ],
            dueInDays: 30,
          },
        ],
      },
      {
        name: ["Network refresh building B", "Netzwerkerneuerung Gebäude B"],
        description: [
          "Replace the access switches and the Wi-Fi access points.",
          "Access-Switches und WLAN-Access-Points tauschen.",
        ],
        createdBy: "james",
        tasks: [
          {
            task: ["Get quotes", "Angebote einholen"],
            editor: "james",
            done: true,
          },
          {
            task: ["Plan maintenance window", "Wartungsfenster planen"],
            editor: "admin",
            dueInDays: -2,
          },
          { task: ["Swap switches", "Switches tauschen"] },
        ],
      },
      {
        name: ["Introduce password manager", "Passwortmanager einführen"],
        description: [
          "Company-wide password manager for all teams.",
          "Unternehmensweiter Passwortmanager für alle Teams.",
        ],
        createdBy: "admin",
        completed: true,
        tasks: [
          {
            task: ["Compare products", "Produkte vergleichen"],
            editor: "admin",
            done: true,
          },
          {
            task: ["Train employees", "Mitarbeiter schulen"],
            editor: "demo",
            done: true,
          },
        ],
      },
    ],
  },
  {
    name: ["Facility Management", "Haustechnik"],
    description: [
      "Buildings, safety and office equipment.",
      "Gebäude, Sicherheit und Büroausstattung.",
    ],
    owner: "anna",
    members: [
      { user: "demo", role: "MEMBER" },
      { user: "sara", role: "ADMINISTRATOR" },
    ],
    invites: ["admin"],
    templates: [fireSafety],
    processes: [
      {
        template: "fire-safety",
        createdBy: "anna",
        startedDaysAgo: 1,
        values: [
          ["Building A", "Gebäude A"],
          ["Anna Weber", "Anna Weber"],
        ],
        done: 2,
      },
      {
        template: "fire-safety",
        createdBy: "sara",
        startedDaysAgo: 92,
        values: [
          ["Building B", "Gebäude B"],
          ["Sara Patel", "Sara Klein"],
        ],
        done: 4,
        closedDaysAgo: 91,
      },
    ],
    projects: [
      {
        name: ["LED retrofit", "Umrüstung auf LED"],
        description: [
          "Replace the fluorescent tubes in all office floors.",
          "Leuchtstoffröhren auf allen Büroetagen ersetzen.",
        ],
        createdBy: "anna",
        tasks: [
          {
            task: ["Count fixtures", "Leuchten zählen"],
            editor: "sara",
            done: true,
          },
          {
            task: ["Order lamps", "Leuchtmittel bestellen"],
            editor: "anna",
            inProgress: true,
            dueInDays: 0,
          },
          { task: ["Replace on floor 1", "Etage 1 umrüsten"], editor: "demo" },
          { task: ["Replace on floor 2", "Etage 2 umrüsten"] },
        ],
      },
    ],
  },
  {
    name: ["Marketing", "Marketing"],
    description: [
      "Campaigns, website and trade fairs.",
      "Kampagnen, Website und Messen.",
    ],
    owner: "sara",
    members: [{ user: "anna", role: "MEMBER" }],
    invites: ["demo"],
    projects: [
      {
        name: ["Trade fair 2027", "Messeauftritt 2027"],
        description: [
          "Booth, giveaways and staffing plan.",
          "Stand, Giveaways und Personalplanung.",
        ],
        createdBy: "sara",
        tasks: [
          { task: ["Book booth", "Stand buchen"], editor: "sara", done: true },
          {
            task: ["Order giveaways", "Giveaways bestellen"],
            editor: "anna",
            dueInDays: 14,
          },
        ],
      },
    ],
  },
];
