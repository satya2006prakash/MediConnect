import { supabase } from '@/lib/supabase'
import type { Order } from '@/types/database'

export const PRESCRIPTION_DELIMITER = '\n---MC_RX_ATTACHMENT---\n'

export interface SerializedPrescription {
  url: string
  name: string
  type: string
}

/**
 * Serializes user notes and prescription metadata into a single string
 * if the database table does not yet have dedicated prescription columns.
 */
export function serializeOrderNotes(
  userNotes: string | null | undefined,
  prescription?: SerializedPrescription | null
): string | null {
  const cleanNotes = (userNotes || '').trim()
  if (!prescription || !prescription.url) {
    return cleanNotes || null
  }
  const payload = JSON.stringify({
    url: prescription.url,
    name: prescription.name,
    type: prescription.type,
  })
  return cleanNotes
    ? `${cleanNotes}${PRESCRIPTION_DELIMITER}${payload}`
    : `${PRESCRIPTION_DELIMITER}${payload}`
}

/**
 * Extracts prescription metadata and cleans user-facing notes
 * if the order has embedded prescription metadata.
 */
export function parseOrderNotesAndPrescription(rawNotes: string | null | undefined): {
  notes: string | null
  prescription_url: string | null
  prescription_name: string | null
  prescription_type: string | null
} {
  if (!rawNotes) {
    return {
      notes: null,
      prescription_url: null,
      prescription_name: null,
      prescription_type: null,
    }
  }

  if (rawNotes.includes(PRESCRIPTION_DELIMITER)) {
    const parts = rawNotes.split(PRESCRIPTION_DELIMITER)
    const notes = parts[0]?.trim() || null
    try {
      const parsed = JSON.parse(parts[1] || '{}')
      return {
        notes,
        prescription_url: parsed.url || null,
        prescription_name: parsed.name || null,
        prescription_type: parsed.type || null,
      }
    } catch {
      return {
        notes: parts[0]?.trim() || null,
        prescription_url: null,
        prescription_name: null,
        prescription_type: null,
      }
    }
  }

  return {
    notes: rawNotes,
    prescription_url: null,
    prescription_name: null,
    prescription_type: null,
  }
}

/**
 * Normalizes any Order object so that prescription_url, prescription_name,
 * and prescription_type are populated whether they are stored in dedicated columns
 * or embedded in the notes field.
 */
export function normalizeOrderWithPrescription<T extends Partial<Order>>(order: T | null | undefined): T | null {
  if (!order) return null as unknown as T
  const { notes, prescription_url, prescription_name, prescription_type } =
    parseOrderNotesAndPrescription(order.notes)

  return {
    ...order,
    prescription_url: order.prescription_url || prescription_url,
    prescription_name: order.prescription_name || prescription_name,
    prescription_type: order.prescription_type || prescription_type,
    notes: order.prescription_url ? order.notes : notes,
  }
}

/**
 * Normalizes an array of Order objects.
 */
export function normalizeOrdersWithPrescription<T extends Partial<Order>>(orders: T[] | null | undefined): T[] {
  if (!orders || !Array.isArray(orders)) return []
  return orders.map((o) => normalizeOrderWithPrescription(o)) as T[]
}

/**
 * Creates an order in Supabase with automatic graceful fallback.
 * 1. Tries to insert with dedicated prescription columns (prescription_url, etc.)
 * 2. If remote database does not have those columns yet, seamlessly falls back
 *    to embedding the prescription into notes so order creation NEVER fails!
 */
export async function createOrderWithPrescription({
  patientId,
  pharmacyId,
  notes,
  prescription,
}: {
  patientId: string
  pharmacyId: string
  notes?: string | null
  prescription: SerializedPrescription
}): Promise<{ data: any; error: any }> {
  // 1. Primary Attempt: Insert with dedicated columns
  try {
    const primaryAttempt = await supabase
      .from('orders')
      .insert({
        patient_id: patientId,
        pharmacy_id: pharmacyId,
        status: 'pending',
        notes: notes || null,
        prescription_url: prescription.url,
        prescription_name: prescription.name,
        prescription_type: prescription.type,
      })
      .select()
      .single()

    if (!primaryAttempt.error) {
      return primaryAttempt
    }

    const errMsg = primaryAttempt.error.message || ''
    const errCode = primaryAttempt.error.code || ''
    const isMissingColumn =
      errCode === 'PGRST204' ||
      errCode === '42703' ||
      errMsg.includes('prescription_') ||
      errMsg.includes('schema cache')

    if (!isMissingColumn) {
      return primaryAttempt
    }
  } catch (err: any) {
    console.warn('Initial orders insert threw, attempting fallback:', err)
  }

  // 2. Resilient Fallback: Embed prescription in notes
  const serializedNotes = serializeOrderNotes(notes, prescription)
  const fallbackAttempt = await supabase
    .from('orders')
    .insert({
      patient_id: patientId,
      pharmacy_id: pharmacyId,
      status: 'pending',
      notes: serializedNotes,
    })
    .select()
    .single()

  if (!fallbackAttempt.error && fallbackAttempt.data) {
    fallbackAttempt.data = normalizeOrderWithPrescription(fallbackAttempt.data)
  }

  return fallbackAttempt
}
