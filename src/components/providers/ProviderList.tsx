import { CSS } from "@dnd-kit/utilities";
import {
  DndContext,
  closestCenter,
  type DraggableAttributes,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import type { OpenClawProviderConfig, Provider } from "@/types";
import { getOpencodeDeclaredModels } from "@/components/providers/forms/helpers/opencodeFormUtils";
import type { AppId } from "@/lib/api";
import { providersApi } from "@/lib/api/providers";
import {
  extractErrorMessage,
  translatePiProviderMutationError,
} from "@/utils/errorUtils";
import { useDragSort } from "@/hooks/useDragSort";
import {
  useOpenClawLiveProviderIds,
  useOpenClawDefaultModel,
} from "@/hooks/useOpenClaw";
import {
  useHermesLiveProviderIds,
  useHermesModelConfig,
} from "@/hooks/useHermes";
import { useZcodeLiveProviderIds } from "@/hooks/useZcode";
import { useStreamCheck } from "@/hooks/useStreamCheck";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProviderCard } from "@/components/providers/ProviderCard";
import { ProviderEmptyState } from "@/components/providers/ProviderEmptyState";
import { UnreadableEntriesNotice } from "@/components/common/UnreadableEntriesNotice";
import {
  useCurrentOmoProviderId,
  useCurrentOmoSlimProviderId,
} from "@/lib/query/omo";
import { ProviderSectionTitle } from "./ProviderSectionTitle";
import { Notice } from "@/components/ui/notice";
import { extractProviderBaseUrl } from "@/utils/codexConfigUtils";
import { usePiCurrentState } from "@/lib/query/pi";
import { useCodebuddyOfficialCards } from "@/lib/query/codebuddy";
import { isOfficialAccount } from "@/utils/providerCapabilities";
import { isHermesReadOnlyProvider } from "@/config/hermesProviderMeta";
import { isWorkBuddyOfficial } from "@/components/providers/workbuddyOfficial";
import { useWorkBuddyOfficial } from "@/components/providers/useWorkBuddyOfficial";
import {
  DshAccountCard,
  accountName as dshAccountName,
  useDshAccountStatus,
} from "@/components/providers/DshAccount";
import {
  buildAdditiveSections,
  buildLaunchSections,
  buildSwitchSections,
  type CardPresentation,
  type ProviderSection,
  type SwitchModeInput,
} from "@/components/providers/presentation";
import { type ProviderGroupMenu } from "@/lib/providerGroups";
import { CARD_SPRING } from "@/components/providers/grouping/groupMotion";
import {
  DragScrollCoordinator,
  useDragAutoScroll,
} from "@/components/providers/grouping/dragAutoScroll";
import { useProviderGroups } from "@/hooks/useProviderGroups";
import { MenuGroupedProviderSections } from "@/components/providers/grouping/MenuGroupedProviderSections";
import { GroupedProviderSections } from "@/components/providers/grouping/GroupedProviderSections";
import { appHas } from "@/config/appSpecs";

/** 切换式应用（Claude Code / Codex / Gemini CLI / Grok Build）的模式状态和动作，由供应商页传入。 */
export type SwitchModeProps = Omit<SwitchModeInput, "app" | "t" | "providers">;

const verticalDragModifiers: Modifier[] = [
  ({ transform }) => ({ ...transform, x: 0 }),
];

interface ProviderListProps {
  providers: Record<string, Provider>;
  currentProviderId: string;
  appId: AppId;
  /** 直连切换 / 共存式的添加 / Pi 的启用 / Claude Desktop 的切换 */
  onSwitch: (provider: Provider) => void;
  onEdit: (provider: Provider) => void;
  onDelete: (provider: Provider) => void;
  onRemoveFromConfig?: (provider: Provider) => void;
  onDisableOmo?: () => void;
  onDisableOmoSlim?: () => void;
  onDuplicate: (provider: Provider) => void;
  onConfigureUsage?: (provider: Provider) => void;
  onOpenWebsite: (url: string) => void;
  onOpenTerminal?: (provider: Provider) => void;
  onCreate?: () => void;
  /** OpenClaw 的默认模型、Hermes 的当前供应商 */
  onSetAsDefault?: (provider: Provider, modelId?: string) => void;
  /** 切换式应用必传：按模式 tab 算卡片 */
  switchMode?: SwitchModeProps;
  isLoading?: boolean;
}

