import { Component } from 'react';
import { Button, Panel } from './ui';

/** Keeps a rendering error in one page from blanking the whole application. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Panel>
        <div className="py-10 text-center">
          <h2 className="text-[18px]">This page could not be displayed</h2>
          <p className="mt-2 max-w-xl mx-auto text-ink-2">An unexpected error occurred. Reload the page or return to the dashboard.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Button onClick={() => window.location.reload()}>Reload</Button>
            {/* A full page load, so that the application starts again from a clean state. */}
            <a className="btn btn-primary" href="/">Dashboard</a>
          </div>
        </div>
      </Panel>
    );
  }
}
