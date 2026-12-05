import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Printer, ZoomIn } from 'lucide-react';

/**
 * Renders HTML document/card previews on a scaled paper-desk canvas so A4 sheets
 * and CR80/Visiting cards fit cleanly on any laptop or mobile viewport without clipping.
 */
export function DocumentPreviewCanvas({ html, pageFormat = 'A4', title = 'Document Preview' }) {
  const containerRef = useRef(null);
  const inlineFrameRef = useRef(null);
  const modalFrameRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(720);
  const [zoomMode, setZoomMode] = useState('fit'); // 'fit' | 'actual'
  const [expanded, setExpanded] = useState(false);

  const isCard = pageFormat === 'ID_CARD' || pageFormat === 'VISITING_CARD';
  const minHeightPx = isCard ? 520 : 1123;
  const [measuredHeight, setMeasuredHeight] = useState(minHeightPx);

  useEffect(() => {
    setMeasuredHeight(minHeightPx);
  }, [html, minHeightPx]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paperWidthPx = isCard ? 460 : 794; // 210mm @ 96dpi
  const paperHeightPx = Math.max(minHeightPx, measuredHeight);

  const syncIframeHeight = (frameEl) => {
    try {
      const doc = frameEl?.contentDocument;
      if (!doc) return;
      const h = Math.max(
        doc.documentElement?.scrollHeight || 0,
        doc.body?.scrollHeight || 0,
        minHeightPx
      );
      setMeasuredHeight(h + 8);
    } catch {
      // ignore cross-origin restrictions if any
    }
  };

  const availableWidth = Math.max(260, containerWidth - 32);
  const fitScale = Math.min(1, availableWidth / paperWidthPx);
  const activeScale = zoomMode === 'actual' ? 1 : fitScale;

  const renderCanvas = (inModal = false) => {
    const scale = inModal ? Math.min(1, 820 / paperWidthPx) : activeScale;
    const heightPx = Math.ceil(paperHeightPx * scale);

    return (
      <div
        ref={inModal ? undefined : containerRef}
        style={{
          background: '#e2e8f0',
          border: '1px solid #cbd5e1',
          borderRadius: 8,
          padding: 16,
          overflowX: zoomMode === 'actual' ? 'auto' : 'hidden',
          overflowY: 'auto',
          maxHeight: inModal ? '78vh' : 780,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
        }}
      >
        <div
          style={{
            width: Math.ceil(paperWidthPx * scale),
            height: heightPx,
            position: 'relative',
            flexShrink: 0,
            boxShadow: '0 8px 28px rgba(15, 23, 42, 0.16)',
            borderRadius: 4,
            overflow: 'hidden',
            background: '#ffffff',
          }}
        >
          <iframe
            ref={inModal ? modalFrameRef : inlineFrameRef}
            title={title}
            srcDoc={html}
            onLoad={(e) => syncIframeHeight(e.currentTarget)}
            style={{
              width: paperWidthPx,
              height: paperHeightPx,
              border: 'none',
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              background: '#ffffff',
              display: 'block',
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn btn-sm ${zoomMode === 'fit' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setZoomMode('fit')}
        >
          Fit Page ({Math.round(fitScale * 100)}%)
        </button>
        <button
          type="button"
          className={`btn btn-sm ${zoomMode === 'actual' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setZoomMode('actual')}
        >
          <ZoomIn size={13} /> 100%
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            const target = expanded ? modalFrameRef.current : inlineFrameRef.current;
            target?.contentWindow?.focus();
            target?.contentWindow?.print();
          }}
        >
          <Printer size={13} /> Print
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setExpanded(true)}>
          <Maximize2 size={13} /> Full View
        </button>
      </div>

      {renderCanvas(false)}

      {expanded && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 920 }}>
            <div className="card-header">
              <h2 className="card-title">{title}</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setExpanded(false)}>
                <Minimize2 size={14} /> Close Full View
              </button>
            </div>
            {renderCanvas(true)}
          </div>
        </div>
      )}
    </div>
  );
}
