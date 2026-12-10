import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize,
  Minimize,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  url: string;
  title: string;
  allowDownload: boolean;
  onDownload?: () => void;
}

export function PdfViewer({ url, title, allowDownload, onDownload }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPageNumber(1);

    const loadingTask = pdfjsLib.getDocument({ url });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Unable to load PDF document');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
      page.render({
        canvasContext: context,
        viewport,
        transform,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, scale]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-lg flex flex-col"
    >
      {/* Toolbar */}
      <div className="bg-[#10192E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#F5A623] shrink-0" />
          <span className="text-sm font-medium truncate">{title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 bg-white/10 rounded-lg px-2 py-1 text-xs">
            <button
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              disabled={pageNumber <= 1}
              className="p-0.5 disabled:opacity-40 hover:text-[#F5A623]"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono px-1">
              {numPages > 0 ? `${pageNumber} / ${numPages}` : '—'}
            </span>
            <button
              onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
              disabled={pageNumber >= numPages}
              className="p-0.5 disabled:opacity-40 hover:text-[#F5A623]"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 bg-white/10 rounded-lg px-2 py-1 text-xs">
            <button
              onClick={() => setScale((s) => Math.max(0.6, Math.round((s - 0.2) * 10) / 10))}
              className="p-0.5 hover:text-[#F5A623]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="font-mono w-10 text-center">{Math.round(scale * 100)}%</span>
            <button
              onClick={() => setScale((s) => Math.min(2.4, Math.round((s + 0.2) * 10) / 10))}
              className="p-0.5 hover:text-[#F5A623]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {allowDownload && onDownload && (
            <button
              onClick={onDownload}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#3155D9] hover:bg-[#2543B5] text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          )}

          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* PDF Canvas Viewport */}
      <div className="bg-slate-800/80 overflow-auto max-h-[70vh] min-h-[420px] flex justify-center p-4">
        {loading && (
          <div className="self-center text-slate-300 text-sm">Loading PDF document...</div>
        )}
        {error && (
          <div className="self-center text-center space-y-2 max-w-md">
            <p className="text-rose-300 text-sm">{error}</p>
            <iframe src={url} title={title} className="w-full h-96 rounded-lg bg-white" />
          </div>
        )}
        {!loading && !error && (
          <canvas ref={canvasRef} className="shadow-2xl rounded bg-white max-w-full h-auto" />
        )}
      </div>
    </div>
  );
}
