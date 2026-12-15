import type { z } from "zod";
import type { Translator } from "~/lib/i18n";

/**
 * Builds a zod error map that turns validation issues into translated,
 * user-facing messages (`forms.validation.*`). Messages set explicitly on a
 * schema still take precedence, as usual in zod.
 */
export function createZodErrorMap(t: Translator): z.core.$ZodErrorMap {
  return (issue) => {
    switch (issue.code) {
      case "invalid_type":
        if (issue.input === undefined || issue.input === null) {
          return { message: t("forms.validation.required") };
        }
        if (issue.expected === "int") {
          return { message: t("forms.validation.notAnInteger") };
        }
        if (issue.expected === "number") {
          return { message: t("forms.validation.notANumber") };
        }
        break;

      case "too_small": {
        const min = Number(issue.minimum);
        if (issue.origin === "string") {
          return {
            message:
              min <= 1
                ? t("forms.validation.required")
                : t("forms.validation.tooShort", { min }),
          };
        }
        if (issue.origin === "number" || issue.origin === "int") {
          return { message: t("forms.validation.tooSmall", { min }) };
        }
        if (issue.origin === "array") {
          return { message: t("forms.validation.pickAtLeastOne") };
        }
        break;
      }

      case "too_big": {
        const max = Number(issue.maximum);
        if (issue.origin === "string") {
          return { message: t("forms.validation.tooLong", { max }) };
        }
        if (
          issue.origin === "number" ||
          issue.origin === "int" ||
          issue.origin === "array"
        ) {
          return { message: t("forms.validation.tooBig", { max }) };
        }
        break;
      }

      case "custom":
        if (issue.params?.duplicateOptions) {
          return { message: t("forms.templateField.duplicateOptions") };
        }
        break;

      case "invalid_format":
        if (issue.format === "email") {
          return { message: t("forms.validation.invalidEmail") };
        }
        return { message: t("forms.validation.invalidFormat") };

      case "invalid_value":
        // Radix selects report "" when nothing has been chosen yet.
        return {
          message:
            issue.input === ""
              ? t("forms.validation.required")
              : t("forms.validation.invalidOption"),
        };
    }

    return { message: t("forms.validation.invalid") };
  };
}