export function ProviderList({
  providers,
  currentProviderId,
  appId,
  onSwitch,
  onEdit,
  onDelete,
  onRemoveFromConfig,
  onDisableOmo,
  onDisableOmoSlim,
  onDuplicate,
  onConfigureUsage,
  onOpenWebsite,
  onOpenTerminal,
  onCreate,
  onSetAsDefault,
  switchMode,
  isLoading = false,
}: ProviderListProps) {
  const { t } = useTranslation();
  const { checkProvider, isChecking } = useStreamCheck(appId);

  // ─── 第三版浮动搜索面板：Ctrl/⌘+F 唤起，无页头按钮 ─────────────────────
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        // 正在输入框/可编辑区域中时不抢占（例如添加供应商表单里）
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        setIsSearchOpen(true);
        return;
      }
      if (event.key === "Escape" && isSearchOpen) {
        setIsSearchOpen(false);
        setSearchTerm("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSearchOpen]);

  // 面板打开后输入框才挂载，等下一帧再聚焦（keydown 里同步聚焦时 ref 还是 null）
  useEffect(() => {
    if (!isSearchOpen) return;
    const frame = requestAnimationFrame(() => {
      const input = searchInputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [isSearchOpen]);

  // 切换应用时收起面板并清空搜索词，避免上一个应用的过滤词污染新列表
  useEffect(() => {
    setIsSearchOpen(false);
    setSearchTerm("");
  }, [appId]);

  const {
    sortedProviders,
    sensors,
    handleDragEnd,
    isSaving: isFlatSaving,
  } = useDragSort(providers, appId);

  // 主页供应商卡片分组（Classic 层功能）：无分组时主页与原来完全一致
  const providerGroups = useProviderGroups(appId);

  // 平铺视图的拖拽自动滚动：与分组视图同一套窄带触发 + 滚动期冻结 +
  // 安定重算（dnd-kit 拖拽中不因滚动重测落点矩形，不补测滚动后全错位）
  const {
    autoScroll: flatAutoScroll,
    attachScrollRoot: attachFlatScrollRoot,
    notifyDragScroll: flatNotifyDragScroll,
    freezeCollision: flatFreezeCollision,
  } = useDragAutoScroll();

  // 范围沿用第四版口径：名称、备注、官网和请求地址
  const searchIndex = useMemo(
    () =>
      sortedProviders.map((provider) => ({
        provider,
        text: [
          provider.name,
          provider.notes,
          provider.websiteUrl,
          extractProviderBaseUrl(provider.settingsConfig),
        ]
          .filter(Boolean)
          .join("\n")
          .toLowerCase(),
      })),
    [sortedProviders],
  );

  const searchNeedle = searchTerm.trim().toLowerCase();
  const filteredProviders = useMemo(() => {
    if (!searchNeedle) return sortedProviders;
    return searchIndex
      .filter((entry) => entry.text.includes(searchNeedle))
      .map((entry) => entry.provider);
  }, [searchNeedle, searchIndex, sortedProviders]);

  const {
    data: opencodeLiveIds,
    isPending: isOpencodeLiveIdsPending,
    error: opencodeLiveIdsError,
  } = useQuery({
    queryKey: ["opencodeLiveProviderIds"],
    queryFn: () => providersApi.getOpenCodeLiveProviderIds(),
    enabled: appId === "opencode",
  });
  const { data: opencodeDefaultModel } = useQuery({
    queryKey: ["opencodeDefaultModel"],
    queryFn: () => providersApi.getOpenCodeDefaultModel(),
    enabled: appId === "opencode",
  });
  const {
    data: openclawLiveIds,
    isPending: isOpenclawLiveIdsPending,
    error: openclawLiveIdsError,
  } = useOpenClawLiveProviderIds(appId === "openclaw");
  const {
    data: hermesLiveIds,
    isPending: isHermesLiveIdsPending,
    error: hermesLiveIdsError,
  } = useHermesLiveProviderIds(appId === "hermes");
  const {
    data: zcodeLiveIds,
    isPending: isZcodeLiveIdsPending,
    error: zcodeLiveIdsError,
  } = useZcodeLiveProviderIds(appId === "zcode");
  const { data: hermesModelConfig } = useHermesModelConfig(appId === "hermes");
  const { data: openclawDefaultModel } = useOpenClawDefaultModel(
    appId === "openclaw",
  );
  const isOpenCode = appId === "opencode";
  const { data: currentOmoId } = useCurrentOmoProviderId(isOpenCode);
  const { data: currentOmoSlimId } = useCurrentOmoSlimProviderId(isOpenCode);
  const {
    data: piCurrentState,
    isSuccess: isPiCurrentStateSuccess,
    isPending: isPiCurrentStatePending,
    isError: isPiCurrentStateError,
    error: piCurrentStateError,
  } = usePiCurrentState(
    appHas(appId, "piFamily"),
    appId === "omp" ? "omp" : "pi",
  );
  const isPiStateReady = !appHas(appId, "piFamily") || isPiCurrentStateSuccess;
  // WorkBuddy 官方登录卡：有这种卡时才去读账号和运行状态
  const hasWorkBuddyOfficial =
    appId === "workbuddy" &&
    Object.values(providers).some((provider) => isWorkBuddyOfficial(provider));
  const { state: workbuddyOfficial, switchTo: switchWorkBuddyAccount } =
    useWorkBuddyOfficial(hasWorkBuddyOfficial);
  // CodeBuddy 官方登录卡：绑定的账号是不是 CodeBuddy 现在登着的号（决定「已添加 / 可添加」）、卡片上的「添加」
  const hasCodebuddyOfficial =
    appId === "codebuddy" &&
    Object.values(providers).some(
      (provider) => provider.category === "official",
    );
  const { state: codebuddyAccounts, switchAccount: switchCodebuddyAccount } =
    useCodebuddyOfficialCards(hasCodebuddyOfficial);
  // 累加式应用要等 live 里有哪些供应商读回来（成功或失败）才知道卡片该进哪个分区；
  // 在那之前按加载中画骨架，不然卡片先全落进「可添加」，读回来再整体搬到「已添加」。
  // 一张卡都没有时不用等，直接出空状态
  const isLiveMembershipPending =
    (appId === "opencode" && isOpencodeLiveIdsPending) ||
    (appId === "openclaw" && isOpenclawLiveIdsPending) ||
    (appId === "hermes" && isHermesLiveIdsPending) ||
    (appId === "zcode" && isZcodeLiveIdsPending) ||
    (appHas(appId, "piFamily") && isPiCurrentStatePending);

  const isInConfig = useCallback(
    (provider: Provider): boolean => {
      switch (appId) {
        case "kimi":
        case "dsh":
        case "mcode":
        case "codebuddy":
        case "copilot":
        case "workbuddy":
          return provider.meta?.liveConfigManaged === true;
        case "opencode":
          return opencodeLiveIds?.includes(provider.id) ?? false;
        case "openclaw":
          return openclawLiveIds?.includes(provider.id) ?? false;
        case "hermes":
          return hermesLiveIds?.includes(provider.id) ?? false;
        case "zcode":
          return zcodeLiveIds?.includes(provider.id) ?? false;
        case "pi":
        case "omp":
          return isPiStateReady
            ? (piCurrentState?.enabledProviderIds.includes(provider.id) ??
                false)
            : false;
        default:
          return true;
      }
    },
    [
      appId,
      opencodeLiveIds,
      openclawLiveIds,
      hermesLiveIds,
      zcodeLiveIds,
      isPiStateReady,
      piCurrentState,
    ],
  );

  const handleTest = useCallback(
    (provider: Provider) => {
      checkProvider(provider.id, provider.name);
    },
    [checkProvider],
  );

  const queryClient = useQueryClient();
  const importMutation = useMutation({
    mutationFn: async (): Promise<boolean> => {
      if (appId === "opencode") {
        return (await providersApi.importOpenCodeFromLive()) > 0;
      }
      if (appId === "openclaw") {
        return (await providersApi.importOpenClawFromLive()) > 0;
      }
      if (appId === "hermes") {
        return (await providersApi.importHermesFromLive()) > 0;
      }
      if (appId === "zcode") {
        return (await providersApi.importZCodeFromLive()) > 0;
      }
      if (appId === "claude-desktop") {
        return (await providersApi.importClaudeDesktopFromClaude()) > 0;
      }
      return providersApi.importDefault(appId);
    },
    onSuccess: (imported) => {
      if (imported) {
        queryClient.invalidateQueries({ queryKey: ["providers", appId] });
        if (appId === "claude-desktop") {
          queryClient.invalidateQueries({ queryKey: ["claudeDesktopStatus"] });
        }
        toast.success(t("provider.importCurrentDescription"));
      } else {
        toast.info(t("provider.noProviders"));
      }
    },
    onError: (error: unknown) => {
      // Tauri invoke 的 reject 值是后端序列化出的纯字符串而非 Error 对象，
      // 取 .message 只会得到 undefined（空 toast）。
      toast.error(extractErrorMessage(error) || t("settings.importFailed"));
      // 导入失败前也可能已产生需要上屏的副作用：GrokBuild 官方登录态下点
      // 导入，命令层会先补种官方条目、随后才因 live 不可导入而报错。
      queryClient.invalidateQueries({ queryKey: ["providers", appId] });
    },
  });

  // DSH 登录了 DeepSeek 账号时，「已添加」最前面画一张官方账号卡（不是供应商行，见 DshAccountCard）
  const { data: dshAccount } = useDshAccountStatus(appId === "dsh");
  const dshAccountCard =
    appId === "dsh" && dshAccount?.signedIn ? dshAccount : null;
  const showDshAccountCard = Boolean(
    dshAccountCard &&
      (!searchNeedle ||
        ["deepseek", dshAccountName(dshAccountCard, "")]
          .join("\n")
          .toLowerCase()
          .includes(searchNeedle)),
  );
  const sections = useMemo<ProviderSection[]>(() => {
    if (switchMode) {
      // 队列剔掉已不存在的 id：序号要按完整队列算
      const known = new Set(sortedProviders.map((p) => p.id));
      return buildSwitchSections({
        ...switchMode,
        app: appId,
        t,
        providers: filteredProviders,
        queue: switchMode.queue.filter((id) => known.has(id)),
      });
    }
    if (appId === "agy") {
      return buildLaunchSections({
        app: appId,
        t,
        providers: filteredProviders,
        openTerminal: (provider) => onOpenTerminal?.(provider),
      });
    }
    const defaultPrimary =
      (appId === "openclaw"
        ? openclawDefaultModel?.primary
        : appId === "opencode"
          ? opencodeDefaultModel
          : null) ?? "";
    const slash = defaultPrimary.indexOf("/");
    return buildAdditiveSections({
      app: appId,
      t,
      providers: filteredProviders,
      isInConfig,
      currentOmoId,
      currentOmoSlimId,
      defaultModel:
        slash > 0
          ? {
              providerId: defaultPrimary.slice(0, slash),
              model: defaultPrimary.slice(slash + 1),
            }
          : null,
      defaultModelOptions: (provider) => {
        if (appId === "opencode") {
          return getOpencodeDeclaredModels(
            provider.id,
            provider.settingsConfig,
          );
        }
        const config = provider.settingsConfig as OpenClawProviderConfig;
        if (!Array.isArray(config?.models)) return [];
        return config.models
          .filter((model) => typeof model.id === "string" && model.id.trim())
          .map((model) => ({ id: model.id, name: model.name }));
      },
      hermesCurrentId: hermesModelConfig?.provider ?? null,
      // Hermes 删掉的 dict 条目不再归它管（导入不会清理，只读就删不掉）；
      // 读不到 Hermes 配置时无从判断，仍按托管处理
      isHermesManaged: (provider) =>
        isHermesReadOnlyProvider(provider.settingsConfig) &&
        (!hermesLiveIds ||
          !!hermesLiveIdsError ||
          hermesLiveIds.includes(provider.id)),
      piStateUnavailable: appHas(appId, "piFamily") && !isPiStateReady,
      kimiCurrentId: currentProviderId,
      workbuddyOfficial,
      codebuddyAccounts,
      copilotDefaultId: appId === "copilot" ? currentProviderId : null,
      extraAdded: showDshAccountCard ? 1 : 0,
      actions: {
        add: onSwitch,
        remove: (provider) =>
          onRemoveFromConfig
            ? onRemoveFromConfig(provider)
            : onDelete(provider),
        disableOmo: (provider) =>
          provider.category === "omo-slim"
            ? onDisableOmoSlim?.()
            : onDisableOmo?.(),
        setDefault: (provider, modelId) => onSetAsDefault?.(provider, modelId),
        switchAccount: (provider) =>
          appId === "codebuddy"
            ? switchCodebuddyAccount(provider)
            : void switchWorkBuddyAccount(provider),
        openTerminal: (provider) => onOpenTerminal?.(provider),
      },
    });
  }, [
    switchMode,
    appId,
    t,
    filteredProviders,
    onSwitch,
    onOpenTerminal,
    openclawDefaultModel?.primary,
    opencodeDefaultModel,
    isInConfig,
    currentOmoId,
    currentOmoSlimId,
    hermesLiveIds,
    hermesLiveIdsError,
    hermesModelConfig?.provider,
    isPiStateReady,
    currentProviderId,
    codebuddyAccounts,
    switchCodebuddyAccount,
    showDshAccountCard,
    onRemoveFromConfig,
    onDelete,
    onDisableOmo,
    onDisableOmoSlim,
    onSetAsDefault,
    workbuddyOfficial,
    switchWorkBuddyAccount,
  ]);

  const piStateRawError =
    appHas(appId, "piFamily") && isPiCurrentStateError
      ? extractErrorMessage(piCurrentStateError)
      : "";
  const piStateError =
    translatePiProviderMutationError(piStateRawError, t) || piStateRawError;
  const piStateErrorNotice =
    appHas(appId, "piFamily") && isPiCurrentStateError ? (
      <Notice
        tone="warning"
        title={t(`${appId}.current.readFailed`, {
          defaultValue: "无法读取 Pi 当前配置",
        })}
      >
        {t(`${appId}.current.stateUnavailableHint`)}
        {piStateError ? ` ${piStateError}` : ""}
      </Notice>
    ) : null;

  // 累加式应用读不了 live 配置（如 YAML 写坏了）时，列表和空状态看起来跟没配置过一样，
  // 添加 / 移除又会报错，所以在顶部说清楚
  const liveIdsError =
    appId === "opencode"
      ? opencodeLiveIdsError
      : appId === "openclaw"
        ? openclawLiveIdsError
        : appId === "hermes"
          ? hermesLiveIdsError
          : appId === "zcode"
            ? zcodeLiveIdsError
            : null;
  const liveIdsErrorMessage = liveIdsError
    ? extractErrorMessage(liveIdsError)
    : "";
  const liveConfigErrorNotice = liveIdsError ? (
    <Notice
      tone="warning"
      title={t("provider.liveConfigReadFailed", {
        app: t(`apps.${appId}`),
        defaultValue: "无法读取 {{app}} 配置文件",
      })}
    >
      {t("provider.liveConfigReadFailedHint", {
        defaultValue: "修好配置文件之前，添加、移除供应商都会失败。",
      })}
      {liveIdsErrorMessage ? ` ${liveIdsErrorMessage}` : ""}
    </Notice>
  ) : null;

  // 库里读不出来的供应商不在 providers 里（不能编辑、切换），单独列出、只能删除
  const unreadableNotice = (
    <UnreadableEntriesNotice
      queryKey={["providers", appId, "unreadable"]}
      load={() => providersApi.getUnreadable(appId)}
      remove={(id) => providersApi.delete(id, appId)}
      invalidate={[["providers", appId]]}
    />
  );

  if (isLoading || (isLiveMembershipPending && sortedProviders.length > 0)) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-28 w-full rounded-lg border border-dashed border-muted-foreground/40 bg-muted/40"
          />
        ))}
      </div>
    );
  }

  if (sortedProviders.length === 0 && !dshAccountCard) {
    return (
      <div className="space-y-4">
        {piStateErrorNotice}
        {liveConfigErrorNotice}
        {unreadableNotice}
        <ProviderEmptyState
          appId={appId}
          onCreate={appHas(appId, "piFamily") ? undefined : onCreate}
          onImport={
            appHas(appId, "piFamily") ||
            appId === "mcode" ||
            appId === "kimi" ||
            appId === "dsh" ||
            appId === "workbuddy" ||
            appId === "codebuddy"
              ? undefined
              : () => importMutation.mutate()
          }
        />
      </div>
    );
  }

  // 「当前」只用来决定官方订阅 / OAuth 额度自动刷新：Pi 没有当前项，OMO / Hermes 各看自己的当前项；
  // Antigravity 没有「启用」，每张卡都随时能打开，额度一律照常显示；Copilot CLI 只有官方卡有额度，同理
  const isCurrentFor = (provider: Provider) => {
    if (appHas(appId, "piFamily")) return false;
    if (appId === "agy" || appId === "copilot") return true;
    if (provider.category === "omo") return provider.id === currentOmoId;
    if (provider.category === "omo-slim")
      return provider.id === currentOmoSlimId;
    if (appId === "hermes") return provider.id === hermesModelConfig?.provider;
    return provider.id === currentProviderId;
  };

  // 分组视图只在存在主分区（切换式 all / 共存式 added）且未在搜索时生效；
  // 路由视图故障转移开启（只有 queue/rest）等形态自动回落平铺
  const groupedPrimaryKey = switchMode || appId === "agy" ? "all" : "added";
  const groupingApplicable =
    providerGroups.mode !== "off" &&
    !searchNeedle &&
    sections.some((section) => section.key === groupedPrimaryKey);

  const GroupedSections =
    providerGroups.mode === "menu"
      ? MenuGroupedProviderSections
      : GroupedProviderSections;

  const renderCard = (
    provider: Provider,
    presentation: CardPresentation,
    groupMenu?: ProviderGroupMenu,
    flags?: {
      isMergeTarget?: boolean;
      isSettling?: boolean;
      dragDisabled?: boolean;
    },
  ) => (
    <SortableProviderCard
      key={provider.id}
      provider={provider}
      appId={appId}
      presentation={presentation}
      isCurrent={isCurrentFor(provider)}
      onEdit={onEdit}
      onDelete={onDelete}
      onDuplicate={onDuplicate}
      onConfigureUsage={
        onConfigureUsage ? (item) => onConfigureUsage(item) : () => undefined
      }
      onOpenWebsite={onOpenWebsite}
      // Antigravity 和 Copilot CLI 官方卡的「打开终端」已经是主按钮，「更多」菜单里不再重复
      onOpenTerminal={
        appId === "agy" ||
        (appId === "copilot" && isOfficialAccount(appId, provider))
          ? undefined
          : onOpenTerminal
      }
      onTest={handleTest}
      isTesting={isChecking(provider.id)}
      groupMenu={providerGroups.mode === "menu" ? groupMenu : undefined}
      isMergeTarget={flags?.isMergeTarget}
      isSettling={flags?.isSettling}
      useOverlayDrag={groupingApplicable && providerGroups.mode === "drag"}
      dragDisabled={flags?.dragDisabled || isFlatSaving}
    />
  );

  /** 拖影用非 sortable 卡片：与真卡 1:1 尺寸（dropAnimation 只补间位移，
   *  内层 scale 不会被补间——任何缩放都会在落位瞬间产生尺寸跳变） */
  const renderPlainCard = (
    provider: Provider,
    presentation: CardPresentation,
  ) => (
    <div>
      <ProviderCard
        provider={provider}
        appId={appId}
        presentation={presentation}
        isCurrent={isCurrentFor(provider)}
        onEdit={onEdit}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onConfigureUsage={
          onConfigureUsage ? (item) => onConfigureUsage(item) : () => undefined
        }
        onOpenWebsite={onOpenWebsite}
        onOpenTerminal={appId === "agy" ? undefined : onOpenTerminal}
        onTest={handleTest}
        isTesting={isChecking(provider.id)}
        dragHandleProps={{
          attributes: {} as DraggableAttributes,
          listeners: undefined,
          isDragging: false,
        }}
      />
    </div>
  );

  // 切换式应用的第一个分组标题跟在模式行下面原位渲染；其他应用把标题提到列表第一行
  const leadSection = sections[0];
  const liftLeadTitle = !switchMode && Boolean(leadSection?.title);

  // 卡片列表铺满主区域，和页头同宽；挂载即量出滚动容器、换算触发带
  return (
    <div className="space-y-4" ref={attachFlatScrollRoot}>
      <AnimatePresence>
        {isSearchOpen && (
          // 外层只做定位：framer-motion 的动画 transform 会覆盖 Tailwind 的
          // -translate-x-1/2，导致窄屏下面板偏移，所以动画放在内层容器上
          <motion.div
            key="provider-search"
            className="fixed left-1/2 top-[6.5rem] z-40 w-[min(90vw,26rem)] -translate-x-1/2 sm:right-6 sm:left-auto sm:translate-x-0"
          >
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="space-y-3 rounded-2xl border border-border bg-surface/95 p-4 shadow-md backdrop-blur-md"
            >
              <div className="relative flex items-center gap-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
                <Input
                  ref={searchInputRef}
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t("provider.searchPlaceholder")}
                  aria-label={t("provider.searchAriaLabel")}
                  className="pr-16 pl-9"
                />
                {searchTerm && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-11 top-1/2 -translate-y-1/2 text-xs"
                    onClick={() => setSearchTerm("")}
                  >
                    {t("common.clear")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  onClick={() => {
                    setIsSearchOpen(false);
                    setSearchTerm("");
                  }}
                  aria-label={t("provider.searchCloseAriaLabel")}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-3">
                <span>{t("provider.searchScopeHint")}</span>
                <span>{t("provider.searchCloseHint")}</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {piStateErrorNotice}
      {liveConfigErrorNotice}
      {unreadableNotice}
      {/* 搜索无结果：整个分组列表让位给提示，避免出现空的「可添加 · 0」分区；
          账号卡有自己的匹配逻辑，命中它时不算无结果 */}
      {searchNeedle && filteredProviders.length === 0 && !showDshAccountCard ? (
        <div className="rounded-panel border border-dashed border-border px-6 py-8 text-center text-body text-fg-3">
          {t("provider.noSearchResults")}
        </div>
      ) : (
        <>
          {liftLeadTitle && !groupingApplicable && (
            <div className="flex min-h-8 items-center gap-3 -mb-2">
              <div className="min-w-0 flex-1">
                <ProviderSectionTitle section={leadSection} />
              </div>
            </div>
          )}

          {showDshAccountCard && dshAccountCard && groupingApplicable && (
            <DshAccountCard status={dshAccountCard} />
          )}
          {groupingApplicable ? (
            <GroupedSections
              key={`${appId}-${providerGroups.mode}`}
              appId={appId}
              sections={sections}
              primaryKey={groupedPrimaryKey}
              sortedProviders={sortedProviders}
              renderCard={renderCard}
              renderPlainCard={renderPlainCard}
              providerGroups={providerGroups}
              onFlatDragEnd={handleDragEnd}
              flatSensors={sensors}
              flatModifiers={verticalDragModifiers}
            />
          ) : (
            <DndContext
              sensors={sensors}
              modifiers={verticalDragModifiers}
              // 滚动期冻结落点、安定后用重测矩形重算（见 dragAutoScroll）
              collisionDetection={flatFreezeCollision(closestCenter)}
              onDragEnd={handleDragEnd}
              autoScroll={flatAutoScroll}
            >
              <DragScrollCoordinator onScroll={flatNotifyDragScroll} />
              {sections.map((section, index) => (
                <section key={section.key} className="space-y-3">
                  {section.title && !(index === 0 && liftLeadTitle) && (
                    <div className="pt-1">
                      <ProviderSectionTitle section={section} />
                    </div>
                  )}
                  {section.key === "added" &&
                    showDshAccountCard &&
                    dshAccountCard && (
                      <DshAccountCard status={dshAccountCard} />
                    )}
                  {section.items.length === 0 &&
                  section.emptyText &&
                  !(section.key === "added" && showDshAccountCard) ? (
                    <div className="rounded-panel border border-dashed border-border px-4 py-3 text-caption text-fg-3">
                      {section.emptyText}
                    </div>
                  ) : (
                    <SortableContext
                      items={section.items.map((item) => item.provider.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-3">
                        {section.items.map((item) =>
                          renderCard(item.provider, item.presentation),
                        )}
                      </div>
                    </SortableContext>
                  )}
                </section>
              ))}
            </DndContext>
          )}
        </>
      )}
    </div>
  );
}

interface SortableProviderCardProps {
  provider: Provider;
  appId: AppId;
  presentation: CardPresentation;
  isCurrent: boolean;
  onEdit: (provider: Provider) => void;
  onDelete: (provider: Provider) => void;
  onDuplicate: (provider: Provider) => void;
  onConfigureUsage: (provider: Provider) => void;
  onOpenWebsite: (url: string) => void;
  onOpenTerminal?: (provider: Provider) => void;
  onTest?: (provider: Provider) => void;
  isTesting: boolean;
  groupMenu?: ProviderGroupMenu;
  /** 分组视图的合并意图锚点：卡片微缩露出认领板浅色边（iOS 叠放微表情） */
  isMergeTarget?: boolean;
  /**
   * 落位安定中（dropAnimation 飞行期间）：真卡冻结在最终布局位——
   * 不做 framer FLIP（否则 dropAnimation 的目标快照会取到补间中间态）、
   * 保持隐藏（overlay 末帧与真卡首帧完全重合，零跳变）。
   */
  isSettling?: boolean;
  /** 处于带 DragOverlay 的分组视图 DndContext：位移走 framer spring，拖拽中本体隐藏 */
  useOverlayDrag?: boolean;
  dragDisabled?: boolean;
}

function SortableProviderCard(props: SortableProviderCardProps) {
  const reducedMotion = useReducedMotion();
  const {
    isMergeTarget,
    isSettling = false,
    useOverlayDrag = false,
    dragDisabled = false,
    ...cardProps
  } = props;
  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.provider.id,
    disabled: dragDisabled,
    // 自定义碰撞检测按 type 区分卡片 / 分组容器 / 未分组容器
    data: { type: "card" },
    // 分组视图走官方 FramerMotion 接法：关掉 dnd-kit CSS 过渡，位移交给 spring
    transition: useOverlayDrag ? null : undefined,
  });

  const style: CSSProperties = {
    position: "relative",
    zIndex: isDragging ? 10 : undefined,
    // 分组视图：可见体是 DragOverlay 拖影，本体保留占位（display:none 破坏测量）；
    // 落位安定中同样隐藏（dropAnimation 结束才现身，与拖影末帧重合）
    opacity: useOverlayDrag && (isDragging || isSettling) ? 0 : undefined,
  };

  const card = (
    <ProviderCard
      {...cardProps}
      dragHandleProps={{
        attributes,
        listeners,
        isDragging: isDragging && !useOverlayDrag,
      }}
    />
  );

  if (!useOverlayDrag) {
    // 平铺视图：保持既有行为（本体跟手 + dnd-kit 默认 CSS 过渡）
    return (
      <div
        ref={setNodeRef}
        style={{
          ...style,
          transform: CSS.Transform.toString(transform),
          transition,
        }}
      >
        {card}
      </div>
    );
  }

  // 测量节点始终保持真实布局；视觉位移在内层，落点不再读取布局动画的中间态。
  return (
    <div ref={setNodeRef} style={style}>
      <motion.div
        // 跨容器会在拖动中重新挂载。布局能力及共享身份必须从挂载起稳定，
        // 否则隐藏时挂载的节点不会注册布局监听，松手后继续排序只能瞬移。
        layoutId={`provider-card-${props.appId}-${props.provider.id}`}
        layout="position"
        animate={{
          x: isDragging || isSettling ? 0 : (transform?.x ?? 0),
          y: isDragging || isSettling ? 0 : (transform?.y ?? 0),
          scale: isMergeTarget ? 0.98 : 1,
        }}
        transition={
          isDragging || isSettling || reducedMotion
            ? { duration: 0 }
            : CARD_SPRING
        }
      >
        {card}
      </motion.div>
    </div>
  );
}
