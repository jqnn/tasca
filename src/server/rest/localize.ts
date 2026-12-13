/**
 * Localized views of the API description in `openapi.ts`. English is the
 * source; other languages overlay their texts from a translation table (see
 * `openapi.de.ts`). `localize.test.ts` checks that translations are complete.
 */
import {
  API_ENDPOINTS,
  API_ERROR_DOCS,
  API_ERROR_RESPONSES,
  API_INTRO,
  API_SCHEMAS,
  API_TAGS,
  type ApiEndpoint,
  type ApiErrorResponseStatus,
  type ApiTag,
} from "./openapi";
import { API_TRANSLATION_DE } from "./openapi.de";

type JsonSchema = Record<string, unknown>;

export const API_LOCALES = ["en", "de"] as const;
export type ApiLocale = (typeof API_LOCALES)[number];

/** `de-DE`, `de` → `de`; everything else → `en`. */
export function toApiLocale(locale: string | null | undefined): ApiLocale {
  return locale?.toLowerCase().startsWith("de") ? "de" : "en";
}

export type ApiTranslation = {
  title: string;
  intro: string;
  tags: Record<ApiTag, { name: string; description: string }>;
  /** By operationId. `parameters` holds query parameters and overrides. */
  endpoints: Record<
    string,
    {
      summary: string;
      description?: string;
      response: string;
      parameters?: Record<string, string>;
    }
  >;
  /** Descriptions of path parameters, by name. */
  pathParameters: Record<string, string>;
  /**
   * By schema name: the schema's own description and the descriptions of its
   * properties, at any depth, by property name.
   */
  schemas: Record<
    string,
    { description?: string; properties?: Record<string, string> }
  >;
  /** By error code, as in `API_ERROR_DOCS`. */
  errors: Record<string, string>;
  errorResponses: Record<ApiErrorResponseStatus, string>;
  /** Example values, by their English text. */
  examples: Record<string, string>;
};

export type LocalizedApi = {
  locale: ApiLocale;
  title: string;
  intro: string;
  tags: { key: ApiTag; name: string; description: string }[];
  endpoints: ApiEndpoint[];
  schemas: Record<string, JsonSchema>;
  errors: typeof API_ERROR_DOCS;
  errorResponses: Record<ApiErrorResponseStatus, string>;
};

const TRANSLATIONS: Record<Exclude<ApiLocale, "en">, ApiTranslation> = {
  de: API_TRANSLATION_DE,
};

const ENGLISH: LocalizedApi = {
  locale: "en",
  title: API_INTRO.title,
  intro: API_INTRO.description,
  tags: API_TAGS.map((tag) => ({ key: tag.name, ...tag })),
  endpoints: API_ENDPOINTS,
  schemas: API_SCHEMAS,
  errors: API_ERROR_DOCS,
  errorResponses: API_ERROR_RESPONSES,
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Calls `visit` for every property schema below `schema` (through
 * `properties`, `allOf`, `anyOf` and `items`), without following `$ref`s.
 */
export function walkProperties(
  schema: JsonSchema,
  visit: (property: string, schema: JsonSchema) => JsonSchema,
): JsonSchema {
  const result: JsonSchema = { ...schema };
  if (isObject(schema.properties)) {
    result.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([name, property]) => [
        name,
        visit(name, walkProperties(property as JsonSchema, visit)),
      ]),
    );
  }
  for (const key of ["allOf", "anyOf"] as const) {
    if (Array.isArray(schema[key])) {
      result[key] = (schema[key] as JsonSchema[]).map((part) =>
        walkProperties(part, visit),
      );
    }
  }
  if (isObject(schema.items)) {
    result.items = walkProperties(schema.items, visit);
  }
  return result;
}

function translateExample(value: unknown, examples: Record<string, string>) {
  const walk = (node: unknown): unknown => {
    if (typeof node === "string") return examples[node] ?? node;
    if (Array.isArray(node)) return node.map(walk);
    if (isObject(node)) {
      return Object.fromEntries(
        Object.entries(node).map(([key, child]) => [key, walk(child)]),
      );
    }
    return node;
  };
  return walk(value);
}

function translate(
  locale: ApiLocale,
  translation: ApiTranslation,
): LocalizedApi {
  const endpoints = API_ENDPOINTS.map((endpoint): ApiEndpoint => {
    const text = translation.endpoints[endpoint.operationId];
    if (!text) return endpoint;
    return {
      ...endpoint,
      summary: text.summary,
      description: text.description,
      parameters: endpoint.parameters?.map((parameter) => ({
        ...parameter,
        description:
          text.parameters?.[parameter.name] ??
          (parameter.in === "path"
            ? translation.pathParameters[parameter.name]
            : undefined) ??
          parameter.description,
      })),
      requestBody: endpoint.requestBody && {
        ...endpoint.requestBody,
        example: translateExample(
          endpoint.requestBody.example,
          translation.examples,
        ),
      },
      response: {
        ...endpoint.response,
        description: text.response,
        example: translateExample(
          endpoint.response.example,
          translation.examples,
        ),
      },
    };
  });

  const schemas = Object.fromEntries(
    Object.entries(API_SCHEMAS).map(([name, schema]) => {
      const text = translation.schemas[name];
      if (!text) return [name, schema];
      const translated = walkProperties(schema, (property, propertySchema) => {
        const description = text.properties?.[property];
        return description
          ? { ...propertySchema, description }
          : propertySchema;
      });
      if (text.description) translated.description = text.description;
      return [name, translated];
    }),
  );

  return {
    locale,
    title: translation.title,
    intro: translation.intro,
    tags: API_TAGS.map((tag) => ({
      key: tag.name,
      ...translation.tags[tag.name],
    })),
    endpoints,
    schemas,
    errors: API_ERROR_DOCS.map((error) => ({
      ...error,
      description: translation.errors[error.code] ?? error.description,
    })),
    errorResponses: translation.errorResponses,
  };
}

const cache = new Map<ApiLocale, LocalizedApi>([["en", ENGLISH]]);

/** The API description in the given language. */
export function localizedApi(locale: ApiLocale = "en"): LocalizedApi {
  let api = cache.get(locale);
  if (!api) {
    api = translate(locale, TRANSLATIONS[locale as Exclude<ApiLocale, "en">]);
    cache.set(locale, api);
  }
  return api;
}
