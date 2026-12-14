import type { useOrderConversion } from '../../orderConversion/useOrderConversion'
export type CustomerOrderResultProps = { state: ReturnType<typeof useOrderConversion>; blockedByUnknown: boolean }
