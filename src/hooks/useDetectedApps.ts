import { useEffect, useState } from "react";
import { settingsApi } from "@/lib/api";
import type { AppId } from "@/lib/api";
import { DETECTED_ONLY_APPS } from "@/config/appConfig";

export type DetectedApps = Partial<Record<AppId, boolean>>;

/**
 * 只探测「默认隐藏、装了才显示」的新客户端（WorkBuddy / CodeBuddy / ZCode）：
 * 探配置目录在不在。失败按没装处理，宁可先不显示，也不在主页面凭空多出三个入口。
 */
export function useDetectedApps(): DetectedApps {
  const [detected, setDetected] = useState<DetectedApps>({});

  useEffect(() => {
    let alive = true;
    void Promise.all(
      DETECTED_ONLY_APPS.map(async (app) => {
        try {
          const status = await settingsApi.getConfigStatus(app);
          return [app, status.exists] as const;
        } catch {
          return [app, false] as const;
        }
      }),
    ).then((entries) => {
      if (alive) setDetected(Object.fromEntries(entries) as DetectedApps);
    });
    return () => {
      alive = false;
    };
  }, []);

  return detected;
}
