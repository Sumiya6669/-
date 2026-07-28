import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Необработанная ошибка приложения:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-background p-6">
          <div className="max-w-md text-center">
            <h1 className="text-lg font-semibold font-heading mb-2">Что-то пошло не так</h1>
            <p className="text-sm text-muted-foreground mb-5">
              Произошла непредвиденная ошибка. Попробуйте обновить страницу — если проблема
              повторится, сообщите администратору.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              Обновить страницу
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
