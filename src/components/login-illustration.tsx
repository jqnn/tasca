import { getTranslations } from "next-intl/server";
import { cn } from "~/lib/utils";

const STEPS = ["one", "two", "three", "four", "five"] as const;
const DONE = 4;
/** delay before the first tick, then one tick after another */
const delay = (index: number) => `${600 + index * 260}ms`;

/**
 * Decorative sample protocol on the sign-in page. The steps tick themselves
 * off once after load; with reduced motion they simply appear ticked.
 */
export async function LoginIllustration() {
  const t = await getTranslations("login.sample");

  return (
    <div
      aria-hidden="true"
      className="bg-background w-full max-w-sm rounded-xl border p-5 shadow-xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-lg font-semibold">{t("title")}</p>
          <p className="text-muted-foreground text-sm">{t("subtitle")}</p>
        </div>
        <span className="bg-signal-soft text-signal-foreground inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium">
          <span className="bg-signal size-1.5 rounded-full" />
          {t("status")}
        </span>
      </div>

      <div className="mt-4 flex h-2 gap-[3px]">
        {STEPS.map((step, index) => (
          <span
            key={step}
            className={cn(
              "bg-foreground/10 flex-1 rounded-[2px]",
              index < DONE && "animate-tick-fill",
            )}
            style={index < DONE ? { animationDelay: delay(index) } : undefined}
          />
        ))}
      </div>

      <ol className="mt-4 divide-y rounded-lg border">
        {STEPS.map((step, index) => {
          const done = index < DONE;
          const style = done ? { animationDelay: delay(index) } : undefined;
          return (
            <li key={step} className="flex items-center gap-3 px-3 py-2.5">
              <span className="text-muted-foreground w-3 text-right text-xs tabular-nums">
                {index + 1}
              </span>
              <span
                className={cn(
                  "border-input grid size-4 place-items-center rounded-[4px] border",
                  done && "animate-tick-fill",
                )}
                style={style}
              >
                {done && (
                  <svg
                    viewBox="0 0 16 16"
                    className="animate-tick-mark stroke-primary-foreground size-3"
                    style={style}
                  >
                    <path
                      d="M3.5 8.5 6.5 11.5 12.5 4.5"
                      fill="none"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </span>
              <span
                className={cn("text-sm", done && "animate-tick-text")}
                style={style}
              >
                {t(`steps.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
