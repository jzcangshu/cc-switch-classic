import type { ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import { HelpTip } from "@/components/ui/help-tip";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";

/**
 * 设置页的版式（v7）：分节标题 15/600 → 带边框的卡片 → 一行一项，左边名称、右边控件。
 * 折叠分节的标题行与「路由」页的手风琴同一规格：彩色图标 + 标题 + 一句说明。
 */
export function SettingsBlock({
  id,
  title,
  description,
  icon,
  help,
  actions,
  children,
  className,
  collapsible = false,
  initiallyOpen = false,
}: {
  id?: string;
  title?: ReactNode;
  /** 折叠分节标题下的一句说明（与路由页手风琴一致） */
  description?: ReactNode;
  /** 折叠分节标题前的图标：按路由页的习惯传 20px 彩色 lucide 图标 */
  icon?: ReactNode;
  /** 标题旁的「?」：规则和术语放这里，后果不放 */
  help?: { title: string; body: ReactNode };
  /** 分节右侧的操作（如本节的「保存」） */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  collapsible?: boolean;
  initiallyOpen?: boolean;
}) {
  if (collapsible) {
    return (
      <Accordion
        type="single"
        collapsible
        defaultValue={initiallyOpen ? "content" : undefined}
        className={className}
      >
        <AccordionItem
          value="content"
          className="overflow-hidden rounded-xl glass-card"
        >
          <AccordionTrigger className="px-6 py-4 hover:no-underline hover:bg-muted/50 data-[state=open]:bg-muted/50">
            <div className="flex items-center gap-3">
              {icon}
              <div className="min-w-0 text-left">
                <div className="text-base font-semibold">{title}</div>
                {description && (
                  <p className="text-sm font-normal text-muted-foreground">
                    {description}
                  </p>
                )}
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-4 border-t border-border/50 px-6 pb-6 pt-4">
            {help && (
              <p className="text-xs text-muted-foreground">{help.body}</p>
            )}
            {actions && <div className="flex justify-end gap-2">{actions}</div>}
            {children}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    );
  }
  return (
    <section id={id} className={cn("space-y-3", className)}>
      {(title || actions) && (
        <div className="flex min-h-7 items-center gap-2">
          {title && <h2 className="m-0 text-section text-fg-1">{title}</h2>}
          {help && <HelpTip title={help.title}>{help.body}</HelpTip>}
          {actions && (
            <div className="ms-auto flex items-center gap-2">{actions}</div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/** 一组设置行：白底卡片，行与行之间一条细线。 */
export function SettingsCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-border overflow-hidden rounded-xl glass-card shadow-sm",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsRow({
  label,
  help,
  description,
  icon,
  control,
  htmlFor,
  children,
  className,
}: {
  label: ReactNode;
  help?: { title: string; body: ReactNode };
  /** 只有真正的数据（路径、地址）才写在名称下面；说明进「?」 */
  description?: ReactNode;
  /** 名称前的彩色图标：与路由页手风琴同一套视觉语言 */
  icon?: ReactNode;
  control?: ReactNode;
  htmlFor?: string;
  /** 控件下面整行宽的内容（如路径输入框） */
  children?: ReactNode;
  className?: string;
}) {
  const Label = htmlFor ? "label" : "div";
  return (
    <div className={cn("px-4 py-3", className)}>
      <div className="flex min-h-[28px] items-center gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {icon && (
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <Label
                htmlFor={htmlFor}
                className="text-body font-medium text-fg-1"
              >
                {label}
              </Label>
              {help && <HelpTip title={help.title}>{help.body}</HelpTip>}
            </div>
            {description && (
              <div className="mt-0.5 break-all text-caption text-fg-2">
                {description}
              </div>
            )}
          </div>
        </div>
        {control && (
          <div className="flex shrink-0 items-center gap-2">{control}</div>
        )}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

export function SettingsSwitchRow({
  label,
  help,
  description,
  icon,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string;
  help?: { title: string; body: ReactNode };
  description?: ReactNode;
  icon?: ReactNode;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <SettingsRow
      label={label}
      help={help}
      description={description}
      icon={icon}
      control={
        <Switch
          checked={checked}
          onCheckedChange={onCheckedChange}
          disabled={disabled}
          aria-label={label}
        />
      }
    />
  );
}

/** 设置页正文：最大宽度 760，左右 24 的内边距，分节间距 28。 */
export function SettingsBody({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full space-y-6 px-6 pb-10 pt-4">{children}</div>
  );
}
