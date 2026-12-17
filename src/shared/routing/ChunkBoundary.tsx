import { Component, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'
import { RouteChunkError } from './RouteChunkError'

function RouteFailure({ retry }: { retry: () => void }) {
  const { t } = useTranslation()
  return <section className="route-load-state" role="alert"><h1>{t('ui.route.failed')}</h1><p>{t('ui.route.failureHint')}</p><div><Button type="button" onClick={retry}><RotateCcw size={16} />{t('ui.route.retry')}</Button><Button type="button" variant="secondary" onClick={() => window.location.reload()}><RefreshCw size={16} />{t('ui.route.reload')}</Button></div></section>
}

export class ChunkBoundary extends Component<{ children: ReactNode; retry: () => void }, { error: unknown }> {
  state: { error: unknown } = { error: null }
  static getDerivedStateFromError(error: unknown) { return { error } }
  render() {
    if (this.state.error) {
      if (!(this.state.error instanceof RouteChunkError)) throw this.state.error
      return <RouteFailure retry={this.props.retry} />
    }
    return this.props.children
  }
}
