import type { ConversionTermsProps } from './ConversionTermsProps'
export type ConversionReviewProps = ConversionTermsProps & { busy: boolean; disabled: boolean; error: string; onCancel: () => void; onConfirm: () => void }
