import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { IconExternalLink } from "@tabler/icons-react";
import { Button } from "~/components/ui/button";
import {
  PageBody,
  PageHeader,
  SiteHeader,
  SiteTitle,
} from "~/components/ui/site-header";
import { getPublicOrigin } from "~/server/public-url";
import { API_BASE_PATH } from "~/server/rest/handler";
import {
  localizedApi,
  toApiLocale,
  type LocalizedApi,
} from "~/server/rest/localize";
import {
  API_COMMON_ERROR_STATUSES,
  type ApiEndpoint,
} from "~/server/rest/openapi";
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
} from "~/server/rest/docs";
import {
  Code,
  CodeBlock,
  DocSection,
  DocTable,
  Inline,
  MethodBadge,
  TypeLabel,
} from "./docs-parts";

export const metadata: Metadata = { title: "API" };

type T = Awaited<ReturnType<typeof getTranslations<"api.docs">>>;

const tagId = (tag: string) =>
  `tag-${tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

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

function FieldRows({
  api,
  name,
  t,
}: {
  api: LocalizedApi;
  name: string;
  t: T;
}) {
  return fieldsOf(api, name).map((field) => {
    const description = descriptionOf(field.schema);
    const constraints = constraintsOf(field.schema, api.locale);
    return (
      <tr key={field.name}>
        <td className="px-3 py-2 align-top whitespace-nowrap">
          <span className="font-mono text-xs font-medium">{field.name}</span>
          <span className="text-muted-foreground block text-xs">
            {field.required ? t("required") : t("optional")}
          </span>
        </td>
        <td className="px-3 py-2">
          <TypeLabel schema={field.schema} />
        </td>
        <td className="text-muted-foreground px-3 py-2">
          {description && <Inline text={description} />}
          {constraints && <span className="block text-xs">{constraints}</span>}
        </td>
      </tr>
    );
  });
}

function Endpoint({
  api,
  endpoint,
  baseUrl,
  t,
}: {
  api: LocalizedApi;
  endpoint: ApiEndpoint;
  baseUrl: string;
  t: T;
}) {
  const { response } = endpoint;
  const example = exampleResponse(endpoint);
  const responseType = !response.schema
    ? t("noContent")
    : response.paginated
      ? t("pageOf", { name: response.schema })
      : response.list
        ? t("listOf", { name: response.schema })
        : response.schema;

  return (
    <article
      id={endpoint.operationId}
      aria-labelledby={`${endpoint.operationId}-title`}
      className="scroll-mt-20 space-y-4 border-t pt-6"
    >
      <header className="space-y-2">
        <h4
          id={`${endpoint.operationId}-title`}
          className="font-display text-base font-semibold"
        >
          {endpoint.summary}
        </h4>
        <p className="flex min-w-0 items-center gap-2">
          <MethodBadge method={endpoint.method} />
          <code className="min-w-0 font-mono text-sm break-all">
            {endpoint.path}
          </code>
        </p>
        {endpoint.description && (
          <p className="text-muted-foreground">
            <Inline text={endpoint.description} />
          </p>
        )}
      </header>

      {endpoint.parameters && endpoint.parameters.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-sm font-medium">{t("parameters")}</h5>
          <DocTable head={[t("name"), t("in"), t("type"), t("description")]}>
            {endpoint.parameters.map((parameter) => (
              <tr key={`${parameter.in}-${parameter.name}`}>
                <td className="px-3 py-2 whitespace-nowrap">
                  <span className="font-mono text-xs font-medium">
                    {parameter.name}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {parameter.required ? t("required") : t("optional")}
                  </span>
                </td>
                <td className="text-muted-foreground px-3 py-2 text-xs">
                  {t(parameter.in === "path" ? "inPath" : "inQuery")}
                </td>
                <td className="px-3 py-2">
                  <TypeLabel schema={parameter.schema} />
                </td>
                <td className="text-muted-foreground px-3 py-2">
                  <Inline text={parameter.description} />
                  {constraintsOf(parameter.schema, api.locale) && (
                    <span className="block text-xs">
                      {constraintsOf(parameter.schema, api.locale)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </DocTable>
        </div>
      )}

      {endpoint.requestBody && (
        <div className="space-y-2">
          <h5 className="text-sm font-medium">
            {t("requestBody")}{" "}
            <span className="text-muted-foreground font-mono text-xs font-normal">
              {endpoint.requestBody.schema}
            </span>
          </h5>
          {schemaDescription(api, endpoint.requestBody.schema) && (
            <p className="text-muted-foreground">
              <Inline
                text={schemaDescription(api, endpoint.requestBody.schema)!}
              />
            </p>
          )}
          <DocTable head={[t("field"), t("type"), t("description")]}>
            <FieldRows api={api} name={endpoint.requestBody.schema} t={t} />
          </DocTable>
        </div>
      )}

      <div className="space-y-2">
        <h5 className="text-sm font-medium">{t("response")}</h5>
        <p className="text-muted-foreground">
          <Code>
            {response.status} {HTTP_STATUS_TEXT[response.status]}
          </Code>{" "}
          –{" "}
          {response.schema ? (
            <a
              href={`#object-${response.schema}`}
              className="text-primary underline-offset-2 hover:underline"
            >
              {responseType}
            </a>
          ) : (
            responseType
          )}
          . {response.description}
        </p>
        <p className="text-muted-foreground text-xs">
          {t("possibleErrors")}:{" "}
          {[...API_COMMON_ERROR_STATUSES, ...endpoint.errors]
            .sort((a, b) => a - b)
            .map((status) => `${status} ${HTTP_STATUS_TEXT[status]}`)
            .join(", ")}
        </p>
      </div>

      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <CodeBlock
          label={t("exampleRequest")}
          code={curlExample(endpoint, baseUrl)}
        />
        {example && <CodeBlock label={t("exampleResponse")} code={example} />}
      </div>
    </article>
  );
}

