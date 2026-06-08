import { Check, Copy, Info, Lock, ShieldAlert, Terminal } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { CollapsibleCard } from "@/components/common/CollapsibleCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Lang = "curl" | "js" | "python";

/** Pretend-token used in all the placeholder examples. We never put a
 *  real token here — the admin pastes their own in afterwards. */
const SAMPLE_TOKEN = "hos_xxxxxxxxxxxxxxxxxxxx";

/** Example endpoint reachable by all three scopes. Picked deliberately
 *  so a quick read works for any token the admin just created. */
const SAMPLE_PATH = "/api/reception/rooms";

/** Per-scope rows for the capability table.  ``examples`` is shown
 *  inline as muted text so admins see "what can this scope actually do"
 *  without having to open the API reference. */
const SCOPES: Array<{
  scope: "read" | "write" | "admin";
  badgeClass: string;
  /** i18n key under pages.settings.integrations.usage.scopes. */
  i18nKey: string;
  examples: string[];
}> = [
  {
    scope: "read",
    badgeClass: "bg-info-100 text-info-800",
    i18nKey: "read",
    examples: [
      "GET /api/reception/rooms",
      "GET /api/room-service/orders",
      "GET /api/maintenance/requests",
    ],
  },
  {
    scope: "write",
    badgeClass: "bg-warning-100 text-warning-800",
    i18nKey: "write",
    examples: [
      "POST /api/reception/checkin",
      "POST /api/room-service/orders",
      "PATCH /api/maintenance/requests/{id}",
    ],
  },
  {
    scope: "admin",
    badgeClass: "bg-danger-100 text-danger-800",
    i18nKey: "admin",
    examples: [
      "POST /api/auth/users",
      "PATCH /api/admin/settings/{key}",
      "POST /api/admin/settings/backup-now",
    ],
  },
];

function buildSnippet(lang: Lang): string {
  const host =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://hotel.example.com";
  const url = `${host}${SAMPLE_PATH}`;
  switch (lang) {
    case "curl":
      return [
        `curl ${url} \\`,
        `  -H "Authorization: Bearer ${SAMPLE_TOKEN}" \\`,
        `  -H "Accept: application/json"`,
      ].join("\n");
    case "js":
      return [
        `const res = await fetch("${url}", {`,
        `  headers: {`,
        `    "Authorization": "Bearer ${SAMPLE_TOKEN}",`,
        `    "Accept": "application/json",`,
        `  },`,
        `});`,
        `const rooms = await res.json();`,
      ].join("\n");
    case "python":
      return [
        `import httpx`,
        ``,
        `r = httpx.get(`,
        `    "${url}",`,
        `    headers={"Authorization": "Bearer ${SAMPLE_TOKEN}"},`,
        `)`,
        `r.raise_for_status()`,
        `rooms = r.json()`,
      ].join("\n");
  }
}

interface CodeBlockProps {
  code: string;
  /** Used as the key for the "just copied" tick state. */
  id: string;
}

function CodeBlock({ code, id }: CodeBlockProps) {
  const { t } = useTranslation();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const justCopied = copiedId === id;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      toast.success(t("pages.settings.integrations.usage.copied", "Copied"));
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1500);
    } catch {
      toast.error(
        t("pages.settings.integrations.usage.copyFailed", "Clipboard blocked"),
      );
    }
  }

  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-md bg-muted p-3 pr-12 font-mono text-xs leading-relaxed">
        {code}
      </pre>
      <Button
        size="icon"
        variant="ghost"
        onClick={copy}
        className="absolute right-1 top-1 h-7 w-7"
        title={t("pages.settings.integrations.usage.copy", "Copy")}
      >
        {justCopied ? (
          <Check className="h-3.5 w-3.5 text-success-600" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </Button>
    </div>
  );
}

