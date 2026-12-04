import { fireEvent, screen } from "@testing-library/react";

/** 经典预设选择器默认折叠：先把分组展开，再点里面的预设按钮 */
export function expandPresetGroups() {
  for (const header of screen.queryAllByRole("button", {
    name: /^providerPreset\.label/,
  })) {
    if (header.getAttribute("aria-expanded") !== "true") {
      fireEvent.click(header);
    }
  }
}
