"use client";

import * as React from "react";
import FieldInput from "~/components/instance/field-input";
import type { ProcessFieldItem } from "~/types/api";

export default function ProcessFieldsContainer({
  instances,
  disabled,
}: {
  instances: ProcessFieldItem[];
  disabled: boolean;
}) {
  const fields = React.useMemo(
    () => [...instances].sort((a, b) => a.field.order - b.field.order),
    [instances],
  );

  return (
    <div className="grid w-full grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
      {fields.map((field) => (
        <FieldInput
          key={field.id}
          field={field.field}
          instance={field}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
