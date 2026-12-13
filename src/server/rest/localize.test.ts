import { describe, expect, it } from "vitest";
import { PROJECT_STATUS_COLORS } from "~/lib/project-status";
import { localizedApi, toApiLocale, walkProperties } from "./localize";
import { API_ENDPOINTS, API_ERROR_DOCS, API_SCHEMAS } from "./openapi";
import { API_TRANSLATION_DE } from "./openapi.de";

type JsonSchema = Record<string, unknown>;

/** `[schema, property]` of every property that has a description. */
function describedProperties(schemas: Record<string, JsonSchema>) {
  const found: string[] = [];
  for (const [name, schema] of Object.entries(schemas)) {
    walkProperties(schema, (property, propertySchema) => {
      const hasDescription = (node: JsonSchema): boolean =>
        typeof node.description === "string" ||
        ((node.anyOf as JsonSchema[] | undefined) ?? []).some(hasDescription);
      if (hasDescription(propertySchema)) found.push(`${name}.${property}`);
      return propertySchema;
    });
  }
  return found.sort();
}

/** Strings in example values that are text in some language. */
function exampleTexts(value: unknown): string[] {
  if (typeof value === "string") {
    const neutral =
      value === "" ||
      /^[A-Z_]+$/.test(value) || // enum values, "IT"
      /^\d{4}-\d{2}-\d{2}/.test(value) || // dates
      (PROJECT_STATUS_COLORS as readonly string[]).includes(value) ||
      ["j.doe", "Jane Doe", "5CG1234XYZ"].includes(value);
    return neutral ? [] : [value];
  }
  if (Array.isArray(value)) return value.flatMap(exampleTexts);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(exampleTexts);
  }
  return [];
}

describe("API translations", () => {
  const de = API_TRANSLATION_DE;

  it("maps locales", () => {
    expect(toApiLocale("de-DE")).toBe("de");
    expect(toApiLocale("de")).toBe("de");
    expect(toApiLocale("en-US")).toBe("en");
    expect(toApiLocale(null)).toBe("en");
  });

  it("translates every endpoint and parameter", () => {
    expect(Object.keys(de.endpoints).sort()).toEqual(
      API_ENDPOINTS.map((endpoint) => endpoint.operationId).sort(),
    );
    for (const endpoint of API_ENDPOINTS) {
      const text = de.endpoints[endpoint.operationId]!;
      expect(
        text.description === undefined,
        `${endpoint.operationId}.description`,
      ).toBe(endpoint.description === undefined);

      const queryParameters = (endpoint.parameters ?? [])
        .filter((parameter) => parameter.in === "query")
        .map((parameter) => parameter.name);
      for (const name of queryParameters) {
        expect(text.parameters, endpoint.operationId).toHaveProperty(name);
      }
      for (const parameter of endpoint.parameters ?? []) {
        if (parameter.in !== "path") continue;
        expect(
          text.parameters?.[parameter.name] ??
            de.pathParameters[parameter.name],
          `${endpoint.operationId}.${parameter.name}`,
        ).toBeDefined();
      }
      for (const name of Object.keys(text.parameters ?? {})) {
        expect(
          endpoint.parameters?.map((parameter) => parameter.name),
          `${endpoint.operationId}: unknown parameter ${name}`,
        ).toContain(name);
      }
    }
  });

  it("translates every described schema and property, and nothing else", () => {
    const english = describedProperties(API_SCHEMAS);
    const german = Object.entries(de.schemas)
      .flatMap(([name, text]) =>
        Object.keys(text.properties ?? {}).map(
          (property) => `${name}.${property}`,
        ),
      )
      .sort();
    expect(german).toEqual(english);

    const describedSchemas = Object.entries(API_SCHEMAS)
      .filter(([, schema]) => typeof schema.description === "string")
      .map(([name]) => name)
      .sort();
    const translatedSchemas = Object.entries(de.schemas)
      .filter(([, text]) => text.description !== undefined)
      .map(([name]) => name)
      .sort();
    expect(translatedSchemas).toEqual(describedSchemas);
  });

  it("translates every error", () => {
    expect(Object.keys(de.errors).sort()).toEqual(
      API_ERROR_DOCS.map((error) => error.code).sort(),
    );
  });

  it("translates every example text", () => {
    const texts = new Set(
      API_ENDPOINTS.flatMap((endpoint) => [
        ...exampleTexts(endpoint.requestBody?.example),
        ...exampleTexts(endpoint.response.example),
      ]),
    );
    expect([...texts].filter((text) => !(text in de.examples))).toEqual([]);
    expect(Object.keys(de.examples).filter((text) => !texts.has(text))).toEqual(
      [],
    );
  });

  it("applies the texts", () => {
    const api = localizedApi("de");
    const createTask = api.endpoints.find(
      (endpoint) => endpoint.operationId === "createTask",
    )!;
    expect(createTask.summary).toBe("Aufgabe anlegen");
    expect(createTask.parameters![0]!.description).toBe("Id des Projekts.");
    expect(createTask.requestBody!.example).toMatchObject({
      title: "Umzugskartons bestellen",
      assigneeId: 4,
    });

    const properties = (api.schemas.CreateTask!.properties ?? {}) as Record<
      string,
      JsonSchema
    >;
    expect(properties.dueDate!.description).toBe("Kalendertag, YYYY-MM-DD.");
    expect(api.schemas.User!.description).toBe(
      "Öffentliches Profil eines Benutzers.",
    );

    // the English description is left untouched
    expect(localizedApi("en").endpoints).toBe(API_ENDPOINTS);
    expect(API_ENDPOINTS[0]!.summary).toBe("Get the current user");
  });
});
