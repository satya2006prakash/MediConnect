import { useState } from 'react'
import {
  FileText,
  Image as ImageIcon,
  Download,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileCheck2,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'

interface PrescriptionViewerModalProps {
  isOpen: boolean
  onClose: () => void
  url?: string | null
  fileName?: string | null
  fileType?: string | null
}

export function PrescriptionViewerModal({
  isOpen,
  onClose,
  url,
  fileName,
  fileType,
}: PrescriptionViewerModalProps) {
  const [zoom, setZoom] = useState<number>(100)

  if (!isOpen || !url) return null

  const isPdf =
    fileType === 'application/pdf' ||
    (fileName?.toLowerCase().endsWith('.pdf') ?? false) ||
    url.startsWith('data:application/pdf')

  const titleName = fileName || (isPdf ? 'Prescription Document (PDF)' : 'Prescription Image')

  const handleDownload = () => {
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = fileName || (isPdf ? 'prescription.pdf' : 'prescription.jpg')
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch {
      window.open(url, '_blank')
    }
  }

  const handleOpenExternal = () => {
    // If it's a data URL, creating an object URL or opening a new window
    if (url.startsWith('data:')) {
      const win = window.open()
      if (win) {
        if (isPdf) {
          win.document.write(
            `<html><head><title>${titleName}</title></head><body style="margin:0;"><iframe src="${url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe></body></html>`
          )
        } else {
          win.document.write(
            `<html><head><title>${titleName}</title></head><body style="margin:0; background:#0b0f17; display:flex; align-items:center; justify-content:center; min-height:100vh;"><img src="${url}" style="max-width:100%; max-height:100vh; object-fit:contain;" /></body></html>`
          )
        }
      }
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          {isPdf ? (
            <div className="w-7 h-7 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-7 h-7 rounded bg-primary-100 dark:bg-primary-950/60 text-primary-600 flex items-center justify-center">
              <ImageIcon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F0F6FC] truncate">
              {titleName}
            </h3>
            <p className="text-[11px] text-slate-400 dark:text-[#8B949E]">
              {isPdf ? 'Medical Prescription PDF' : 'Medical Prescription Image'}
            </p>
          </div>
        </div>
      }
      size="xl"
      className="max-w-4xl"
    >
      <div className="space-y-3">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#161B22] border border-border dark:border-[#30363D]">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <FileCheck2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="font-medium">Verified Patient Attachment</span>
          </div>

          <div className="flex items-center gap-1.5">
            {!isPdf && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(50, z - 25))}
                  className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#21262D]"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-slate-500 w-10 text-center">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(250, z + 25))}
                  className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#21262D]"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#21262D]"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <div className="h-4 w-px bg-slate-200 dark:bg-[#30363D] mx-1" />
              </>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenExternal}
              className="text-xs h-7 px-2.5 gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Full Screen</span>
            </Button>

            <Button
              size="sm"
              onClick={handleDownload}
              className="text-xs h-7 px-2.5 gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </Button>
          </div>
        </div>

        {/* Prescription content area */}
        <div className="w-full rounded-lg border border-border dark:border-[#30363D] bg-slate-100 dark:bg-[#0D1117] overflow-hidden min-h-[420px] max-h-[75vh] flex items-center justify-center p-2">
          {isPdf ? (
            <div className="w-full h-[65vh] flex flex-col">
              <iframe
                src={url}
                title={titleName}
                className="w-full flex-1 rounded border-0"
              />
              <div className="text-center pt-2 pb-1 text-xs text-slate-500">
                Having trouble viewing the PDF?{' '}
                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="text-primary-600 dark:text-primary-400 underline font-medium"
                >
                  Open in a new window
                </button>{' '}
                or{' '}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="text-primary-600 dark:text-primary-400 underline font-medium"
                >
                  Download it
                </button>
                .
              </div>
            </div>
          ) : (
            <div className="w-full h-full overflow-auto flex items-center justify-center p-4">
              <img
                src={url}
                alt={titleName}
                style={{ width: `${zoom}%`, maxWidth: 'none', transition: 'width 0.15s ease' }}
                className="rounded shadow-sm mx-auto object-contain cursor-zoom-in"
                onClick={() => setZoom((z) => (z >= 175 ? 100 : z + 50))}
              />
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}
