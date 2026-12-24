"use client";

import React, {
  type ChangeEvent,
  type ComponentProps,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslations } from "next-intl";
import { Input } from "./ui/input";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { cn } from "~/lib/utils";

interface Item {
  id: number;
  name: string;
}

interface SearchDropdownProps<TData extends Item> {
  data: TData[];
  label: string;
  setSelected: (value: Item) => void;
  /** Id of the text input; generated when omitted. */
  id?: string;
  placeholder?: string;
  /** Number of characters needed before suggestions are shown. */
  minQueryLength?: number;
  /** Called with the trimmed input, e.g. to load `data` from the server. */
  onQueryChange?: (query: string) => void;
  /**
   * Filter `data` by the input on the client (default). Disable it when
   * `data` already is the server's answer for the current query.
   */
  filter?: boolean;
  /**
   * State of loading `data`, so the list can say that it is still searching
   * or that it failed instead of claiming there are no results.
   */
  status?: "ready" | "loading" | "error";
  onRetry?: () => void;
  /** Extra ARIA state forwarded to the input (e.g. from a form field). */
  inputProps?: Pick<
    ComponentProps<"input">,
    "aria-invalid" | "aria-describedby" | "aria-required" | "onBlur" | "name"
  >;
}

/**
 * Autocomplete following the WAI-ARIA "combobox with listbox popup" pattern:
 * the input keeps focus, ArrowUp/ArrowDown move the active option
 * (`aria-activedescendant`), Enter selects it and Escape closes the list.
 */
export default function SearchDropdown<TData extends Item>({
  data,
  label,
  setSelected,
  id,
  placeholder,
  minQueryLength = 2,
  onQueryChange,
  filter = true,
  status = "ready",
  onRetry,
  inputProps,
}: SearchDropdownProps<TData>) {
  const t = useTranslations("components.search");
  const tErrors = useTranslations("errors");
  const baseId = useId();
  const inputId = id ?? `${baseId}-input`;
  const labelId = `${baseId}-label`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const listRef = useRef<HTMLUListElement>(null);

  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const query = search.trim().toLowerCase();
  const results = useMemo(
    () =>
      query.length < minQueryLength
        ? []
        : filter
          ? data.filter((item) => item.name.toLowerCase().includes(query))
          : data,
    [data, query, minQueryLength, filter],
  );
  const expanded = open && results.length > 0;
  // not after choosing an item: the text then is its name
  const showMessage =
    open &&
    query.length >= minQueryLength &&
    results.length === 0 &&
    query !== chosen.trim().toLowerCase();
  const message =
    status === "loading"
      ? t("searching")
      : status === "error"
        ? t("failed")
        : t("noResults", { query: search.trim() });
  const activeDescendant =
    expanded && activeIndex >= 0 && activeIndex < results.length
      ? optionId(activeIndex)
      : undefined;

  useEffect(() => {
    onQueryChange?.(search.trim());
  }, [search, onQueryChange]);

  useEffect(() => {
    if (!activeDescendant) return;
    listRef.current
      ?.querySelector(`[id="${activeDescendant}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeDescendant]);

  const handleSelect = (item: Item) => {
    setSelected(item);
    setSearch(item.name);
    setChosen(item.name);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown": {
        if (results.length === 0) return;
        event.preventDefault();
        setOpen(true);
        setActiveIndex((index) =>
          !expanded || index >= results.length - 1 ? 0 : index + 1,
        );
        break;
      }
      case "ArrowUp": {
        if (results.length === 0) return;
        event.preventDefault();
        setOpen(true);
        setActiveIndex((index) =>
          !expanded || index <= 0 ? results.length - 1 : index - 1,
        );
        break;
      }
      case "Enter": {
        const item = expanded ? results[activeIndex] : undefined;
        if (!item) return;
        // Select the option instead of submitting the surrounding form.
        event.preventDefault();
        handleSelect(item);
        break;
      }
      case "Escape": {
        if (expanded) {
          event.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
        } else if (search) {
          event.preventDefault();
          setSearch("");
        }
        break;
      }
    }
  };

  return (
    <div className="relative w-full">
      <div className="grid w-full gap-1.5">
        <Label id={labelId} htmlFor={inputId}>
          {label}
        </Label>
        <Input
          {...inputProps}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendant}
          autoComplete="off"
          placeholder={placeholder ?? t("placeholder")}
          value={search}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setSearch(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={(e) => {
            setOpen(false);
            setActiveIndex(-1);
            inputProps?.onBlur?.(e);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      <ul
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-labelledby={labelId}
        hidden={!expanded}
        className="bg-popover text-popover-foreground absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border shadow"
      >
        {results.map((item, index) => (
          <li
            key={item.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            // Keep focus in the input so the combobox stays the focus owner.
            onMouseDown={(e) => e.preventDefault()}
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => handleSelect(item)}
            className={cn(
              "cursor-pointer px-4 py-2 wrap-anywhere",
              index === activeIndex && "bg-secondary",
            )}
          >
            {item.name}
          </li>
        ))}
      </ul>

      {showMessage && (
        <div className="bg-popover text-muted-foreground absolute z-10 mt-1 flex w-full flex-wrap items-center gap-x-2 rounded-lg border px-4 py-2 text-sm shadow">
          <span className="min-w-0 wrap-anywhere">{message}</span>
          {status === "error" && onRetry && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-6 px-0"
              // keep focus in the input, or the list closes before the click
              onMouseDown={(e) => e.preventDefault()}
              onClick={onRetry}
            >
              {tErrors("retry")}
            </Button>
          )}
        </div>
      )}

      <div aria-live="polite" role="status" className="sr-only">
        {showMessage
          ? message
          : expanded
            ? t("results", { count: results.length })
            : ""}
      </div>
    </div>
  );
}
