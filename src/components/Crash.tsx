import { Component, type ReactNode } from 'react';
import { useI18n } from '../i18n';

function Sorry() {
  const { t } = useI18n(), c = t.crash;
  return <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center"><h1>{c.t}</h1><p className="mt-3 text-muted">{c.d}</p><button className="btn-main mt-6" onClick={() => location.reload()}>{c.b}</button></div>;
}

/** Any fault inside a page ends here, so the visitor reads a clear message and never an empty screen. */
export class Crash extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <Sorry /> : this.props.children; }
}
