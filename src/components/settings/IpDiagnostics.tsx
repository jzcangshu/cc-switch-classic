import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Activity, Globe, Loader2, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useGlobalProxyUrl } from "@/hooks/useGlobalProxy";
import { diagnoseIp, type IpReport } from "@/lib/api/globalProxy";
import { cn } from "@/lib/utils";
import { SettingsCard, SettingsRow } from "./SettingsLayout";

const key = (name: string) => `settings.ipDiagnostics.${name}`;

type Field = [name: string, value: string | null | undefined];

/**
 * IP 诊断（内核 4.0.44）：与「路由」页其它分节同一套手风琴（图标 + 标题 + 一句说明，
 * 默认收起）。文案沿用上游，长规则收进「?」，结果按设置页的一行一项排版。
 */
export function IpDiagnostics() {
  const { t } = useTranslation();
  const { data: savedUrl, isLoading, isError } = useGlobalProxyUrl();
  const [route, setRoute] = useState("saved");
  const [customUrl, setCustomUrl] = useState("");
  const url = route === "saved" ? (savedUrl ?? "") : customUrl;
  const routeNote = !url.trim() ? "systemRoute" : "explicitRoute";
  const savedRouteBlocked = route === "saved" && (isLoading || isError);

  return (
    <Accordion type="multiple" defaultValue={[]} className="w-full">
      <AccordionItem
        value="ipDiagnostics"
        className="overflow-hidden rounded-xl glass-card"
      >
        <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50 data-[state=open]:bg-muted/50">
          <div className="flex items-center gap-3">
            <Radar className="h-5 w-5 text-indigo-500" />
            <div className="min-w-0 text-left">
              <div className="text-base font-semibold">{t(key("title"))}</div>
              <p className="text-sm font-normal text-muted-foreground">
                {t(key("summary"))}
              </p>
            </div>
          </div>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 border-t border-border/50 px-6 pb-6 pt-4">
          <SettingsCard>
            <SettingsRow
              icon={<Globe className="h-4 w-4 text-blue-500" />}
              label={t(key("route"))}
              description={t(key(routeNote))}
              help={{ title: t(key("title")), body: t(key("exitScope")) }}
              htmlFor="ip-diagnostics-route"
              control={
                <Select value={route} onValueChange={setRoute}>
                  <SelectTrigger
                    id="ip-diagnostics-route"
                    className="w-[200px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="saved">{t(key("saved"))}</SelectItem>
                    <SelectItem value="custom">{t(key("custom"))}</SelectItem>
                  </SelectContent>
                </Select>
              }
            >
              {route === "custom" && (
                <Input
                  type="password"
                  autoComplete="off"
                  aria-label={t(key("proxyUrl"))}
                  placeholder="http://proxy.example:8080 / socks5h://proxy.example:1080"
                  value={customUrl}
                  onChange={(event) => setCustomUrl(event.target.value)}
                />
              )}
              {isError && route === "saved" && (
                <p role="alert" className="text-caption text-destructive">
                  {t(key("settingsError"))}
                </p>
              )}
            </SettingsRow>
            <DiagnosticRun
              key={`${route}:${url}`}
              url={url}
              disabled={savedRouteBlocked}
            />
          </SettingsCard>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

// Changing routes remounts the run so a late response cannot label a new route.
function DiagnosticRun({ url, disabled }: { url: string; disabled: boolean }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    report: IpReport;
    checkedAt: string;
  } | null>(null);
  const [error, setError] = useState("");
  const label = (name: string) => t(key(name));
  const unknown = label("unknown");

  const run = async () => {
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const report = await diagnoseIp(url);
      setResult({ report, checkedAt: new Date().toLocaleString() });
    } catch (reason) {
      setError(label(reason === "invalidProxy" ? "invalidProxy" : "failed"));
    } finally {
      setBusy(false);
    }
  };

  const report = result?.report;
  const location = report?.location;
  const observedIps =
    report?.samples.flatMap((sample) => sample.ip ?? []) ?? [];
  const locationFields: Field[] = location
    ? [
        ["locationIp", location.ip],
        ["country", location.country],
        ["region", location.region],
        ["city", location.city],
        [
          "asn",
          location.connection?.asn != null
            ? `AS${location.connection.asn}`
            : null,
        ],
        ["isp", location.connection?.isp],
        ["organization", location.connection?.org],
        ["exitTimezone", location.timezone?.id],
        ["utcOffset", location.timezone?.utc],
      ]
    : [];
  const fields: Field[] = [
    ...locationFields,
    ["localTimezone", Intl.DateTimeFormat().resolvedOptions().timeZone],
  ];
  const verdict = observedIps.length < 2 ? "incomplete" : null;

  return (
    <>
      <SettingsRow
        icon={<Activity className="h-4 w-4 text-indigo-500" />}
        label={label("actionLabel")}
        description={label("actionHint")}
        help={{ title: label("actionLabel"), body: label("privacy") }}
        control={
          <Button onClick={() => void run()} disabled={disabled || busy}>
            {busy && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {label(busy ? "running" : "run")}
          </Button>
        }
      />
      {error && (
        <div role="alert" className="px-4 pb-3 text-caption text-destructive">
          {error}
        </div>
      )}
      {result && (
        <div aria-live="polite" className="divide-y divide-border">
          <SettingsRow
            label={label("checkedAt")}
            control={
              <span className="text-caption tabular-nums text-fg-2">
                {result.checkedAt}
              </span>
            }
          />
          {result.report.samples.map((sample) => (
            <SettingsRow
              key={sample.source}
              label={sample.source}
              control={
                <span className="text-caption text-fg-2">
                  <span className="font-mono text-fg-1">
                    {sample.ip ??
                      label(`errors.${sample.error ?? "unavailable"}`)}
                  </span>
                  {sample.ip && ` (${sample.latencyMs} ms)`}
                </span>
              }
            />
          ))}
          <SettingsRow
            label={label("verdict")}
            control={
              <span className="flex items-center gap-1.5 text-caption text-fg-2">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    verdict === "incomplete"
                      ? "bg-amber-500"
                      : new Set(observedIps).size === 1
                        ? "bg-emerald-500"
                        : "bg-amber-500",
                  )}
                />
                {label(
                  verdict ??
                    (new Set(observedIps).size === 1
                      ? "consistent"
                      : "different"),
                )}
              </span>
            }
          />
          <div className="px-4 py-3">
            <dl className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-caption">
              {fields.map(([name, value]) => (
                <div
                  key={name}
                  className="flex items-baseline justify-between gap-3 border-b border-border/40 pb-1.5"
                >
                  <dt className="shrink-0 text-fg-2">{label(name)}</dt>
                  <dd
                    className="min-w-0 truncate text-right text-fg-1"
                    title={String(value ?? "")}
                  >
                    {value || unknown}
                  </dd>
                </div>
              ))}
            </dl>
            {result.report.locationError && (
              <p role="status" className="mt-2 text-caption text-fg-2">
                {label("locationError")}:{" "}
                {label(`errors.${result.report.locationError}`)}
              </p>
            )}
            {location && (
              <p className="mt-2 text-caption text-fg-3">
                {label("locationSource")}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
