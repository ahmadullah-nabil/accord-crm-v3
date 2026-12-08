// ─── ErrorBoundary (step111) ─────────────────────────────────────────────────
// A render-time crash shows a clear message, a Reload button and the error text
// instead of a blank page. Only for unexpected render errors: expected API errors
// are handled inline by the code that made the call and never reach this.
import React from 'react'

export class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) {
    console.error(`[ErrorBoundary${this.props.name ? `:${this.props.name}` : ''}]`, error, info?.componentStack)
  }
  componentDidUpdate(prev) {
    // leaving the failed page (route change) clears the error
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const small = this.props.compact
    return (
      <div role="alert" className={`${small ? 'm-3 p-3' : 'min-h-[40vh] flex flex-col items-center justify-center p-6'} text-center`}>
        <div className={`${small ? '' : 'max-w-md'} mx-auto rounded-lg border border-red-100 bg-red-50 px-4 py-3`}>
          <p className="text-sm font-medium text-red-800">{this.props.title || 'Something went wrong on this page.'}</p>
          <p className="text-xs text-red-700 mt-1">Reload to try again. If it keeps happening, send the details below.</p>
          <p className="text-xs text-gray-600 mt-2 break-words">Details: {String(error?.message || error)}</p>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="btn-primary min-h-9" onClick={() => window.location.reload()}>Reload</button>
            {this.props.onClose && <button type="button" className="btn-secondary min-h-9" onClick={this.props.onClose}>Close</button>}
          </div>
        </div>
      </div>
    )
  }
}
export default ErrorBoundary
