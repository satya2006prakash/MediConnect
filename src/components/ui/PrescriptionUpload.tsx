import React, { useState, useRef } from 'react'
import { UploadCloud, FileText, Image as ImageIcon, X, CheckCircle2, AlertCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

export interface PrescriptionFile {
  file: File
  name: string
  size: number
  type: string
  previewUrl: string
  isPdf: boolean
}

interface PrescriptionUploadProps {
  value: PrescriptionFile | null
  onChange: (file: PrescriptionFile | null) => void
  disabled?: boolean
  required?: boolean
  className?: string
}

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp']

function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = (err) => reject(err)
    reader.readAsDataURL(file)
  })
}

/**
 * Compresses an image if needed to optimize storage and transmission
 * while retaining high readability for medical prescriptions.
 */
async function compressPrescriptionImage(file: File, maxDim = 1600, quality = 0.85): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    const reader = new FileReader()
    reader.onload = (e) => {
      img.src = e.target?.result as string
    }
    img.onload = () => {
      let width = img.width
      let height = img.height

      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width)
          width = maxDim
        } else {
          width = Math.round((width * maxDim) / height)
          height = maxDim
        }
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } else {
        // fallback
        resolve(img.src)
      }
    }
    img.onerror = () => {
      // fallback to uncompressed
      readFileAsDataUrl(file).then(resolve)
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Robust upload function:
 * 1. Tries Supabase Storage bucket 'prescriptions'
 * 2. If bucket is unavailable or fails, seamlessly falls back to optimized Data URL
 */
export async function uploadPrescription(
  prescription: PrescriptionFile,
  userId: string
): Promise<{ url: string; name: string; type: string }> {
  const { file, name, isPdf } = prescription
  const cleanName = name.replace(/[^a-zA-Z0-9.-]/g, '_')
  const mimeType = isPdf ? 'application/pdf' : file.type || 'image/jpeg'
  const filePath = `${userId || 'guest'}/${Date.now()}-${cleanName}`

  try {
    // Attempt Supabase storage
    const { error: uploadError } = await supabase.storage
      .from('prescriptions')
      .upload(filePath, file, { contentType: mimeType, upsert: true })

    if (!uploadError) {
      const { data } = supabase.storage.from('prescriptions').getPublicUrl(filePath)
      if (data?.publicUrl) {
        return {
          url: data.publicUrl,
          name,
          type: mimeType,
        }
      }
    }
  } catch (storageErr) {
    console.warn('Prescriptions storage bucket upload failed, using high-res data URL fallback:', storageErr)
  }

  // Fallback to Data URL
  let dataUrl = ''
  if (isPdf) {
    dataUrl = await readFileAsDataUrl(file)
  } else {
    dataUrl = await compressPrescriptionImage(file)
  }

  return {
    url: dataUrl,
    name,
    type: mimeType,
  }
}

export function PrescriptionUpload({
  value,
  onChange,
  disabled = false,
  required = true,
  className,
}: PrescriptionUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    setErrorMsg(null)

    // Check extension
    const ext = '.' + (file.name.split('.').pop() || '').toLowerCase()
    const isValidExt = ALLOWED_EXTENSIONS.includes(ext)
    const isPdf = file.type === 'application/pdf' || ext === '.pdf'
    const isImage = file.type.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)

    if (!isValidExt && !isPdf && !isImage) {
      const msg = 'Invalid format. Please upload a PDF, JPG, or PNG file.'
      setErrorMsg(msg)
      toast.error(msg)
      return
    }

    // Check size
    if (file.size > MAX_FILE_SIZE) {
      const msg = `File is too large (${formatBytes(file.size)}). Max allowed is 10MB.`
      setErrorMsg(msg)
      toast.error(msg)
      return
    }

    try {
      const previewUrl = isPdf ? '' : URL.createObjectURL(file)
      onChange({
        file,
        name: file.name,
        size: file.size,
        type: isPdf ? 'application/pdf' : file.type || 'image/jpeg',
        previewUrl,
        isPdf,
      })
      toast.success('Prescription selected!')
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to read file')
      toast.error('Failed to read file')
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    if (!disabled) setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (disabled) return
    handleFiles(e.dataTransfer.files)
  }

  const handleRemove = () => {
    if (value?.previewUrl && !value.isPdf) {
      try {
        URL.revokeObjectURL(value.previewUrl)
      } catch {}
    }
    onChange(null)
    setErrorMsg(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <span>Doctor's Prescription</span>
          {required && (
            <span className="text-red-500 font-bold" title="Prescription is required for medicine orders">
              *
            </span>
          )}
        </label>
        <span className="text-[11px] text-slate-400 dark:text-[#8B949E]">PDF, JPG, PNG up to 10MB</span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,application/pdf"
        onChange={(e) => handleFiles(e.target.files)}
        disabled={disabled}
        className="hidden"
      />

      {value ? (
        /* Selected file card */
        <div className="relative border border-primary-200 dark:border-primary-900/40 bg-primary-50/40 dark:bg-primary-950/20 rounded-lg p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-all">
          <div className="flex items-center gap-3 min-w-0">
            {/* Thumbnail or icon */}
            <div className="shrink-0 w-11 h-11 rounded-lg border border-border dark:border-[#30363D] bg-white dark:bg-[#161B22] flex items-center justify-center overflow-hidden">
              {value.isPdf ? (
                <div className="flex flex-col items-center justify-center text-rose-500">
                  <FileText className="w-5 h-5" />
                  <span className="text-[9px] font-bold tracking-tight">PDF</span>
                </div>
              ) : value.previewUrl ? (
                <img
                  src={value.previewUrl}
                  alt={value.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ImageIcon className="w-5 h-5 text-primary-500" />
              )}
            </div>

            {/* File details */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-[#F0F6FC] truncate">
                  {value.name}
                </p>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#8B949E] mt-0.5">
                {formatBytes(value.size)} · {value.isPdf ? 'PDF Document' : 'Image'}
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled}
              className="text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 font-medium px-2 py-1 rounded hover:bg-white/60 dark:hover:bg-[#21262D] transition-colors"
            >
              Change
            </button>
            <button
              type="button"
              onClick={handleRemove}
              disabled={disabled}
              className="text-slate-400 hover:text-rose-500 p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              title="Remove prescription"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Empty dropzone */
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={cn(
            'border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-all',
            isDragging
              ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-950/30 scale-[0.99]'
              : 'border-slate-300 dark:border-[#30363D] hover:border-primary-400 dark:hover:border-primary-600 bg-slate-50/50 dark:bg-[#161B22]/50 hover:bg-white dark:hover:bg-[#161B22]',
            disabled && 'opacity-60 cursor-not-allowed'
          )}
        >
          <div className="flex flex-col items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </div>

            <div>
              <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-[#F0F6FC]">
                <span className="text-primary-600 dark:text-primary-400 hover:underline">Click to upload</span> or drag and drop
              </p>
              <p className="text-[11px] text-slate-400 dark:text-[#8B949E] mt-0.5">
                Doctor's Prescription (PDF, JPG, or PNG up to 10MB)
              </p>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-1.5 text-xs text-rose-500 dark:text-rose-400 pt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  )
}
