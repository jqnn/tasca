"use client";

import { useEffect } from "react";
import messages from "~/messages/en-US/errors.json";

/**
 * Last-resort boundary that replaces the root layout when it fails itself.
 * No providers (i18n, theme, tRPC) are available here, so it renders plain
 * markup with the default-locale texts and must include <html> and <body>.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-US">
      <body
        style={{
          display: "flex",
          minHeight: "100vh",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          padding: "1.5rem",
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700 }}>
          {messages.unexpected.title}
        </h1>
        <p style={{ opacity: 0.75 }}>{messages.cause.server}</p>
        {error.digest && (
          <p style={{ fontSize: "0.75rem" }}>
            {messages.id}{" "}
            <code style={{ userSelect: "all" }}>{error.digest}</code>
          </p>
        )}
        <button
          type="button"
          onClick={reset}
          style={{
            padding: "0.5rem 1rem",
            border: "1px solid currentColor",
            borderRadius: "0.375rem",
            background: "transparent",
            cursor: "pointer",
          }}
        >
          {messages.retry}
        </button>
      </body>
    </html>
  );
}
