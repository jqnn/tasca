/**
 * Renders the API description as Markdown (`docs/API.md` in English,
 * `docs/API.de.md` in German). Regenerate with `bun run docs:api`;
 * `markdown.test.ts` fails when a file is outdated.
 */
import {
  constraintsOf,
  curlExample,
  descriptionOf,
  endpointsOf,
  EXAMPLE_ERROR,
  exampleResponse,
  fieldsOf,
  findEndpoint,
  objectSchemaNames,
  schemaDescription,
  typeLabel,
} from "./docs";
import { API_KEYS_PER_USER_MAX } from "~/lib/validators/limits";
import { localizedApi, type ApiLocale, type LocalizedApi } from "./localize";
import { API_COMMON_ERROR_STATUSES, type ApiEndpoint } from "./openapi";

export const MARKDOWN_BASE_URL = "https://tasca.example.com/api/v1";

/** Markdown file of each language, relative to the repository root. */
export const API_MARKDOWN_FILES: Record<ApiLocale, string> = {
  en: "docs/API.md",
  de: "docs/API.de.md",
};

const HTTP_STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  429: "Too Many Requests",
};

type Text = {
  otherLanguage: string;
  contents: string;
  gettingStarted: string;
  baseUrl: string;
  baseUrlText: string;
  creatingKey: string;
  creatingKeySteps: string[];
  creatingKeyNote: string;
  quickstart: string;
  quickstartSteps: [string, string, string];
  conventions: string;
  conventionList: string[];
  errors: string;
  errorsText: string;
  objects: string;
  objectsText: string;
  parameters: string;
  requestBody: string;
  response: string;
  example: string;
  possibleErrors: string;
  noContent: string;
  listOf: (link: string) => string;
  pageOf: (link: string) => string;
  head: {
    name: string;
    in: string;
    field: string;
    type: string;
    required: string;
    description: string;
    status: string;
    code: string;
    meaning: string;
  };
  yes: string;
  no: string;
  in: Record<"path" | "query", string>;
};

