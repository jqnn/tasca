"use client";

import * as React from "react";
import FieldInput from "~/components/instance/field-input";
import type { ProcessFieldItem } from "~/types/api";

export default function ProcessFieldsContainer({
  fields,
  disabled,
}: {
  fields: ProcessFieldItem[];
  disabled: boolean;
}) {
  const sorted = React.useMemo(
    () => [...fields].sort((a, b) => a.order - b.order || a.id - b.id),
    [fields],
  );

  return (
    <div className="grid w-full grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
      {sorted.map((field) => (
        <FieldInput key={field.id} field={field} disabled={disabled} />
      ))}
    </div>
  );
}
