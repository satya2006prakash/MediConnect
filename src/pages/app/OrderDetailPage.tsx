import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, MapPin, Phone, Copy } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PageLoader } from '@/components/ui/LoadingSpinner'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { OrderTimeline } from '@/components/ui/OrderTimeline'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { PrescriptionCard } from '@/components/ui/PrescriptionCard'
import { normalizeOrderWithPrescription } from '@/lib/orderUtils'
import { formatDate, formatCurrency, parseBillMetadata } from '@/lib/utils'
import { sendAppNotification } from '@/lib/notifications'
import toast from 'react-hot-toast'
import type { Order, Bill, BillItem, OrderItem } from '@/types/database'

type FullOrder = Order & {
  pharmacy: { name: string; city: string; phone: string; address: string; owner_id?: string }
  items: OrderItem[]
  bill: (Bill & { items: BillItem[] }) | null
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: order, isLoading } = useQuery({
    queryKey: ['order', id],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select(`
            *,
            pharmacy:pharmacies(name, city, phone, address, owner_id),
            items:order_items(*),
            bill:bills(*, items:bill_items(*))
          `)
          .eq('id', id!)
          .maybeSingle()
        if (error || !data) return null
        const billData = Array.isArray(data.bill) ? data.bill[0] : data.bill
        const full = { ...data, bill: billData || null } as FullOrder
        return normalizeOrderWithPrescription(full) as FullOrder
      } catch {
        return null
      }
    },
    enabled: !!id,
  })


  const billResponseMutation = useMutation({
    mutationFn: async (action: 'approved' | 'rejected') => {
      if (!order?.bill) return

      // Update bill status
      await supabase.from('bills').update({ status: action, responded_at: new Date().toISOString() }).eq('id', order.bill.id)

      // Update order status
      const newOrderStatus = action === 'approved' ? 'bill_approved' : 'rejected'
      await supabase.from('orders').update({ status: newOrderStatus }).eq('id', order.id)

      // Notify the dispensing pharmacy store owner
      if (order.pharmacy?.owner_id) {
        sendAppNotification({
          userId: order.pharmacy.owner_id,
          type: 'order_update',
          title: action === 'approved' ? 'Bill Approved by Patient' : 'Bill Declined by Patient',
          body: action === 'approved'
            ? `Patient approved the bill for order #${order.id.slice(0, 8).toUpperCase()}. You may now prepare and dispatch the medicines.`
            : `Patient declined the bill for order #${order.id.slice(0, 8).toUpperCase()}.`,
          referenceId: order.id,
        })
      }
    },
    onSuccess: (_, action) => {
      queryClient.invalidateQueries({ queryKey: ['order', id] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      toast.success(action === 'approved' ? 'Bill approved! Pharmacy will begin processing.' : 'Bill rejected.')
    },
    onError: (err: Error) => toast.error(err.message),
  })

  if (isLoading) return <PageLoader />
  if (!order) return <div className="p-6 text-sm text-slate-500">Order not found.</div>

  const hasPendingBill = order.bill?.status === 'pending' && order.status === 'bill_generated'

  return (
    <div className="max-w-2xl">
      {/* Back */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-5"
      >
        <ArrowLeft className="w-4 h-4" /> Back to orders
      </button>

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Order detail</h1>
          <p className="text-sm text-slate-400 mt-1">Placed on {formatDate(order.created_at)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div className="space-y-5">
        {/* Pharmacy info */}
        <Card>
          <CardHeader title="Pharmacy" />
          <div className="space-y-1.5 text-sm">
            <p className="font-medium text-slate-900">{order.pharmacy?.name}</p>
            {order.pharmacy?.address && (
              <div className="flex items-center gap-1.5 text-slate-500 text-xs">
                <MapPin className="w-3.5 h-3.5" />{order.pharmacy.address}, {order.pharmacy.city}
              </div>
            )}
            {order.pharmacy?.phone && (
              <div className="flex items-center gap-1.5 text-slate-500 text-xs">
                <Phone className="w-3.5 h-3.5" />{order.pharmacy.phone}
              </div>
            )}
          </div>
        </Card>

        {/* Prescription Attachment */}
        <PrescriptionCard
          url={order.prescription_url}
          name={order.prescription_name}
          type={order.prescription_type}
          title="Attached Doctor's Prescription"
          description="Your verified prescription document submitted to the pharmacy with this request."
        />

        {/* Order items */}
        <Card>
          <CardHeader title="Medicines requested" />
          <div className="space-y-2">
            {order.items?.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-1.5">
                <span className="text-sm text-slate-900">{item.medicine_name}</span>
                <span className="text-sm text-slate-500">{item.quantity_requested} {item.unit}s</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Bill */}
        {order.bill && (() => {
          const billMeta = parseBillMetadata(
            order.bill.patient_note,
            order.bill.subtotal,
            order.bill.tax,
            order.bill.delivery_fee,
            order.bill.total,
            order.bill.id
          )

          return (
            <Card>
              <CardHeader
                title="Bill from pharmacy"
                actions={<StatusBadge status={order.bill.status} />}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 mb-4 rounded-lg bg-slate-50 dark:bg-[#21262D] border border-border dark:border-[#30363D] text-xs">
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="text-slate-500 dark:text-[#8B949E]">Bill No:</span>
                  <strong className="font-semibold text-slate-900 dark:text-[#F0F6FC] bg-white dark:bg-[#161B22] px-2 py-0.5 rounded border border-border dark:border-[#30363D]">
                    {billMeta.billNumber}
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(billMeta.billNumber)
                      toast.success('Bill number copied!')
                    }}
                    className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                    title="Copy Bill Number"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-slate-400 dark:text-[#8B949E]">
                  Issued: {formatDate(order.bill.generated_at)}
                </span>
              </div>

              <div className="space-y-2 mb-4">
                {order.bill.items?.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm py-1 border-b border-border last:border-0">
                    <span className="text-slate-700">{item.medicine_name} × {item.quantity}</span>
                    <span className="text-slate-900 font-medium">{formatCurrency(item.total_price)}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-border space-y-1.5">
                <div className="flex justify-between text-sm text-slate-500">
                  <span>Subtotal</span>
                  <span className="text-slate-900 font-medium">{formatCurrency(order.bill.subtotal)}</span>
                </div>
                {billMeta.discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600 font-medium">
                    <span>Discount ({billMeta.discountPercent}%)</span>
                    <span>- {formatCurrency(billMeta.discountAmount)}</span>
                  </div>
                )}
                {billMeta.discountAmount > 0 && billMeta.taxAmount > 0 && (
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Taxable Subtotal</span>
                    <span>{formatCurrency(billMeta.taxableSubtotal)}</span>
                  </div>
                )}
                {order.bill.tax > 0 && (
                  <div className="flex justify-between text-sm text-blue-600 font-medium">
                    <span>Tax / GST ({billMeta.taxPercent}%)</span>
                    <span>+ {formatCurrency(order.bill.tax)}</span>
                  </div>
                )}
                {order.bill.delivery_fee > 0 && (
                  <div className="flex justify-between text-sm text-slate-500">
                    <span>Delivery fee</span>
                    <span className="text-slate-900 font-medium">{formatCurrency(order.bill.delivery_fee)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-border">
                  <span>Total</span>
                  <span className="text-primary-600">{formatCurrency(order.bill.total)}</span>
                </div>
                {billMeta.note && (
                  <p className="text-xs text-slate-500 pt-2 border-t border-border italic">
                    Note from pharmacy: {billMeta.note}
                  </p>
                )}
              </div>

              {hasPendingBill && (
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => billResponseMutation.mutate('rejected')}
                    isLoading={billResponseMutation.isPending}
                  >
                    Reject bill
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => billResponseMutation.mutate('approved')}
                    isLoading={billResponseMutation.isPending}
                  >
                    Approve &amp; confirm
                  </Button>
                </div>
              )}
            </Card>
          )
        })()}

        {/* Timeline */}
        <Card>
          <CardHeader title="Order status" />
          <OrderTimeline currentStatus={order.status} />
        </Card>
      </div>
    </div>
  )
}
