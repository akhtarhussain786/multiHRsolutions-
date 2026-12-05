import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Home, SearchX } from 'lucide-react';
import { SeoHead } from '../components/SeoHead.jsx';

export default function NotFoundPage() {
  const location = useLocation();

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f1f5f9',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <SeoHead
        title="Page Not Found (404) | Multi-Company HR Suite"
        description="Requested route was not found."
        canonicalPath={location.pathname}
        noIndex={true}
      />
      <div className="card" style={{ maxWidth: 480, width: '100%', textAlign: 'center', padding: 32 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: '#fef2f2',
            color: '#dc2626',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14,
          }}
        >
          <SearchX size={28} />
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 22 }}>404 — Route Not Found</h1>
        <p style={{ margin: '0 0 18px', color: '#475569', fontSize: 13.5 }}>
          The requested path <code>{location.pathname}</code> does not match an active page.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-outline">
            <Home size={15} /> Public Home
          </Link>
          <Link to="/app" className="btn btn-primary">
            <ArrowLeft size={15} /> Go to HR Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
