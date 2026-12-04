import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { providersApi, settingsApi } from "@/lib/api";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Github,
  Globe,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { getVersion } from "@tauri-apps/api/app";
import { useUpdate } from "@/contexts/UpdateContext";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { WhatsNewDialog } from "@/components/WhatsNewDialog";
import { WHATS_NEW_ENTRIES, entriesUpTo } from "@/lib/whatsNew";
import ccswitchLogo from "@/assets/icons/logo.svg";
import { extractErrorMessage } from "@/utils/errorUtils";
import { REPO_URL, RELEASES_URL } from "@/lib/repo";
import { CLASSIC_VERSION } from "@/lib/classicVersion";
import { AppsPage } from "@/components/apps/AppsPage";

// 仓库与版本常量统一来自 lib/repo.ts 与 lib/classicVersion.ts

interface AboutSectionProps {
  isPortable: boolean;
  autoUpdateEnabled?: boolean;
  onAutoSave?: (updates: { autoUpdateEnabled: boolean }) => Promise<boolean>;
}

// 应用自身版本（getVersion，本地毫秒级、无网络）也缓存一份，纯为重挂时免去 loading 闪烁。
let appVersionCache: string | null = null;

// 邀 Star 条关掉后记在本机（纯界面偏好，不进库、不随云同步）
const STAR_PROMPT_DISMISSED_KEY = "ccswitch:about:starPromptDismissed";

