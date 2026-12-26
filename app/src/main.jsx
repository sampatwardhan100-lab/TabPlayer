import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: '#ff8a8a', whiteSpace: 'pre-wrap', fontFamily: 'system-ui, sans-serif' }}>
          {'Tab Player hit an error:\n\n' + (this.state.error.message || String(this.state.error))}
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
rootEl.dataset.mounted = 'yes';
rootEl.innerHTML = '';
createRoot(rootEl).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
