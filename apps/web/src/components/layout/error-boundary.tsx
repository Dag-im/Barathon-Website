"use client";

import { Component, type ReactNode } from "react";

/**
 * Isolates a failing widget (the header search palette) so that its error can never reach the layout.
 * Renders the fallback, or nothing, and reports the error to the console in development only.
 */
export class WidgetBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; name: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (process.env.NODE_ENV !== "production") console.error(`[${this.props.name}]`, error);
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
