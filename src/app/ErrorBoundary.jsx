import { Component } from 'react'

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <section role="alert">
        <h1>Unable to load this screen</h1>
        <p>Reload the app to try again.</p>
        <button type="button" onClick={() => window.location.reload()}>Reload app</button>
      </section>
    )
  }
}