export default async function ApiDocsPage() {
  const [t, tKeys, origin, locale] = await Promise.all([
    getTranslations("api.docs"),
    getTranslations("api.keys"),
    getPublicOrigin(),
    getLocale(),
  ]);
  const api = localizedApi(toApiLocale(locale));
  const baseUrl = `${origin}${API_BASE_PATH}`;
  const openApiUrl = `${API_BASE_PATH}/openapi.json${api.locale === "en" ? "" : `?lang=${api.locale}`}`;
  const objects = objectSchemaNames();

  const find = (operationId: string) => findEndpoint(api, operationId);

  const guide = [
    { id: "introduction", title: t("introduction") },
    { id: "authentication", title: t("authentication") },
    { id: "quickstart", title: t("quickstart") },
    { id: "conventions", title: t("conventions") },
    { id: "errors", title: t("errors") },
  ];

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("title")} as="p" />
      </SiteHeader>

      <PageBody>
        <PageHeader
          title={t("title")}
          description={t("subtitle")}
          back={{ href: "/dashboard/api", label: t("keys") }}
          actions={
            <Button variant="outline" asChild>
              <a href={openApiUrl} target="_blank" rel="noreferrer">
                <IconExternalLink aria-hidden="true" />
                {t("openapi")}
              </a>
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[12rem_minmax(0,1fr)]">
          <nav aria-label={t("contents")} className="hidden lg:block">
            <div className="sticky top-20 max-h-[calc(100svh-6rem)] space-y-5 overflow-y-auto pb-6 text-sm">
              <ul className="space-y-1.5">
                {guide.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {item.title}
                    </a>
                  </li>
                ))}
              </ul>
              {api.tags.map((tag) => (
                <div key={tag.key}>
                  <a
                    href={`#${tagId(tag.key)}`}
                    className="font-medium hover:underline"
                  >
                    {tag.name}
                  </a>
                  <ul className="mt-1.5 space-y-1">
                    {endpointsOf(api, tag.key).map((endpoint) => (
                      <li key={endpoint.operationId}>
                        <a
                          href={`#${endpoint.operationId}`}
                          className="text-muted-foreground hover:text-foreground block truncate"
                        >
                          {endpoint.summary}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <a href="#objects" className="block font-medium hover:underline">
                {t("objects")}
              </a>
            </div>
          </nav>

          <div className="min-w-0 space-y-12">
            <DocSection id="introduction" title={t("introduction")}>
              <p>{t("introductionText")}</p>
              <CodeBlock code={baseUrl} />
              <p>
                {t("openapiText")}{" "}
                <a
                  href={openApiUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary font-mono text-xs underline-offset-2 hover:underline"
                >
                  {openApiUrl}
                </a>
              </p>
            </DocSection>

            <DocSection id="authentication" title={t("authentication")}>
              <p>{t("authenticationText")}</p>
              <CodeBlock
                code={`Authorization: Bearer tasca_…\n# ${t("or")}\nX-API-Key: tasca_…`}
              />
              <p>{t("authenticationScope")}</p>
              <p>
                <a
                  href="/dashboard/api"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {tKeys("title")} →
                </a>
              </p>
            </DocSection>

            <DocSection id="quickstart" title={t("quickstart")}>
              <ol className="list-decimal space-y-5 pl-5 marker:font-medium">
                <li className="space-y-2 pl-1">
                  <p>{t("quickstartSteps.teams")}</p>
                  <CodeBlock code={curlExample(find("listTeams"), baseUrl)} />
                </li>
                <li className="space-y-2 pl-1">
                  <p>{t("quickstartSteps.projects")}</p>
                  <CodeBlock
                    code={curlExample(find("listProjects"), baseUrl)}
                  />
                </li>
                <li className="space-y-2 pl-1">
                  <p>{t("quickstartSteps.create")}</p>
                  <CodeBlock code={curlExample(find("createTask"), baseUrl)} />
                </li>
              </ol>
            </DocSection>

            <DocSection id="conventions" title={t("conventions")}>
              <ul className="list-disc space-y-2 pl-5">
                <li>{t("conventionList.envelope")}</li>
                <li>{t("conventionList.json")}</li>
                <li>{t("conventionList.formats")}</li>
                <li>{t("conventionList.partial")}</li>
                <li>{t("conventionList.pagination")}</li>
                <li>{t("conventionList.permissions")}</li>
              </ul>
            </DocSection>

            <DocSection id="errors" title={t("errors")}>
              <p>{t("errorsText")}</p>
              <DocTable head={[t("status"), t("code"), t("meaning")]}>
                {api.errors.map((error) => (
                  <tr key={`${error.status}-${error.code}`}>
                    <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">
                      {error.status}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {error.code}
                    </td>
                    <td className="text-muted-foreground px-3 py-2">
                      <Inline text={error.description} />
                    </td>
                  </tr>
                ))}
              </DocTable>
              <CodeBlock label={t("example")} code={EXAMPLE_ERROR} />
            </DocSection>

            <section aria-labelledby="endpoints-title" className="space-y-10">
              <h2
                id="endpoints-title"
                className="font-display text-xl font-semibold tracking-tight"
              >
                {t("endpoints")}
              </h2>
              {api.tags.map((tag) => (
                <section
                  key={tag.key}
                  id={tagId(tag.key)}
                  aria-labelledby={`${tagId(tag.key)}-title`}
                  className="scroll-mt-20 space-y-6"
                >
                  <div>
                    <h3
                      id={`${tagId(tag.key)}-title`}
                      className="font-display text-lg font-semibold"
                    >
                      {tag.name}
                    </h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {tag.description}
                    </p>
                  </div>
                  {endpointsOf(api, tag.key).map((endpoint) => (
                    <Endpoint
                      key={endpoint.operationId}
                      api={api}
                      endpoint={endpoint}
                      baseUrl={baseUrl}
                      t={t}
                    />
                  ))}
                </section>
              ))}
            </section>

            <DocSection id="objects" title={t("objects")}>
              <p>{t("objectsText")}</p>
              <div className="space-y-8">
                {objects.map((name) => (
                  <div
                    key={name}
                    id={`object-${name}`}
                    className="scroll-mt-20 space-y-2"
                  >
                    <h3 className="font-mono text-sm font-semibold">{name}</h3>
                    {schemaDescription(api, name) && (
                      <p className="text-muted-foreground">
                        <Inline text={schemaDescription(api, name)!} />
                      </p>
                    )}
                    <DocTable head={[t("field"), t("type"), t("description")]}>
                      <FieldRows api={api} name={name} t={t} />
                    </DocTable>
                  </div>
                ))}
              </div>
            </DocSection>
          </div>
        </div>
      </PageBody>
    </>
  );
}
