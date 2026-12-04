import { Download, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { AppId } from "@/lib/api/types";
import { appHas } from "@/config/appSpecs";

interface ProviderEmptyStateProps {
  appId: AppId;
  onCreate?: () => void;
  onImport?: () => void;
}

export function ProviderEmptyState({
  appId,
  onCreate,
  onImport,
}: ProviderEmptyStateProps) {
  const { t } = useTranslation();
  // Pi / MiniMax Code / Oh My Pi 的"当前供应商"可以是原生应用自管的内置账号（不在可管理的
  // live 节点里），没有可导入的内容，列表也不提供导入按钮，因此不能沿用
  // "请点击导入当前配置"的通用文案。
  const emptyCopyNs =
    appId === "pi" ||
    appId === "mcode" ||
    appId === "dsh" ||
    appId === "kimi" ||
    appId === "omp" ||
    appId === "workbuddy" ||
    appId === "codebuddy"
      ? appId
      : null;
  // Antigravity 没有切换，这句「切换只替换关键字段」对它不成立
  const showKeyFieldsHint = appHas(appId, "editorView");

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-10 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
        <Users className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold">
        {emptyCopyNs
          ? t(`${emptyCopyNs}.empty.title`)
          : t("provider.noProviders")}
      </h2>
      <p className="mt-2 max-w-lg text-sm text-muted-foreground">
        {emptyCopyNs
          ? t(`${emptyCopyNs}.empty.description`)
          : t("provider.noProvidersDescription")}
      </p>
      {showKeyFieldsHint && (
        <p className="mt-1 max-w-lg text-sm text-muted-foreground">
          {t("provider.noProvidersDescriptionKeyFields")}
        </p>
      )}
      {(onImport || onCreate) && (
        <div className="mt-6 flex flex-col gap-2">
          {onImport && (
            <Button onClick={onImport}>
              <Download className="h-4 w-4" />
              {appId === "claude-desktop"
                ? t("provider.importFromClaude")
                : t("provider.importCurrent")}
            </Button>
          )}
          {onCreate && (
            <Button
              variant={onImport ? "outline" : "default"}
              onClick={onCreate}
            >
              {t("provider.addProvider")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
