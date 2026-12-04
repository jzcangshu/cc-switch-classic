import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSettingsQuery } from "@/lib/query";
import type { Settings } from "@/types";

export const DIRECTORY_KEYS = [
  "claudeConfigDir",
  "codexConfigDir",
  "geminiConfigDir",
  "grokConfigDir",
  "opencodeConfigDir",
  "openclawConfigDir",
  "hermesConfigDir",
  "piConfigDir",
  "ompConfigDir",
  "dshConfigDir",
  "zcodeConfigDir",
] as const;

type Language = "zh" | "zh-TW" | "en" | "ja";
import { sanitizeDir, sanitizeDirectoryFields } from "@/config/directoryApps";

export type SettingsFormState = Omit<Settings, "language"> & {
  language: Language;
};

const normalizeLanguage = (lang?: string | null): Language => {
  if (!lang) return "zh";
  const normalized = lang.toLowerCase().replace(/_/g, "-");

  if (normalized === "zh") {
    return "zh";
  }

  if (
    normalized === "zh-tw" ||
    normalized.startsWith("zh-tw-") ||
    normalized === "zh-hant" ||
    normalized.startsWith("zh-hant-") ||
    normalized === "zh-hk" ||
    normalized.startsWith("zh-hk-") ||
    normalized === "zh-mo" ||
    normalized.startsWith("zh-mo-")
  ) {
    return "zh-TW";
  }

  if (normalized === "en" || normalized === "ja") {
    return normalized;
  }

  // 土耳其语已停止维护：旧设置里的 "tr" 落到英文，别把人扔进看不懂的中文
  if (normalized === "tr" || normalized.startsWith("tr-")) {
    return "en";
  }

  if (normalized.startsWith("zh")) {
    return "zh";
  }

  return "zh";
};

const isSupportedLanguage = (lang?: string | null): boolean => {
  if (!lang) return false;
  const normalized = lang.toLowerCase().replace(/_/g, "-");
  return (
    normalized === "en" || normalized === "ja" || normalized.startsWith("zh")
  );
};

function normalizeSettings(
  data: Settings,
  readPersistedLanguage: () => Language,
): SettingsFormState {
  return {
    ...data,
    showInTray: data.showInTray ?? true,
    minimizeToTrayOnClose: data.minimizeToTrayOnClose ?? true,
    useAppWindowControls: data.useAppWindowControls ?? false,
    enableClaudePluginIntegration: data.enableClaudePluginIntegration ?? false,
    silentStartup: data.silentStartup ?? false,
    skipClaudeOnboarding: data.skipClaudeOnboarding ?? false,
    preserveCodexOfficialAuthOnSwitch:
      data.preserveCodexOfficialAuthOnSwitch ?? false,
    unifyCodexSessionHistory: data.unifyCodexSessionHistory ?? false,
    codexStackClassicTools: data.codexStackClassicTools ?? true,
    ...sanitizeDirectoryFields(data),
    language: normalizeLanguage(data.language ?? readPersistedLanguage()),
  };
}

export interface UseSettingsFormResult {
  settings: SettingsFormState | null;
  isLoading: boolean;
  initialLanguage: Language;
  updateSettings: (updates: Partial<SettingsFormState>) => void;
  resetSettings: (serverData: Settings | null) => void;
  readPersistedLanguage: () => Language;
  syncLanguage: (lang: Language) => void;
}

/**
 * useSettingsForm - 表单状态管理
 * 负责：
 * - 表单数据状态
 * - 表单字段更新
 * - 语言同步
 * - 表单重置
 */
export function useSettingsForm(): UseSettingsFormResult {
  const { i18n } = useTranslation();
  const { data, isLoading } = useSettingsQuery();

  const readPersistedLanguage = useCallback((): Language => {
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem("language");
      if (isSupportedLanguage(stored)) {
        return normalizeLanguage(stored);
      }
    }
    return normalizeLanguage(i18n.language);
  }, [i18n]);

  const [settingsState, setSettingsState] = useState<SettingsFormState | null>(
    null,
  );

  const initialLanguageRef = useRef<Language>("zh");
  const savedSettingsRef = useRef<SettingsFormState | null>(null);

  const syncLanguage = useCallback(
    (lang: Language) => {
      const current = normalizeLanguage(i18n.language);
      if (current !== lang) {
        void i18n.changeLanguage(lang);
      }
    },
    [i18n],
  );

  // 初始化设置数据；之后查询返回新设置时同步表单。
  // 目录草稿只由显式「保存」写入：查询刷新（如自动保存后才更新的数据）不能
  // 把用户还没保存的目录改回已存值，否则草稿会在无关保存后凭空消失。
  useEffect(() => {
    if (!data) return;

    const normalized = normalizeSettings(data, readPersistedLanguage);

    const previousSaved = savedSettingsRef.current;
    savedSettingsRef.current = normalized;
    setSettingsState((current) => {
      if (!current || !previousSaved) return normalized;
      const next = { ...normalized };
      for (const key of DIRECTORY_KEYS) {
        if (sanitizeDir(current[key]) !== sanitizeDir(previousSaved[key])) {
          next[key] = current[key];
        }
      }
      return next;
    });
    initialLanguageRef.current = normalized.language;
    syncLanguage(normalized.language);
  }, [data, readPersistedLanguage, syncLanguage]);

  const updateSettings = useCallback(
    (updates: Partial<SettingsFormState>) => {
      setSettingsState((prev) => {
        const base =
          prev ??
          ({
            showInTray: true,
            minimizeToTrayOnClose: true,
            useAppWindowControls: false,
            enableClaudePluginIntegration: false,
            skipClaudeOnboarding: false,
            preserveCodexOfficialAuthOnSwitch: false,
            unifyCodexSessionHistory: false,
            codexStackClassicTools: true,
            language: readPersistedLanguage(),
          } as SettingsFormState);

        const next: SettingsFormState = {
          ...base,
          ...updates,
        };

        if (updates.language) {
          const normalized = normalizeLanguage(updates.language);
          next.language = normalized;
          syncLanguage(normalized);
        }

        return next;
      });
    },
    [readPersistedLanguage, syncLanguage],
  );

  const resetSettings = useCallback(
    (serverData: Settings | null) => {
      if (!serverData) return;

      setSettingsState(normalizeSettings(serverData, readPersistedLanguage));
      syncLanguage(initialLanguageRef.current);
    },
    [readPersistedLanguage, syncLanguage],
  );

  return {
    settings: settingsState,
    isLoading,
    initialLanguage: initialLanguageRef.current,
    updateSettings,
    resetSettings,
    readPersistedLanguage,
    syncLanguage,
  };
}
