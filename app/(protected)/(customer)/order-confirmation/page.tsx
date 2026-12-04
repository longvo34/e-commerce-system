"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import ProductImage from "@/components/products/ProductImage";
import { getMyOrderById } from "@/services/orders";
import type { CustomerOrder, OrderCheckoutSummary } from "@/types/order";

const money = (n: number | string) => Number(n).toLocaleString("vi-VN") + " ₫";

type LastOrder = { ids: number[]; summary: OrderCheckoutSummary };

function Content() {
  const params = useSearchParams();
  const ids = params.get("ids") || "";
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [summary, setSummary] = useState<OrderCheckoutSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      const orderIds = ids.split(",").map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
      if (!orderIds.length) { setError("Chưa có mã đơn hàng. Hãy mở Đơn hàng của tôi."); setLoading(false); return; }
      try {
        const data = await Promise.all(orderIds.map(id => getMyOrderById(id)));
        if (!active) return;
        setOrders(data);
        try {
          const raw = sessionStorage.getItem("checkoutLastOrder");
          if (raw) {
            const cached = JSON.parse(raw) as LastOrder;
            if (JSON.stringify(cached.ids) === JSON.stringify(orderIds)) setSummary(cached.summary);
          }
        } catch { /* Browser cache is optional */ }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Không tải được chi tiết đơn hàng.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [ids]);

  const allPaid = orders.length > 0 && orders.every(o => o.paymentStatus === "PAID");
  const fallbackSubtotal = orders.reduce((s, o) => s + Number(o.orderDetail.unitPrice) * o.orderDetail.quantity, 0);
  const subtotal = summary?.subtotal ?? fallbackSubtotal;
  const shipping = summary?.totalShippingFee ?? orders.reduce((s, o) => s + Number(o.shippingFee), 0);
  const discount = summary?.discountAmount ?? orders.reduce((s, o) => s + Number(o.discountAmount), 0);
  const total = summary?.totalAmount ?? orders.reduce((s, o) => s + Number(o.totalAmount), 0);

  return (
    <main className="mx-auto max-w-6xl px-4 py-12 text-foreground">
      {loading && <p role="status">Đang tải thông tin đơn hàng...</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/30 p-5 text-destructive">{error}</p>}
      {!loading && orders.length > 0 && (
        <div className="grid gap-8 lg:grid-cols-12">
          <section className="space-y-5 lg:col-span-7">
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <CheckCircle2 size={64} className="mx-auto mb-4 text-foreground" />
              <h1 className="text-2xl font-bold">{allPaid ? "Thanh toán mô phỏng thành công" : "Đặt hàng thành công"}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{allPaid ? "Backend đã xác nhận PAID (môi trường thử nghiệm)." : "Đơn hàng đã được tạo. Chưa xác nhận thanh toán."}</p>
              <p className="mt-3 text-sm">Mã đơn: {orders.map(o => `#${o.id}`).join(", ")}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-4">
                <Link href="/orders" className="rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground">Đơn hàng của tôi</Link>
                <Link href="/products" className="rounded-xl border border-border px-5 py-3 text-sm">Tiếp tục mua sắm</Link>
                <button onClick={() => window.print()} className="text-sm underline">In biên nhận</button>
              </div>
            </div>
            {orders.map(o => (
              <div key={o.id} className="rounded-2xl border border-border bg-card p-5 text-sm">
                <h2 className="font-semibold">Đơn #{o.id}</h2>
                <p className="mt-2">Trạng thái: {o.status} · Thanh toán: {o.paymentStatus}</p>
                <p className="mt-1">Phương thức: {o.paymentMethod}</p>
                <p className="mt-1">Giao đến: {o.shippingAddress}</p>
              </div>
            ))}
          </section>
          <aside className="space-y-4 rounded-2xl border border-border bg-card p-6 lg:col-span-5">
            <h2 className="text-lg font-bold">Tóm tắt đơn hàng</h2>
            {orders.map(o => (
              <div className="flex items-start gap-3 border-b border-border pb-3 text-sm" key={o.id}>
                <ProductImage imageUrl={o.orderDetail.product.imageUrl} alt={o.orderDetail.product.productName} className="h-16 w-16 shrink-0 rounded-lg" />
                <div className="flex-1"><p>{o.orderDetail.product.productName}</p><p className="text-muted-foreground">Số lượng: {o.orderDetail.quantity}</p></div>
                <span>{money(Number(o.orderDetail.unitPrice) * o.orderDetail.quantity)}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm"><span>Tạm tính</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between text-sm"><span>Giao hàng</span><span>{money(shipping)}</span></div>
            <div className="flex justify-between text-sm"><span>Giảm giá</span><span>-{money(discount)}</span></div>
            <div className="flex justify-between border-t border-border pt-4 font-bold"><span>Tổng đơn hàng</span><span>{money(total)}</span></div>
            <p className="text-xs text-muted-foreground">{allPaid ? "Đã thanh toán theo callback mô phỏng." : "Không hiển thị là đã thanh toán khi đơn đang UNPAID."}</p>
          </aside>
        </div>
      )}
      {!loading && !orders.length && <Link className="mt-4 inline-block underline" href="/orders">Xem Đơn hàng của tôi</Link>}
    </main>
  );
}

export default function OrderConfirmationPage() {
  return <Suspense fallback={<main className="p-10">Đang tải đơn hàng...</main>}><Content /></Suspense>;
}
