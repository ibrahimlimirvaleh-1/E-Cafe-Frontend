import type { FeedbackImagePolicy } from './types/FeedbackImagePolicy'

export function validFeedbackImage(file: Pick<File, 'name' | 'size' | 'type'>, policy: FeedbackImagePolicy): boolean {
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  return file.size > 0 && file.size <= policy.maximumBytes && policy.contentTypes.includes(file.type.toLowerCase()) && Boolean(extension && policy.extensions.some(value => value.replace(/^\./, '').toLowerCase() === extension))
}