const TEXT: Record<ApiLocale, Text> = {
  en: {
    otherLanguage: "Deutsche Version: [API.de.md](API.de.md)",
    contents: "Contents",
    gettingStarted: "Getting started",
    baseUrl: "Base URL",
    baseUrlText: `All endpoints live below \`/api/v1\` of your tasca instance, e.g. \`${MARKDOWN_BASE_URL}\`. The OpenAPI 3.1 document is served at \`/api/v1/openapi.json\` (no key needed; \`?lang=de\` returns it in German); import it into Postman, Insomnia or a client generator. Signed-in users find this documentation with their instance's URLs in tasca under *API keys → API documentation*.`,
    creatingKey: "Creating an API key",
    creatingKeySteps: [
      "1. Sign in to tasca and open the user menu (bottom left) → **API keys**.",
      "2. Click **New API key**, enter a name (e.g. the script that uses it) and choose when it expires (30 days, 90 days, 1 year or never).",
      "3. Copy the key. It is shown only once; tasca stores just a hash of it.",
    ],
    creatingKeyNote: `Keys can be revoked on the same page at any time. A user can hold up to ${API_KEYS_PER_USER_MAX} keys. Keys cannot create or manage other keys.`,
    quickstart: "Quick start: create a task in a project",
    quickstartSteps: [
      "1. Find the team the project belongs to:",
      "2. Find the project in that team:",
      "3. Create the task. Only `title` is required:",
    ],
    conventions: "Conventions",
    conventionList: [
      "- Successful responses wrap the result in `data`, lists too. `DELETE` returns `204 No Content`.",
      "- Request bodies are JSON with `Content-Type: application/json`. Unknown fields are rejected with `400`.",
      "- Ids are positive integers. Timestamps are ISO 8601 in UTC; calendar days (`dueDate`) are `YYYY-MM-DD`.",
      "- `PATCH` changes only the fields that are sent; `null` clears an optional field.",
      "- Process lists are paginated: pass `nextCursor` as `cursor` for the next page; it is `null` on the last page.",
      "- Team permissions are the same as in the web interface. Completed projects and processes are read-only until they are reopened (`409`).",
      "- The language of the default project statuses follows the `Accept-Language` header (English or German).",
    ],
    errors: "Errors",
    errorsText:
      "Errors use the HTTP status codes below and always have the same body. Validation errors list every problem in `issues`.",
    objects: "Objects",
    objectsText: "The objects returned by the endpoints.",
    parameters: "Parameters",
    requestBody: "Request body",
    response: "Response",
    example: "Example",
    possibleErrors: "Possible errors",
    noContent: "no content",
    listOf: (link) => `list of ${link}`,
    pageOf: (link) => `page of ${link} with \`nextCursor\``,
    head: {
      name: "Name",
      in: "In",
      field: "Field",
      type: "Type",
      required: "Required",
      description: "Description",
      status: "Status",
      code: "Code",
      meaning: "Meaning",
    },
    yes: "yes",
    no: "no",
    in: { path: "path", query: "query" },
  },
  de: {
    otherLanguage: "English version: [API.md](API.md)",
    contents: "Inhalt",
    gettingStarted: "Erste Schritte",
    baseUrl: "Basis-URL",
    baseUrlText: `Alle Endpunkte liegen unter \`/api/v1\` deiner tasca-Instanz, z. B. \`${MARKDOWN_BASE_URL}\`. Das OpenAPI-3.1-Dokument gibt es unter \`/api/v1/openapi.json?lang=de\` (ohne Schlüssel; ohne \`?lang=de\` auf Englisch); importiere es in Postman, Insomnia oder einen Client-Generator. Angemeldete Benutzer finden diese Dokumentation mit den URLs ihrer Instanz in tasca unter *API-Schlüssel → API-Dokumentation*.`,
    creatingKey: "API-Schlüssel erstellen",
    creatingKeySteps: [
      "1. Melde dich in tasca an und öffne das Benutzermenü (unten links) → **API-Schlüssel**.",
      "2. Klicke auf **Neuer API-Schlüssel**, gib einen Namen ein (z. B. das Skript, das ihn verwendet) und wähle, wann er abläuft (30 Tage, 90 Tage, 1 Jahr oder nie).",
      "3. Kopiere den Schlüssel. Er wird nur einmal angezeigt; tasca speichert nur einen Hash davon.",
    ],
    creatingKeyNote: `Schlüssel lassen sich auf derselben Seite jederzeit widerrufen. Ein Benutzer kann bis zu ${API_KEYS_PER_USER_MAX} Schlüssel haben. Mit einem Schlüssel lassen sich keine anderen Schlüssel erstellen oder verwalten.`,
    quickstart: "Schnellstart: Aufgabe in einem Projekt anlegen",
    quickstartSteps: [
      "1. Das Team finden, zu dem das Projekt gehört:",
      "2. Das Projekt in diesem Team finden:",
      "3. Die Aufgabe anlegen. Nur `title` ist Pflicht:",
    ],
    conventions: "Konventionen",
    conventionList: [
      "- Erfolgreiche Antworten liefern das Ergebnis in `data`, auch Listen. `DELETE` antwortet mit `204 No Content`.",
      "- Request-Bodies sind JSON mit `Content-Type: application/json`. Unbekannte Felder werden mit `400` abgelehnt.",
      "- Ids sind positive Ganzzahlen. Zeitstempel sind ISO 8601 in UTC; Kalendertage (`dueDate`) sind `YYYY-MM-DD`.",
      "- `PATCH` ändert nur die gesendeten Felder; `null` leert ein optionales Feld.",
      "- Prozesslisten sind seitenweise: Übergib `nextCursor` als `cursor`, um die nächste Seite zu laden; auf der letzten Seite ist er `null`.",
      "- Die Teamberechtigungen sind dieselben wie in der Weboberfläche. Abgeschlossene Projekte und Prozesse sind schreibgeschützt, bis sie wieder geöffnet werden (`409`).",
      "- Die Sprache der Standardstatus neuer Projekte richtet sich nach dem `Accept-Language`-Header (Englisch oder Deutsch).",
    ],
    errors: "Fehler",
    errorsText:
      "Fehler verwenden die folgenden HTTP-Statuscodes und haben immer denselben Body. Validierungsfehler listen jedes Problem in `issues` auf. Die Fehlermeldungen (`message`) der API sind englisch.",
    objects: "Objekte",
    objectsText: "Die Objekte, die die Endpunkte zurückgeben.",
    parameters: "Parameter",
    requestBody: "Request-Body",
    response: "Antwort",
    example: "Beispiel",
    possibleErrors: "Mögliche Fehler",
    noContent: "kein Inhalt",
    listOf: (link) => `Liste von ${link}`,
    pageOf: (link) => `Seite von ${link} mit \`nextCursor\``,
    head: {
      name: "Name",
      in: "Ort",
      field: "Feld",
      type: "Typ",
      required: "Pflicht",
      description: "Beschreibung",
      status: "Status",
      code: "Code",
      meaning: "Bedeutung",
    },
    yes: "ja",
    no: "nein",
    in: { path: "Pfad", query: "Query" },
  },
};

/** GitHub's heading anchors: lowercase, punctuation removed, spaces → `-`. */
const anchor = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .trim()
    .replace(/ /g, "-");

/** Escapes table cell content. */
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");

function table(head: string[], rows: string[][]) {
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n");
}

function typeCell(schema: Record<string, unknown>) {
  return `\`${typeLabel(schema)}\``;
}

function code(language: string, text: string) {
  return `\`\`\`${language}\n${text}\n\`\`\``;
}

