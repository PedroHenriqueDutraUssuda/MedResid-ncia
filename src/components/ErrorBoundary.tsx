import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu um erro inesperado na aplicação.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-8 shadow-sm dark:shadow-none">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-50">
              Algo interrompeu esta sessão
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              Não foi possível concluir a última operação. Seus dados salvos localmente permanecem seguros.
            </p>
            {this.state.message && (
              <pre className="mt-4 p-3 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg text-xs text-slate-700 dark:text-zinc-300 overflow-x-auto font-mono">
                {this.state.message}
              </pre>
            )}
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
