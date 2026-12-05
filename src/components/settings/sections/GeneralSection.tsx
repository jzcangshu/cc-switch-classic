import { resolveProviderGroupingMode } from "@/lib/providerGroups";
import { useTranslation } from "react-i18next";
import {
  AppWindow,
  ArrowLeftRight,
  EyeOff,
  Gauge,
  Languages,
  Layers,
  Monitor,
  Moon,
  Palette,
  PanelBottom,
  Power,
  RefreshCw,
  Rows3,
  Sun,
  Terminal,
  Waypoints,
  ZoomIn,
} from "lucide-react";
import type { SettingsFormState } from "@/hooks/useSettings";
import { LANGUAGES, type Language } from "@/i18n/languages";
import { useTheme } from "@/components/theme-provider";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ToggleRow } from "@/components/ui/toggle-row";
import { isLinux, isMac } from "@/lib/platform";
import {
  setDensity,
  setZoom,
  useInterfacePrefs,
  ZOOM_LEVELS,
  type Density,
  type ZoomLevel,
} from "@/lib/interfacePrefs";
import { AppVisibilitySettings } from "@/components/settings/AppVisibilitySettings";
import { TerminalSelect } from "@/components/settings/TerminalSettings";
import { SkillsStorageSettings } from "@/components/skills/SkillsStorageSheet";
import { CodexAuthSettings } from "@/components/settings/CodexAuthSettings";
import type { CodexQuotaThresholdDraft } from "@/components/settings/CodexQuotaProtectionSettings";
import type { SkillStorageLocation } from "@/types";
import {
  SettingsBlock,
  SettingsCard,
  SettingsRow,
  SettingsSwitchRow,
} from "@/components/settings/SettingsLayout";

interface GeneralSectionProps {
  settings: SettingsFormState;
  onAutoSave: (updates: Partial<SettingsFormState>) => Promise<boolean>;
  savedCodexConfigDir?: string;
  onStorageMigrated: (location: SkillStorageLocation) => void;
  /** 额度阈值草稿由设置页持有：切分区会卸载本节，草稿不能只存在本节里 */
  quotaDraft?: CodexQuotaThresholdDraft;
  onQuotaDraftChange?: (draft: CodexQuotaThresholdDraft) => void;
}

/**
 * 通用设置（第三版小节形态，v4.0.44 起统一版式）：每个小节 = 分节标题 + 一张卡片，
 * 卡片里一行一项（图标 + 名称 + 右侧控件），说明收进名称旁的「?」。灰色说明保持
 * v3.20.4 的克制风格，不长篇展开。
 */