function readStarPromptDismissed(): boolean {
  try {
    return localStorage.getItem(STAR_PROMPT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 设置 → 关于：沿用第四版的单卡片版式（版本、便携模式、检查更新 / 安装并重启、项目链接），
 * 品牌与版本数据保留 Classic 身份。
 */
export function AboutSection({
  isPortable,
  autoUpdateEnabled = false,
  onAutoSave,
}: AboutSectionProps) {
  const { t } = useTranslation();
  // 惰性初始化自模块缓存：重挂时首帧即渲染上次的值，避免 loading 闪烁；首次挂载缓存
  // 为空则回退到原始初值（null / loading）。
  const [version, setVersion] = useState<string | null>(() => appVersionCache);
  const [isLoadingVersion, setIsLoadingVersion] = useState(
    () => appVersionCache === null,
  );
  const [isDownloading, setIsDownloading] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [starPromptDismissed, setStarPromptDismissed] = useState(
    readStarPromptDismissed,
  );
  const recentEntries = useMemo(
    () => entriesUpTo(WHATS_NEW_ENTRIES, CLASSIC_VERSION),
    [] as const,
  );

  const {
    hasUpdate,
    updateInfo,
    checkUpdate,
    resetDismiss,
    isChecking,
    autoUpdateSupported,
    autoUpdateDownloading,
    readyUpdate,
    refreshAutoUpdate,
    startAutoDownload,
  } = useUpdate();

  const handleAutoUpdateChange = useCallback(
    async (enabled: boolean) => {
      if (!onAutoSave) return;
      const saved = await onAutoSave({ autoUpdateEnabled: enabled });
      if (!saved) return;
      // 关掉即视为不要已下好的包（后端不再报），打开就马上在后台下一次
      await refreshAutoUpdate();
      // 托盘里的「重启并更新」跟着开关出现 / 消失
      providersApi.updateTrayMenu().catch(console.error);
      if (enabled) void startAutoDownload();
    },
    [onAutoSave, refreshAutoUpdate, startAutoDownload],
  );

  useEffect(() => {
    let active = true;
    const loadAppVersion = async () => {
      try {
        const appVersion = await getVersion();
        appVersionCache = appVersion;
        if (active) {
          setVersion(appVersion);
        }
      } catch (error) {
        console.error("[AboutSection] Failed to load app version", error);
        if (active) {
          setVersion(null);
        }
      } finally {
        if (active) {
          setIsLoadingVersion(false);
        }
      }
    };

    void loadAppVersion();
    return () => {
      active = false;
    };
  }, []);

  const handleOpenReleaseNotes = useCallback(async () => {
    try {
      // Release tag 用 Classic 版本号：可用更新给它的版本，否则给当前
      // Classic 版本。getVersion() 是内核版本（tauri.conf），classic 仓库
      // 里没有对应 tag，拼上去会 404。
      const targetVersion = updateInfo?.availableVersion ?? CLASSIC_VERSION;
      const displayVersion = targetVersion.startsWith("v")
        ? targetVersion
        : targetVersion
          ? `v${targetVersion}`
          : "";

      await settingsApi.openExternal(
        displayVersion ? `${RELEASES_URL}/tag/${displayVersion}` : RELEASES_URL,
      );
    } catch (error) {
      console.error("[AboutSection] Failed to open release notes", error);
      toast.error(t("settings.openReleaseNotesFailed"));
    }
  }, [t, updateInfo?.availableVersion]);

  const handleOpenGithub = useCallback(() => {
    void settingsApi.openExternal(REPO_URL);
  }, []);

  const handleDismissStarPrompt = useCallback(() => {
    setStarPromptDismissed(true);
    try {
      localStorage.setItem(STAR_PROMPT_DISMISSED_KEY, "1");
    } catch {
      // 存不下就只在本次会话里隐藏
    }
  }, []);

  const handleCheckUpdate = useCallback(async () => {
    if (hasUpdate) {
      if (isPortable) {
        try {
          await settingsApi.openPortableUpdateDownload(
            updateInfo?.availableVersion ?? "",
          );
        } catch (error) {
          console.error("[AboutSection] Portable update failed", error);
        }
        return;
      }

      setIsDownloading(true);
      try {
        resetDismiss();
        const installed = await settingsApi.installUpdateAndRestart();
        if (!installed) {
          toast.success(t("settings.upToDate"), { closeButton: true });
        }
      } catch (error) {
        console.error("[AboutSection] Update failed", error);
        toast.error(t("settings.updateFailed"), {
          description: extractErrorMessage(error) || undefined,
          closeButton: true,
        });
        try {
          await settingsApi.checkUpdates();
        } catch (fallbackError) {
          console.error(
            "[AboutSection] Failed to open fallback updater",
            fallbackError,
          );
        }
      } finally {
        setIsDownloading(false);
      }
      return;
    }

    try {
      const available = await checkUpdate();
      if (!available) {
        toast.success(t("settings.upToDate"), { closeButton: true });
      }
    } catch (error) {
      console.error("[AboutSection] Check update failed", error);
      toast.error(t("settings.checkUpdateFailed"), {
        description: extractErrorMessage(error) || undefined,
        closeButton: true,
      });
    }
  }, [
    checkUpdate,
    hasUpdate,
    isPortable,
    resetDismiss,
    t,
    updateInfo?.availableVersion,
  ]);

  const displayVersion = version ?? t("common.unknown");

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h3 className="text-sm font-medium">{t("common.about")}</h3>
        <p className="text-xs text-muted-foreground">
          {t("settings.aboutHint")}
        </p>
      </header>

      <div className="divide-y divide-border overflow-hidden rounded-panel border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          <img
            src={ccswitchLogo}
            alt=""
            draggable={false}
            className="h-10 w-10 shrink-0 p-1"
          />
          <div className="min-w-0 flex-1">
            <div className="text-title text-fg-1">CC Switch Classic</div>
            <div className="flex flex-wrap items-center gap-2 text-caption text-fg-2">
              <span className="tabular-nums">
                {t("common.version")} v{CLASSIC_VERSION}
              </span>
              {isLoadingVersion ? (
                <span className="flex items-center gap-1">
                  {t("settings.coreVersion")}
                  <Loader2 className="h-3 w-3 animate-spin" />
                </span>
              ) : (
                <span className="tabular-nums">
                  {t("settings.coreVersion")} v{displayVersion}
                </span>
              )}
              {isPortable && (
                <Badge
                  variant="secondary"
                  className="gap-1 px-1.5 py-0 text-badge"
                >
                  <Info className="h-3 w-3" />
                  {t("settings.portableMode")}
                </Badge>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant={hasUpdate ? "solid" : "neutral"}
            size="regular"
            onClick={handleCheckUpdate}
            disabled={isChecking || isDownloading}
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("settings.updating")}
              </>
            ) : hasUpdate ? (
              <>
                <Download className="h-3.5 w-3.5" />
                {t("settings.updateTo", {
                  version: updateInfo?.availableVersion ?? "",
                })}
              </>
            ) : isChecking ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                {t("settings.checking")}
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                {t("settings.checkForUpdates")}
              </>
            )}
          </Button>
        </div>

        {hasUpdate && updateInfo && (
          <div className="space-y-1 px-5 py-4 text-body">
            <p className="font-medium text-fg-1">
              {t("settings.updateAvailable", {
                version: updateInfo.availableVersion,
              })}
            </p>
            {updateInfo.notes && (
              <p className="line-clamp-3 text-fg-2">{updateInfo.notes}</p>
            )}
            {isPortable && (
              <p className="text-fg-2">{t("settings.portableUpdateHint")}</p>
            )}
            {/* 开关开着时说明后台下载到哪一步了，不然看上去和没开一样 */}
            {autoUpdateEnabled && autoUpdateSupported && !isPortable && (
              <>
                {readyUpdate?.version === updateInfo.availableVersion ? (
                  <p className="flex items-center gap-1.5 text-fg-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success-text" />
                    {t("autoUpdate.downloadedInline")}
                  </p>
                ) : autoUpdateDownloading ? (
                  <p className="flex items-center gap-1.5 text-fg-2">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    {t("autoUpdate.downloadingInline")}
                  </p>
                ) : null}
              </>
            )}
          </div>
        )}

        {onAutoSave && (
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="text-body text-fg-1">
                {t("autoUpdate.toggle")}
              </div>
              <p className="text-caption text-fg-2">
                {/* 灰掉的开关要写明为什么用不了 */}
                {autoUpdateSupported
                  ? t("autoUpdate.toggleHelp")
                  : t("autoUpdate.unsupported")}
              </p>
            </div>
            <Switch
              checked={autoUpdateEnabled && autoUpdateSupported}
              disabled={!autoUpdateSupported}
              onCheckedChange={(value) => void handleAutoUpdateChange(value)}
              aria-label={t("autoUpdate.toggle")}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 px-5 py-4">
          {starPromptDismissed && (
            <Button
              type="button"
              variant="neutral"
              size="compact"
              onClick={handleOpenGithub}
            >
              <Github className="h-3.5 w-3.5" />
              {t("settings.github")}
            </Button>
          )}
          <Button
            type="button"
            variant="neutral"
            size="compact"
            onClick={() => settingsApi.openExternal("https://ccswitch.io")}
          >
            <Globe className="h-3.5 w-3.5" />
            {t("settings.officialWebsite")}
          </Button>
          <Button
            type="button"
            variant="neutral"
            size="compact"
            onClick={handleOpenReleaseNotes}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {t("settings.releaseNotes")}
          </Button>
          {recentEntries.length > 0 && (
            <Button
              type="button"
              variant="neutral"
              size="compact"
              onClick={() => setWhatsNewOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t("whatsNew.recentTitle")}
            </Button>
          )}
        </div>

        {/* 邀 Star 单独占一行，按钮即 GitHub 入口；关掉后链接行补回 GitHub 按钮 */}
        {!starPromptDismissed && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-action-soft py-3.5 ps-5 pe-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Star
                aria-hidden="true"
                className="h-5 w-5 shrink-0 animate-[spin_6s_linear_infinite] fill-amber-500 text-amber-500 motion-reduce:animate-none"
              />
              <p className="min-w-0 text-body text-fg-1">
                {t("settings.starPrompt")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="neutral"
                size="compact"
                onClick={handleOpenGithub}
              >
                <Github className="h-3.5 w-3.5" />
                {t("settings.starOnGithub")}
              </Button>
              <Button
                type="button"
                variant="quiet"
                size="icon-compact"
                onClick={handleDismissStarPrompt}
                aria-label={t("common.close")}
                title={t("common.close")}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* 本地环境检查（第三版形态）：应用安装与升级管理直接内嵌在本页 */}
      <section className="rounded-panel border border-border">
        <div className="px-5 pt-4">
          <h3 className="m-0 text-sm font-medium">
            {t("settings.localEnvCheck")}
          </h3>
          <p className="mb-2 text-xs text-muted-foreground">
            {t("settings.oneClickInstallHint")}
          </p>
        </div>
        <AppsPage embedded />
      </section>

      <WhatsNewDialog
        open={whatsNewOpen}
        onClose={() => setWhatsNewOpen(false)}
        entries={recentEntries}
      />
    </div>
  );
}
