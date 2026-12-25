/**
 * 当前对话输入的 Provider 路由判定（悬浮窗渲染门控）。
 *
 * DSH 0.4 契约：`data-model-id` 是**裸模型 id**（不含路由前缀），无法据此判定宿主；
 * `data-provider-id` 才是路由标识（'workbuddy' / 'workbuddy-ai'）。
 * 旧实现用 /workbuddy/i 匹配 data-model-id 在 0.4 下恒 false，悬浮窗永不渲染。
 */
/** 从模型选择器 DOM 读取当前 `data-provider-id`；找不到或无 DOM 返回 ''。 */
export declare function currentProviderId(): string;
/** Provider 是否属于 WorkBuddy（CN workbuddy 或国际 workbuddy-ai）。 */
export declare function isWorkbuddyProvider(providerId: string): boolean;
/** Provider 是否为国际版 workbuddy-ai（决定积分 realm）。 */
export declare function isGlobalProvider(providerId: string): boolean;