function renderer(api: LocalizedApi) {
  const text = TEXT[api.locale];

  const fieldTable = (name: string) =>
    table(
      [
        text.head.field,
        text.head.type,
        text.head.required,
        text.head.description,
      ],
      fieldsOf(api, name).map((field) => [
        `\`${field.name}\``,
        typeCell(field.schema),
        field.required ? text.yes : text.no,
        [descriptionOf(field.schema), constraintsOf(field.schema, api.locale)]
          .filter(Boolean)
          .join(" — "),
      ]),
    );

  const endpointSection = (endpoint: ApiEndpoint) => {
    const parts = [
      `### ${endpoint.summary}`,
      `\`${endpoint.method} ${endpoint.path}\``,
    ];
    if (endpoint.description) parts.push(endpoint.description);

    if (endpoint.parameters?.length) {
      parts.push(
        `**${text.parameters}**`,
        table(
          [
            text.head.name,
            text.head.in,
            text.head.type,
            text.head.required,
            text.head.description,
          ],
          endpoint.parameters.map((parameter) => [
            `\`${parameter.name}\``,
            text.in[parameter.in],
            typeCell(parameter.schema),
            parameter.required ? text.yes : text.no,
            [parameter.description, constraintsOf(parameter.schema, api.locale)]
              .filter(Boolean)
              .join(" — "),
          ]),
        ),
      );
    }

    if (endpoint.requestBody) {
      const description = schemaDescription(api, endpoint.requestBody.schema);
      parts.push(
        `**${text.requestBody}** (\`${endpoint.requestBody.schema}\`)`,
        ...(description ? [description] : []),
        fieldTable(endpoint.requestBody.schema),
      );
    }

    const { response } = endpoint;
    const link =
      response.schema &&
      `[\`${response.schema}\`](#${anchor(response.schema)})`;
    const type = !link
      ? text.noContent
      : response.paginated
        ? text.pageOf(link)
        : response.list
          ? text.listOf(link)
          : link;
    const errors = [...API_COMMON_ERROR_STATUSES, ...endpoint.errors]
      .sort((a, b) => a - b)
      .map((status) => `${status}`)
      .join(", ");
    parts.push(
      `**${text.response}** \`${response.status} ${HTTP_STATUS_TEXT[response.status]}\` — ${type}. ${response.description} ${text.possibleErrors}: ${errors}.`,
      `**${text.example}**`,
      code("bash", curlExample(endpoint, MARKDOWN_BASE_URL)),
    );
    const example = exampleResponse(endpoint);
    if (example) parts.push(code("json", example));

    return parts.join("\n\n");
  };

  return { text, fieldTable, endpointSection };
}

export function renderApiMarkdown(locale: ApiLocale = "en"): string {
  const api = localizedApi(locale);
  const { text, fieldTable, endpointSection } = renderer(api);
  const example = (operationId: string) =>
    code(
      "bash",
      curlExample(findEndpoint(api, operationId), MARKDOWN_BASE_URL),
    );

  const sections = [
    `<!-- Generated from src/server/rest/openapi.ts by \`bun run docs:api\`. Do not edit by hand. -->`,
    `# ${api.title}`,
    `*${text.otherLanguage}*`,
    api.intro,
    `## ${text.contents}`,
    [
      `- [${text.gettingStarted}](#${anchor(text.gettingStarted)})`,
      `- [${text.conventions}](#${anchor(text.conventions)})`,
      `- [${text.errors}](#${anchor(text.errors)})`,
      ...api.tags.map((tag) => `- [${tag.name}](#${anchor(tag.name)})`),
      `- [${text.objects}](#${anchor(text.objects)})`,
    ].join("\n"),

    `## ${text.gettingStarted}`,
    `### ${text.baseUrl}`,
    text.baseUrlText,
    `### ${text.creatingKey}`,
    [...text.creatingKeySteps, "", text.creatingKeyNote].join("\n"),
    `### ${text.quickstart}`,
    code("bash", 'export TASCA_API_KEY="tasca_…"'),
    text.quickstartSteps[0],
    example("listTeams"),
    text.quickstartSteps[1],
    example("listProjects"),
    text.quickstartSteps[2],
    example("createTask"),

    `## ${text.conventions}`,
    text.conventionList.join("\n"),

    `## ${text.errors}`,
    text.errorsText,
    table(
      [text.head.status, text.head.code, text.head.meaning],
      api.errors.map((error) => [
        String(error.status),
        `\`${error.code}\``,
        error.description,
      ]),
    ),
    code("json", EXAMPLE_ERROR),

    ...api.tags.flatMap((tag) => [
      `## ${tag.name}`,
      tag.description,
      ...endpointsOf(api, tag.key).map(endpointSection),
    ]),

    `## ${text.objects}`,
    text.objectsText,
    ...objectSchemaNames().flatMap((name) => {
      const description = schemaDescription(api, name);
      return [
        `### ${name}`,
        ...(description ? [description] : []),
        fieldTable(name),
      ];
    }),
  ];

  return `${sections.join("\n\n")}\n`;
}
