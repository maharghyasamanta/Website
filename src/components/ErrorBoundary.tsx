import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level dark-studio error boundary preventing white-screen crashes on
 * unexpected runtime or WebGL initialization errors.
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display issue occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is intentionally caught and presented cleanly without leaking stack traces.
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  private handleHome = () => {
    if (typeof window !== 'undefined') {
      window.location.hash = '';
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main
        role="alert"
        className="min-h-screen w-full bg-[#090b10] text-[#f5f4ef] flex items-center justify-center px-6"
      >
        <div className="max-w-md w-full rounded-3xl border border-[#cf9e61]/30 bg-[#11141c] p-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.6)]">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.26em] text-[#e5b378]">
            レストラン Resutoran
          </p>
          <h1 className="mt-3 font-editorial text-3xl font-bold text-white">
            Something interrupted the view
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#f5f4ef]/75">
            {this.state.message}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-full bg-[#e5b378] hover:bg-[#ecc28f] text-[#120905] px-5 py-2.5 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              className="rounded-full border border-[#cf9e61]/60 hover:border-[#e5b378] text-white px-5 py-2.5 text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5b378]"
            >
              Reload Menu
            </button>
          </div>
        </div>
      </main>
    );
  }
}
