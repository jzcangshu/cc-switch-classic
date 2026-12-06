import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Provider } from "@/types";
import { EditProviderHost } from "@/components/providers/EditProviderHost";
import { createEditProviderStore } from "@/components/providers/editProviderStore";

vi.mock("@/lib/preloadOnIdle", () => ({ preloadOnIdle: () => () => {} }));

// 模拟编辑页的 chunk 还没加载完：模块导出的是一个首次渲染永远挂起的 lazy 组件。
// 这正是启动后立刻点「编辑」时发生的事（preloadOnIdle 的 5 秒预取还没跑）。
vi.mock("@/components/providers/EditProviderDialog", async () => {
  const React = await import("react");
  const PendingDialog = React.lazy(() => new Promise(() => {}));
  return { EditProviderDialog: PendingDialog };
});

const provider = { id: "p1", name: "Pending provider" } as Provider;

describe("EditProviderHost 的懒加载边界", () => {
  it("chunk 未加载完时渲染空内容，而不是把挂起抛到全局错误边界", () => {
    const store = createEditProviderStore();
    const view = render(
      <EditProviderHost
        store={store}
        appId="claude"
        onSubmit={() => undefined}
        isProxyTakeover={false}
        currentProviderId=""
      />,
    );
    expect(() => {
      act(() => store.open(provider));
    }).not.toThrow();
    expect(view.container).toBeEmptyDOMElement();
  });
});
