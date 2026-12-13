import { z } from "zod";
import type { Translator } from "~/lib/i18n";

/**
 * Builds a zod error map that turns validation issues into translated,
 * user-facing messages (`forms.validation.*`). Messages set explicitly on a
 * schema still take precedence, as usual in zod.
 */
export function createZodErrorMap(t: Translator): z.ZodErrorMap {
  return (issue) => {
    switch (issue.code) {
      case z.ZodIssueCode.invalid_type:
        if (
          issue.received === z.ZodParsedType.undefined ||
          issue.received === z.ZodParsedType.null
        ) {
          return { message: t("forms.validation.required") };
        }
        if (issue.expected === z.ZodParsedType.integer) {
          return { message: t("forms.validation.notAnInteger") };
        }
        if (issue.expected === z.ZodParsedType.number) {
          return { message: t("forms.validation.notANumber") };
        }
        break;

      case z.ZodIssueCode.too_small: {
        const min = Number(issue.minimum);
        if (issue.type === "string") {
          return {
            message:
              min <= 1
                ? t("forms.validation.required")
                : t("forms.validation.tooShort", { min }),
          };
        }
        if (issue.type === "number") {
          return { message: t("forms.validation.tooSmall", { min }) };
        }
        break;
      }

      case z.ZodIssueCode.too_big: {
        const max = Number(issue.maximum);
        if (issue.type === "string") {
          return { message: t("forms.validation.tooLong", { max }) };
        }
        if (issue.type === "number") {
          return { message: t("forms.validation.tooBig", { max }) };
        }
        break;
      }

      case z.ZodIssueCode.invalid_string:
        if (issue.validation === "email") {
          return { message: t("forms.validation.invalidEmail") };
        }
        return { message: t("forms.validation.invalidFormat") };

      case z.ZodIssueCode.invalid_enum_value:
        // Radix selects report "" when nothing has been chosen yet.
        return {
          message:
            issue.received === ""
              ? t("forms.validation.required")
              : t("forms.validation.invalidOption"),
        };

      case z.ZodIssueCode.not_finite:
        return { message: t("forms.validation.notANumber") };
    }

    return { message: t("forms.validation.invalid") };
  };
}