export function GeneralSection({
  settings,
  onAutoSave,
  savedCodexConfigDir,
  onStorageMigrated,
  quotaDraft,
  onQuotaDraftChange,
}: GeneralSectionProps) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { density, zoom } = useInterfacePrefs();
  const shortcut = isMac() ? "⌘" : "Ctrl";

  return (
    <>
      <SettingsBlock title={t("settings.general.appearance")}>
        <SettingsCard>
          <SettingsRow
            icon={<Languages className="h-4 w-4 text-blue-500" />}
            label={t("settings.language")}
            help={{
              title: t("settings.language"),
              body: t("settings.languageHint"),
            }}
            control={
              <SegmentedControl<Language>
                size="sm"
                aria-label={t("settings.language")}
                value={settings.language as Language}
                onValueChange={(language) => void onAutoSave({ language })}
                items={LANGUAGES.map((language) => ({
                  value: language.id,
                  label: t(language.labelKey),
                }))}
              />
            }
          />
          <SettingsRow
            icon={<Palette className="h-4 w-4 text-violet-500" />}
            label={t("settings.theme")}
            help={{ title: t("settings.theme"), body: t("settings.themeHint") }}
            control={
              <SegmentedControl
                size="sm"
                aria-label={t("settings.theme")}
                value={theme}
                onValueChange={setTheme}
                items={[
                  {
                    value: "light",
                    label: t("settings.themeLight"),
                    icon: Sun,
                  },
                  {
                    value: "dark",
                    label: t("settings.themeDark"),
                    icon: Moon,
                  },
                  {
                    value: "system",
                    label: t("settings.themeSystem"),
                    icon: Monitor,
                  },
                ]}
              />
            }
          />
          <SettingsRow
            icon={<Gauge className="h-4 w-4 text-emerald-500" />}
            label={t("settings.general.quotaDisplay")}
            help={{
              title: t("settings.general.quotaDisplay"),
              body: t("settings.general.quotaDisplayHelp"),
            }}
            control={
              <SegmentedControl
                size="sm"
                aria-label={t("settings.general.quotaDisplay")}
                value={settings.quotaDisplay ?? "used"}
                onValueChange={(quotaDisplay) =>
                  void onAutoSave({ quotaDisplay })
                }
                items={[
                  {
                    value: "left",
                    label: t("settings.general.quotaDisplayLeft"),
                  },
                  {
                    value: "used",
                    label: t("settings.general.quotaDisplayUsed"),
                  },
                ]}
              />
            }
          />
          <SettingsRow
            icon={<Rows3 className="h-4 w-4 text-amber-500" />}
            label={t("settings.general.density")}
            help={{
              title: t("settings.general.density"),
              body: t("settings.general.densityHelp"),
            }}
            control={
              <SegmentedControl<Density>
                size="sm"
                aria-label={t("settings.general.density")}
                value={density}
                onValueChange={setDensity}
                items={[
                  {
                    value: "compact",
                    label: t("settings.general.densityCompact"),
                  },
                  {
                    value: "comfortable",
                    label: t("settings.general.densityComfortable"),
                  },
                ]}
              />
            }
          />
          <SettingsRow
            icon={<ZoomIn className="h-4 w-4 text-cyan-500" />}
            label={t("settings.general.zoom")}
            help={{
              title: t("settings.general.zoom"),
              body: t("settings.general.zoomHelp", { shortcut }),
            }}
            control={
              <SegmentedControl<`${ZoomLevel}`>
                size="sm"
                aria-label={t("settings.general.zoom")}
                value={`${zoom}`}
                onValueChange={(value) => setZoom(Number(value) as ZoomLevel)}
                items={ZOOM_LEVELS.map((level) => ({
                  value: `${level}` as const,
                  label: `${Math.round(level * 100)}%`,
                }))}
              />
            }
          />
        </SettingsCard>
      </SettingsBlock>

      <SettingsBlock title={t("settings.general.sidebarAndHeader")}>
        <SettingsCard>
          <SettingsSwitchRow
            icon={<ArrowLeftRight className="h-4 w-4 text-blue-500" />}
            label={t("settings.appVisibility.showProfileSwitcher")}
            description={t(
              "settings.appVisibility.showProfileSwitcherDescription",
            )}
            checked={settings.showProfileSwitcher ?? false}
            onCheckedChange={(value) =>
              void onAutoSave({ showProfileSwitcher: value })
            }
          />
          <SettingsSwitchRow
            icon={<Waypoints className="h-4 w-4 text-violet-500" />}
            label={t("settings.appVisibility.showModeSwitcher")}
            description={t(
              "settings.appVisibility.showModeSwitcherDescription",
            )}
            checked={settings.showModeSwitcher ?? true}
            onCheckedChange={(value) =>
              void onAutoSave({ showModeSwitcher: value })
            }
          />
        </SettingsCard>
      </SettingsBlock>

      <SettingsBlock
        title={t("settings.appVisibility.title")}
        help={{
          title: t("settings.appVisibility.title"),
          body: t("settings.appVisibility.description"),
        }}
      >
        <SettingsCard>
          <AppVisibilitySettings
            settings={settings}
            onChange={(updates) => void onAutoSave(updates)}
          />
        </SettingsCard>
      </SettingsBlock>

      <SettingsBlock title={t("providerGroups.settingTitle")}>
        <SettingsCard>
          <SettingsRow
            icon={<Layers className="h-4 w-4 text-sky-500" />}
            label={t("settings.general.groupingMode")}
            help={{
              title: t("providerGroups.settingTitle"),
              body: t("providerGroups.modeHelp"),
            }}
            control={
              <SegmentedControl
                size="sm"
                aria-label={t("providerGroups.settingTitle")}
                value={resolveProviderGroupingMode(settings)}
                onValueChange={(providerGroupingMode) =>
                  void onAutoSave({ providerGroupingMode })
                }
                items={[
                  { value: "off", label: t("providerGroups.modeOff") },
                  { value: "drag", label: t("providerGroups.modeDrag") },
                  { value: "menu", label: t("providerGroups.modeMenu") },
                ]}
              />
            }
          />
        </SettingsCard>
      </SettingsBlock>

      <SettingsBlock title={t("settings.general.windowAndTerminal")}>
        <SettingsCard>
          <SettingsSwitchRow
            icon={<Power className="h-4 w-4 text-orange-500" />}
            label={t("settings.launchOnStartup")}
            description={t("settings.launchOnStartupDescription")}
            checked={!!settings.launchOnStartup}
            onCheckedChange={(value) =>
              void onAutoSave({ launchOnStartup: value })
            }
          />
          {settings.launchOnStartup && (
            <SettingsSwitchRow
              icon={<EyeOff className="h-4 w-4 text-green-500" />}
              label={t("settings.silentStartup")}
              description={t("settings.silentStartupDescription")}
              checked={!!settings.silentStartup}
              onCheckedChange={(value) =>
                void onAutoSave({ silentStartup: value })
              }
            />
          )}
          <SettingsSwitchRow
            icon={<AppWindow className="h-4 w-4 text-blue-500" />}
            label={t("settings.minimizeToTray")}
            description={t("settings.minimizeToTrayDescription")}
            help={{
              title: t("settings.minimizeToTray"),
              body: t("settings.general.minimizeToTrayHelp"),
            }}
            checked={settings.minimizeToTrayOnClose}
            onCheckedChange={(value) =>
              void onAutoSave({ minimizeToTrayOnClose: value })
            }
          />
          {/* Linux（AppIndicator）只能出原生菜单，没得选 */}
          {!isLinux() && (
            <SettingsRow
              icon={<PanelBottom className="h-4 w-4 text-purple-500" />}
              label={t("settings.general.trayStyle")}
              help={{
                title: t("settings.general.trayStyle"),
                body: t("settings.general.trayStyleHelp"),
              }}
              control={
                <SegmentedControl
                  size="sm"
                  aria-label={t("settings.general.trayStyle")}
                  value={settings.nativeTrayMenu ? "menu" : "panel"}
                  onValueChange={(value) =>
                    void onAutoSave({ nativeTrayMenu: value === "menu" })
                  }
                  items={[
                    {
                      value: "panel",
                      label: t("settings.general.trayStylePanel"),
                    },
                    {
                      value: "menu",
                      label: t("settings.general.trayStyleMenu"),
                    },
                  ]}
                />
              }
            />
          )}
          {isLinux() && (
            <ToggleRow
              icon={<AppWindow className="h-4 w-4 text-amber-500" />}
              title={t("settings.useAppWindowControls")}
              description={t("settings.useAppWindowControlsDescription")}
              checked={!!settings.useAppWindowControls}
              onCheckedChange={(value) =>
                void onAutoSave({ useAppWindowControls: value })
              }
            />
          )}
          <SettingsRow
            icon={<Terminal className="h-4 w-4 text-cyan-500" />}
            label={t("settings.terminal.title")}
            control={
              <TerminalSelect
                className="h-8 w-[180px]"
                value={settings.preferredTerminal}
                onChange={(terminal) =>
                  void onAutoSave({ preferredTerminal: terminal })
                }
              />
            }
          />
        </SettingsCard>
      </SettingsBlock>

      <SettingsBlock title={t("settings.general.skills")}>
        <SettingsCard className="p-4">
          <SkillsStorageSettings
            inline
            settings={settings}
            onChange={onAutoSave}
            onMigrated={onStorageMigrated}
          />
        </SettingsCard>
      </SettingsBlock>

      <CodexAuthSettings
        settings={settings}
        onChange={onAutoSave}
        codexConfigDir={savedCodexConfigDir}
        quotaDraft={quotaDraft}
        onQuotaDraftChange={onQuotaDraftChange}
      />

      <SettingsBlock title={t("settings.general.updates")}>
        <SettingsCard>
          <SettingsSwitchRow
            icon={<RefreshCw className="h-4 w-4 text-slate-500" />}
            label={t("settings.general.checkToolUpdates")}
            help={{
              title: t("settings.general.checkToolUpdates"),
              body: t("settings.general.checkToolUpdatesHelp"),
            }}
            checked={settings.checkToolUpdatesOnStartup ?? false}
            onCheckedChange={(value) =>
              void onAutoSave({ checkToolUpdatesOnStartup: value })
            }
          />
        </SettingsCard>
      </SettingsBlock>
    </>
  );
}
