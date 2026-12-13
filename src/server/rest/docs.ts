/**
 * Helpers that turn the API description in `openapi.ts` into human-readable
 * documentation (the dashboard page and `docs/API*.md`).
 */
import type { ApiLocale, LocalizedApi } from "./localize";
import { API_ENDPOINTS, API_SCHEMAS, type ApiEndpoint } from "./openapi";

type JsonSchema = Record<string, unknown>;

export type SchemaField = {
  name: string;
  schema: JsonSchema;
  required: boolean;
};

export function refName(schema: JsonSchema): string | null {
  const ref = schema.$ref;
  return typeof ref === "string" ? ref.split("/").pop()! : null;
}

/** Short type description, e.g. `string (date) | null` or `Task[]`. */
export function typeLabel(schema: JsonSchema): string {
  const ref = refName(schema);
  if (ref) return ref;

  const anyOf = schema.anyOf as JsonSchema[] | undefined;
  if (anyOf) return anyOf.map(typeLabel).join(" | ");

  const values = schema.enum as unknown[] | undefined;
  if (values) return values.map((value) => JSON.stringify(value)).join(" | ");

  if (schema.type === "array") {
    const item = typeLabel(schema.items as JsonSchema);
    return item.includes(" ") ? `(${item})[]` : `${item}[]`;
  }
  if (schema.type === "integer") return "integer";
  if (typeof schema.format === "string" && schema.type === "string") {
    return `string (${schema.format})`;
  }
  return typeof schema.type === "string" ? schema.type : "object";
}

/** First description found in the schema or its `anyOf` branches. */
export function descriptionOf(schema: JsonSchema): string | undefined {
  if (typeof schema.description === "string") return schema.description;
  for (const branch of (schema.anyOf as JsonSchema[] | undefined) ?? []) {
    const nested = descriptionOf(branch);
    if (nested) return nested;
  }
  return undefined;
}

const CONSTRAINT_TEXT: Record<
  ApiLocale,
  { characters: string; max: string; default: string }
> = {
  en: { characters: "characters", max: "max.", default: "default" },
  de: { characters: "Zeichen", max: "max.", default: "Standard" },
};

/** Limits of a field, e.g. `1–100 characters`. */
export function constraintsOf(
  schema: JsonSchema,
  locale: ApiLocale,
): string | undefined {
  const text = CONSTRAINT_TEXT[locale];
  const branches = (schema.anyOf as JsonSchema[] | undefined) ?? [schema];
  const parts: string[] = [];
  for (const branch of branches) {
    const { minLength, maxLength, minimum, maximum } = branch as Record<
      string,
      number | undefined
    >;
    if (maxLength !== undefined) {
      parts.push(
        minLength
          ? `${minLength}–${maxLength} ${text.characters}`
          : `${text.max} ${maxLength} ${text.characters}`,
      );
    }
    if (maximum !== undefined) {
      parts.push(`${minimum ?? 0}–${maximum}`);
    }
    if (branch.default !== undefined) {
      parts.push(`${text.default}: ${JSON.stringify(branch.default)}`);
    }
  }
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** Properties of a named schema, following `allOf`. */
export function fieldsOf(api: LocalizedApi, name: string): SchemaField[] {
  const fields = new Map<string, SchemaField>();
  const collect = (schema: JsonSchema) => {
    for (const part of (schema.allOf as JsonSchema[] | undefined) ?? []) {
      const ref = refName(part);
      collect(ref ? api.schemas[ref]! : part);
    }
    const required = new Set((schema.required as string[] | undefined) ?? []);
    const properties =
      (schema.properties as Record<string, JsonSchema> | undefined) ?? {};
    for (const [property, propertySchema] of Object.entries(properties)) {
      fields.set(property, {
        name: property,
        schema: propertySchema,
        required: required.has(property),
      });
    }
  };
  collect(api.schemas[name]!);
  return [...fields.values()];
}

/** Schemas used as request bodies (shown with their endpoint). */
const REQUEST_SCHEMAS = new Set(
  API_ENDPOINTS.flatMap((endpoint) =>
    endpoint.requestBody ? [endpoint.requestBody.schema] : [],
  ),
);

/** Schemas of returned objects, in declaration order. */
export function objectSchemaNames(): string[] {
  return Object.keys(API_SCHEMAS).filter(
    (name) => !REQUEST_SCHEMAS.has(name) && name !== "Error",
  );
}

export function schemaDescription(
  api: LocalizedApi,
  name: string,
): string | undefined {
  return descriptionOf(api.schemas[name]!);
}

export function findEndpoint(api: LocalizedApi, operationId: string) {
  const endpoint = api.endpoints.find(
    (candidate) => candidate.operationId === operationId,
  );
  if (!endpoint) throw new Error(`Unknown operation ${operationId}`);
  return endpoint;
}

export function endpointsOf(api: LocalizedApi, tag: string) {
  return api.endpoints.filter((endpoint) => endpoint.tag === tag);
}

function examplePath(endpoint: ApiEndpoint) {
  return endpoint.path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const parameter = endpoint.parameters?.find(
      (candidate) => candidate.name === name,
    );
    return String(parameter?.example ?? 1);
  });
}

/** A ready-to-run curl command for the endpoint. */
export function curlExample(endpoint: ApiEndpoint, baseUrl: string): string {
  const lines = [
    `curl${endpoint.method === "GET" ? "" : ` -X ${endpoint.method}`} "${baseUrl}${examplePath(endpoint)}"`,
    `  -H "Authorization: Bearer $TASCA_API_KEY"`,
  ];
  if (endpoint.requestBody) {
    lines.push(`  -H "Content-Type: application/json"`);
    const body = JSON.stringify(endpoint.requestBody.example, null, 2)
      .split("\n")
      .join("\n  ");
    lines.push(`  -d '${body}'`);
  }
  return lines.join(" \\\n");
}

export function exampleResponse(endpoint: ApiEndpoint): string | null {
  const { response } = endpoint;
  if (response.example === undefined) return null;
  const body = response.paginated
    ? { data: response.example, nextCursor: null }
    : { data: response.example };
  return JSON.stringify(body, null, 2);
}

export const EXAMPLE_ERROR = JSON.stringify(
  {
    error: {
      code: "VALIDATION_ERROR",
      message: "The request failed validation.",
      issues: [
        {
          path: "body.title",
          message: "String must contain at least 1 character(s)",
        },
      ],
    },
  },
  null,
  2,
);