export function ApiTokensUsage() {
  const { t } = useTranslation();
  const [lang, setLang] = useState<Lang>("curl");

  const TABS: Array<{ id: Lang; label: string }> = [
    { id: "curl", label: "curl" },
    { id: "js", label: "JavaScript" },
    { id: "python", label: "Python" },
  ];

  const headerExample = `Authorization: Bearer ${SAMPLE_TOKEN}`;

  return (
    <CollapsibleCard
      storageKey="integrations.usage"
      title={
        <>
          <Terminal className="h-4 w-4" />
          {t(
            "pages.settings.integrations.usage.title",
            "How to use API tokens",
          )}
        </>
      }
    >
      {/* 1. Header format */}
      <div>
        <p className="mb-1.5 text-sm font-medium">
          {t(
            "pages.settings.integrations.usage.headerTitle",
            "Authorization header",
          )}
        </p>
        <CodeBlock id="header" code={headerExample} />
      </div>

      {/* 2. Language-tabbed code samples */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-sm font-medium">
            {t(
              "pages.settings.integrations.usage.sampleTitle",
              "Sample request",
            )}
          </p>
          <div className="flex gap-1 rounded-md border bg-background p-0.5">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLang(tab.id)}
                className={cn(
                  "rounded px-2 py-0.5 text-xs",
                  lang === tab.id
                    ? "bg-navy-900 text-white"
                    : "text-muted-foreground hover:bg-accent",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <CodeBlock id={`sample-${lang}`} code={buildSnippet(lang)} />
        <p className="mt-1 text-[11px] text-muted-foreground">
          {t(
            "pages.settings.integrations.usage.replaceHint",
            'Replace "{{placeholder}}" with the token shown right after you click Add.',
            { placeholder: SAMPLE_TOKEN },
          )}
        </p>
      </div>

      {/* 3. Scope reference table */}
      <div>
        <p className="mb-1.5 text-sm font-medium">
          {t(
            "pages.settings.integrations.usage.scopesTitle",
            "What each scope can do",
          )}
        </p>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="w-24 px-3 py-2 font-medium">
                  {t("pages.settings.integrations.usage.scopeCol", "Scope")}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t(
                    "pages.settings.integrations.usage.canDoCol",
                    "What it allows",
                  )}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t(
                    "pages.settings.integrations.usage.examplesCol",
                    "Example endpoints",
                  )}
                </th>
              </tr>
            </thead>
            <tbody>
              {SCOPES.map((row) => (
                <tr key={row.scope} className="border-t">
                  <td className="px-3 py-2 align-top">
                    <Badge className={cn(row.badgeClass, "hover:bg-current/0")}>
                      {row.scope}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 align-top text-sm">
                    {t(
                      `pages.settings.integrations.usage.scopes.${row.i18nKey}`,
                    )}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <ul className="space-y-0.5">
                      {row.examples.map((ex) => (
                        <li
                          key={ex}
                          className="font-mono text-[11px] text-muted-foreground"
                        >
                          {ex}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Security and lifecycle notes */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-navy-900">
            <ShieldAlert className="h-3.5 w-3.5 text-danger-600" />
            {t("pages.settings.integrations.usage.tipShownOnce", "Shown once")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              "pages.settings.integrations.usage.tipShownOnceText",
              "The full secret is shown right after creation. Lost it? Revoke and create a new one — you can't recover an old token.",
            )}
          </p>
        </div>
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-navy-900">
            <Lock className="h-3.5 w-3.5 text-warning-700" />
            {t("pages.settings.integrations.usage.tipExpiry", "Set an expiry")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              "pages.settings.integrations.usage.tipExpiryText",
              'Prefer 90 days or less. Expired tokens still appear in the list with status "expired" so you can rotate them.',
            )}
          </p>
        </div>
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-navy-900">
            <Info className="h-3.5 w-3.5 text-info-600" />
            {t("pages.settings.integrations.usage.tipLastUsed", "Last used")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              "pages.settings.integrations.usage.tipLastUsedText",
              'The list updates the "Last used" column on every authenticated call — handy for spotting unused tokens to clean up.',
            )}
          </p>
        </div>
      </div>
    </CollapsibleCard>
  );
}
