import { useState } from 'react'
import { FileText, Image as ImageIcon, Eye, Download, ShieldCheck, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PrescriptionViewerModal } from '@/components/ui/PrescriptionViewerModal'
import { cn } from '@/lib/utils'

interface PrescriptionCardProps {
  url?: string | null
  name?: string | null
  type?: string | null
  title?: string
  description?: string
  className?: string
  showThumbnail?: boolean
  requiredWarning?: boolean
}

export function PrescriptionCard({
  url,
  name,
  type,
  title = 'Doctor\'s Prescription',
  description = 'Verified medical prescription uploaded with this order request.',
  className,
  showThumbnail = true,
  requiredWarning = false,
}: PrescriptionCardProps) {
  const [isViewerOpen, setIsViewerOpen] = useState(false)

  const isPdf =
    type === 'application/pdf' ||
    (name?.toLowerCase().endsWith('.pdf') ?? false) ||
    (url?.startsWith('data:application/pdf') ?? false)

  const displayName = name || (isPdf ? 'Prescription_Document.pdf' : 'Prescription_Image.jpg')

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!url) return
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = displayName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch {
      window.open(url, '_blank')
    }
  }

  if (!url) {
    return (
      <div
        className={cn(
          'p-4 rounded-lg border border-dashed border-slate-300 dark:border-[#30363D] bg-slate-50/50 dark:bg-[#161B22]/50 text-center',
          className
        )}
      >
        <div className="flex flex-col items-center justify-center gap-1.5 py-2">
          {requiredWarning ? (
            <AlertCircle className="w-5 h-5 text-amber-500" />
          ) : (
            <FileText className="w-5 h-5 text-slate-400" />
          )}
          <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
            No prescription attached
          </p>
          <p className="text-[11px] text-slate-400 dark:text-[#8B949E]">
            {requiredWarning
              ? 'This order does not have a prescription on file.'
              : 'Prescriptions uploaded by the patient appear here.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        className={cn(
          'rounded-lg border border-border dark:border-[#30363D] bg-white dark:bg-[#161B22] p-4 transition-all',
          className
        )}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F0F6FC]">
                {title}
              </h4>
              <p className="text-[11px] text-slate-400 dark:text-[#8B949E]">{description}</p>
            </div>
          </div>

          <span
            className={cn(
              'px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider',
              isPdf
                ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50'
                : 'bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400 border border-primary-200 dark:border-primary-900/50'
            )}
          >
            {isPdf ? 'PDF' : 'IMAGE'}
          </span>
        </div>

        {/* Prescription item display */}
        <div
          onClick={() => setIsViewerOpen(true)}
          className="group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#30363D] bg-slate-50/70 dark:bg-[#0D1117] hover:border-primary-400 dark:hover:border-primary-500 cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {/* Thumbnail or Icon */}
            {showThumbnail && !isPdf ? (
              <div className="w-12 h-12 rounded border border-border dark:border-[#30363D] overflow-hidden bg-white dark:bg-[#161B22] shrink-0 group-hover:opacity-90 transition-opacity">
                <img
                  src={url}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div
                className={cn(
                  'w-12 h-12 rounded border border-border dark:border-[#30363D] flex flex-col items-center justify-center shrink-0 bg-white dark:bg-[#161B22]',
                  isPdf ? 'text-rose-500' : 'text-primary-500'
                )}
              >
                {isPdf ? <FileText className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-[#F0F6FC] truncate group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                {displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#8B949E] mt-0.5">
                {isPdf ? 'Medical PDF Document' : 'Prescription Image (JPG/PNG)'} · Click to inspect
              </p>
            </div>
          </div>

          {/* Quick buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-[#30363D]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsViewerOpen(true)}
              className="text-xs h-7 px-2.5 gap-1.5 flex-1 sm:flex-initial"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDownload}
              className="text-xs h-7 px-2.5 gap-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              title="Download file"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="sm:hidden">Download</span>
            </Button>
          </div>
        </div>
      </div>

      <PrescriptionViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        url={url}
        fileName={name}
        fileType={type}
      />
    </>
  )
}
