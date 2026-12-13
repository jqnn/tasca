"use client";

import * as React from "react";
import type { Control } from "react-hook-form";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Switch } from "~/components/ui/switch";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { Settings } from "~/lib/settings";
import { cn } from "~/lib/utils";

type SettingsControl = Control<Settings>;
type KeysOfType<T> = {
  [K in keyof Settings]: Settings[K] extends T ? K : never;
}[keyof Settings];

/**
 * One row of a settings panel: label and explanation on the left, the
 * control on the right (stacked on small screens).
 */
function SettingRow({
  label,
  description,
  dimmed,
  children,
}: {
  label: string;
  description?: React.ReactNode;
  /** Visually de-emphasises a setting that currently has no effect. */
  dimmed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FormItem
      className={cn(
        "flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-8",
        dimmed && "opacity-60",
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <FormLabel className="text-sm font-medium">{label}</FormLabel>
        {description && (
          <FormDescription className="max-w-prose text-sm">
            {description}
          </FormDescription>
        )}
        <FormMessage className="text-xs" />
      </div>
      <div className="flex shrink-0 sm:justify-end sm:pt-0.5">{children}</div>
    </FormItem>
  );
}

export function SwitchSetting({
  control,
  name,
  label,
  description,
  dimmed,
}: {
  control: SettingsControl;
  name: KeysOfType<boolean>;
  label: string;
  description?: React.ReactNode;
  dimmed?: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <SettingRow label={label} description={description} dimmed={dimmed}>
          <FormControl>
            <Switch
              ref={field.ref}
              name={field.name}
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
            />
          </FormControl>
        </SettingRow>
      )}
    />
  );
}

export function SelectSetting({
  control,
  name,
  label,
  description,
  options,
}: {
  control: SettingsControl;
  name: KeysOfType<string>;
  label: string;
  description?: React.ReactNode;
  options: readonly { value: string; label: string }[];
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <SettingRow label={label} description={description}>
          <Select
            name={field.name}
            value={field.value as string}
            onValueChange={field.onChange}
          >
            <FormControl>
              <SelectTrigger
                ref={field.ref}
                onBlur={field.onBlur}
                className="w-full sm:w-64"
              >
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
      )}
    />
  );
}

export function NumberSetting({
  control,
  name,
  label,
  description,
  unit,
  min,
  max,
  dimmed,
  disabled,
}: {
  control: SettingsControl;
  name: KeysOfType<number>;
  label: string;
  description?: React.ReactNode;
  /** Shown after the input, e.g. "hours". */
  unit: string;
  min: number;
  max: number;
  dimmed?: boolean;
  disabled?: boolean;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const value = field.value as number | undefined;
        return (
          <SettingRow label={label} description={description} dimmed={dimmed}>
            <div className="flex items-center gap-2">
              <FormControl>
                <Input
                  ref={field.ref}
                  name={field.name}
                  onBlur={field.onBlur}
                  type="number"
                  inputMode="numeric"
                  min={min}
                  max={max}
                  step={1}
                  disabled={disabled}
                  className="w-28 tabular-nums"
                  value={
                    value === undefined || Number.isNaN(value) ? "" : value
                  }
                  onChange={(event) =>
                    field.onChange(
                      event.target.value === ""
                        ? undefined
                        : event.target.valueAsNumber,
                    )
                  }
                />
              </FormControl>
              <span className="text-muted-foreground text-sm">{unit}</span>
            </div>
          </SettingRow>
        );
      }}
    />
  );
}
