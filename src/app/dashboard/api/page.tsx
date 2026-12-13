import { getTranslations } from "next-intl/server";
import { PageBody, SiteHeader, SiteTitle } from "~/components/ui/site-header";
import { api, HydrateClient } from "~/trpc/server";
import { getPublicOrigin } from "~/server/public-url";
import { API_BASE_PATH } from "~/server/rest/handler";
import ApiKeyList from "~/app/dashboard/api/api-key-list";

export default async function ApiKeysPage() {
  const [t, origin] = await Promise.all([getTranslations(), getPublicOrigin()]);

  void api.apiKeys.findAll.prefetch();

  return (
    <>
      <SiteHeader>
        <SiteTitle title={t("api.keys.title")} as="p" />
      </SiteHeader>

      <PageBody>
        <HydrateClient>
          <ApiKeyList baseUrl={`${origin}${API_BASE_PATH}`} />
        </HydrateClient>
      </PageBody>
    </>
  );
}
