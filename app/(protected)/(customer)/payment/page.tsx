"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getCart } from "@/services/cart";
import { getMyOrderById, placeOrder, simulatePaymentCallback } from "@/services/orders";
import { getMyProfile, parseUserProfile } from "@/services/auth/profile.service";
import type { CartResponse } from "@/types/cart";
import { getShippingFee } from "@/services/settings";
import type { PaymentMethod, PlaceOrderResponse } from "@/types/order";
import { checkVoucher } from "@/services/vouchers";

function subscribeToCheckoutAddress() {
  // Địa chỉ được đọc khi component mount.
  return () => {};
}

function getCheckoutAddress() {
  if (typeof window === "undefined") {
    return "";
  }

  return sessionStorage.getItem("checkoutShippingAddress")?.trim() || "";
}

function getServerCheckoutAddress(): null {
  return null;
}

export default function PaymentPage() {
  const router = useRouter();
  const requestInFlight = useRef(false);
  const [billingAddressType, setBillingAddressType] = useState<
    "same" | "different"
  >("same");
  const [checkingVoucher, setCheckingVoucher] = useState(false);
  const [voucherMessage, setVoucherMessage] = useState("");

  const [appliedVoucherCode, setAppliedVoucherCode] = useState<string | null>(
    null,
  );
  const [voucherDiscountValue, setVoucherDiscountValue] = useState<number | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<
    "COD" | "BANK_TRANSFER" | "E_WALLET"
  >("COD");
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderResult, setOrderResult] = useState<PlaceOrderResponse | null>(
    null,
  );
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [shippingFee, setShippingFee] = useState<number | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [email, setEmail] = useState("");
  const [callbackDone, setCallbackDone] = useState(false);
  const shippingAddress = useSyncExternalStore(
    subscribeToCheckoutAddress,
    getCheckoutAddress,
    getServerCheckoutAddress,
  );
  useEffect(() => {
    let cancelled = false;

    async function loadCheckoutSummary() {
      try {
        const [cartData, shippingData, profileResponse] = await Promise.all([
          getCart(),
          getShippingFee(),
          getMyProfile(),
        ]);

        if (cancelled) return;

        if (
          !Array.isArray(cartData.items) ||
          !Number.isFinite(cartData.subtotal) ||
          !Number.isFinite(shippingData.shippingFee)
        ) {
          throw new Error("Dữ liệu tổng tiền không hợp lệ.");
        }

        setCart(cartData);
        setShippingFee(shippingData.shippingFee);
        const profile = parseUserProfile(profileResponse);
        setEmail(sessionStorage.getItem("checkoutContactEmail")?.trim() || profile.email);
        setSummaryError("");
      } catch (err) {
        if (cancelled) return;

        setSummaryError(
          err instanceof Error
            ? err.message
            : "Không thể tải thông tin thanh toán.",
        );
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    void loadCheckoutSummary();

    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;

    async function restoreVoucher() {
      const storedCode = sessionStorage.getItem("checkoutVoucherCode")?.trim();

      if (!storedCode) return;

      setCheckingVoucher(true);

      try {
        const result = await checkVoucher(storedCode);

        if (cancelled) return;

        if (result.valid) {
          const code = result.code || storedCode;

          setAppliedVoucherCode(code);
          const amount = Number(result.discountValue);
          setVoucherDiscountValue(Number.isFinite(amount) && amount >= 0 ? amount : null);
          setVoucherMessage(`Đã áp dụng mã ${code}.`);
        } else {
          setAppliedVoucherCode(null);
          setVoucherDiscountValue(null);
          setVoucherMessage(result.message || "Mã giảm giá không còn hợp lệ.");

          sessionStorage.removeItem("checkoutVoucherCode");
        }
      } catch (err) {
        if (cancelled) return;

        setAppliedVoucherCode(null);
        setVoucherDiscountValue(null);
        setVoucherMessage(
          err instanceof Error
            ? err.message
            : "Không thể kiểm tra lại mã giảm giá.",
        );
      } finally {
        if (!cancelled) {
          setCheckingVoucher(false);
        }
      }
    }

    void restoreVoucher();

    return () => {
      cancelled = true;
    };
  }, []);

  const subtotal = cart?.subtotal ?? 0;
  const discountEstimate =
    appliedVoucherCode && voucherDiscountValue !== null
      ? Math.min(subtotal, voucherDiscountValue)
      : 0;
  const estimatedTotal =
    cart === null || cart.items.length === 0 || shippingFee === null
      ? null
      : Math.max(0, subtotal + shippingFee - discountEstimate);

  function navigateToConfirmation(result: PlaceOrderResponse) {
    if (!result.orders?.length) {
      setOrderError("Chưa xác định được mã đơn. Kiểm tra Đơn hàng của tôi trước khi thử lại.");
      return;
    }
    const ids = result.orders.map((order) => order.id);
    sessionStorage.setItem("checkoutLastOrder", JSON.stringify({ ids, summary: result.summary }));
    sessionStorage.removeItem("checkoutVoucherCode");
    router.push(`/order-confirmation?ids=${ids.join(",")}`);
  }

  const handlePlaceOrder = async () => {
    if (requestInFlight.current || placingOrder || checkingVoucher || orderResult) return;
    setOrderError("");
    if (!shippingAddress || !email) {
      setOrderError("Vui lòng nhập địa chỉ và email liên hệ trước khi đặt hàng.");
      return;
    }
    if (summaryLoading || summaryError || shippingFee === null) {
      setOrderError("Chưa tải được thông tin thanh toán.");
      return;
    }
    if (voucherMessage && !appliedVoucherCode) {
      setOrderError("Mã ưu đãi không được xác thực. Quay lại Giao hàng để sửa.");
      return;
    }
    requestInFlight.current = true;
    setPlacingOrder(true);
    try {
      const currentCart = await getCart();
      if (!Array.isArray(currentCart.items) || currentCart.items.length === 0) {
        throw new Error("Giỏ hàng đang trống. Vui lòng thêm sản phẩm.");
      }
      // One POST only. A callback failure must not cause a second order POST.
      const result = await placeOrder({
        shippingAddress,
        paymentMethod,
        ...(appliedVoucherCode ? { voucherCode: appliedVoucherCode } : {}),
      });
      setOrderResult(result);
      if (!result.orders?.length) throw new Error("Backend chưa trả mã đơn; kiểm tra Đơn hàng của tôi.");
      if (paymentMethod === "COD") {
        navigateToConfirmation(result);
        return;
      }
      // Explicit simulation; NO real bank/e-wallet transfer happens.
      for (const order of result.orders) {
        await simulatePaymentCallback(order.id, { success: true });
        const confirmed = await getMyOrderById(order.id);
        if (confirmed.paymentStatus !== "PAID") {
          throw new Error(`Đơn #${order.id} đã tạo nhưng Backend chưa xác nhận PAID.`);
        }
      }
      setCallbackDone(true);
      navigateToConfirmation(result);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Không thể tạo đơn hàng.");
    } finally {
      requestInFlight.current = false;
      setPlacingOrder(false);
    }
  };

  const steps = [
    {
      number: 1,
      label: "Thông tin",
      href: "/profile-confirmation",
      completed: true,
    },
    { number: 2, label: "Giao hàng", href: "/shipping", completed: true },
    { number: 3, label: "Thanh toán", active: true },
  ];

  return (
    <div className="w-full bg-background text-foreground py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-7 space-y-6">
            <nav
              aria-label="Tiến trình đặt hàng"
              className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium mb-2"
            >
              {steps.map((step, idx) => (
                <div key={step.number} className="flex items-center gap-2">
                  <div
                    className={`flex items-center gap-1.5 ${
                      step.active
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold ${
                        step.active
                          ? "bg-foreground text-background"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {step.number}
                    </span>
                    {step.href ? (
                      <Link
                        href={step.href}
                        className="hover:text-foreground transition-colors"
                      >
                        {step.label}
                      </Link>
                    ) : (
                      <span>{step.label}</span>
                    )}
                  </div>

                  {idx < steps.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 ml-1" />
                  )}
                </div>
              ))}
            </nav>

            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 divide-y divide-border/70 text-sm">
              <div className="pb-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3 sm:gap-6 flex-1">
                  <span className="text-xs text-muted-foreground w-16 sm:w-20 flex-shrink-0">
                    Liên hệ
                  </span>
                  <span className="text-xs sm:text-sm text-foreground truncate">
                    {summaryLoading ? "Đang tải..." : email || "Chưa có email liên hệ"}
                  </span>
                </div>
                <Link
                  href="/profile-confirmation"
                  className="text-xs text-foreground underline underline-offset-2 hover:opacity-70 transition-opacity flex-shrink-0"
                >
                  Sửa
                </Link>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3 sm:gap-6 flex-1">
                  <span className="text-xs text-muted-foreground w-16 sm:w-20 flex-shrink-0">
                    Giao đến
                  </span>
                  <span className="text-xs sm:text-sm text-foreground truncate">
                    {shippingAddress === null
                      ? "Đang tải địa chỉ..."
                      : shippingAddress || "Chưa có địa chỉ giao hàng"}
                  </span>
                </div>
                <Link
                  href="/profile-confirmation"
                  className="text-xs text-foreground underline underline-offset-2 hover:opacity-70 transition-opacity flex-shrink-0"
                >
                  Sửa
                </Link>
              </div>

              <div className="pt-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3 sm:gap-6 flex-1">
                  <span className="text-xs text-muted-foreground w-16 sm:w-20 flex-shrink-0">
                    Phương thức
                  </span>
                  <span className="text-xs sm:text-sm text-foreground truncate">
                    Giao hàng tiêu chuẩn ·{" "}
                    {summaryLoading
                      ? "Đang tải phí..."
                      : shippingFee === null
                        ? "Chưa xác định phí"
                        : `${shippingFee.toLocaleString("vi-VN")} ₫`}
                  </span>
                </div>
                <Link
                  href="/shipping"
                  className="text-xs text-foreground underline underline-offset-2 hover:opacity-70 transition-opacity flex-shrink-0"
                >
                  Sửa
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Phương thức thanh toán
              </h2>

              <div className="space-y-3">
                {[
                  { value: "COD", label: "Thanh toán khi nhận hàng (COD)" },
                  {
                    value: "BANK_TRANSFER",
                    label: "Chuyển khoản ngân hàng (MÔ PHỎNG)",
                  },
                  { value: "E_WALLET", label: "Ví điện tử (MÔ PHỎNG)" },
                ].map((method) => (
                  <label
                    key={method.value}
                    className="flex items-center gap-3 rounded-xl border border-border p-4 cursor-pointer hover:bg-muted"
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={method.value}
                      checked={paymentMethod === method.value}
                      onChange={() =>
                        setPaymentMethod(
                          method.value as "COD" | "BANK_TRANSFER" | "E_WALLET",
                        )
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    <span className="text-sm font-medium">{method.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {paymentMethod !== "COD" && (
              <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
                Chế độ kiểm thử: sau khi tạo đơn, hệ thống gọi payment-callback với success=true. Không có giao dịch ngân hàng hoặc ví điện tử thật.
              </p>
            )}
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3.5">
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Thông tin thuế
              </h2>

              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Mã số thuế (tuỳ chọn)"
                  className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                />
                <input
                  type="email"
                  placeholder="Email PEC (tuỳ chọn)"
                  className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-base sm:text-lg font-bold text-foreground mb-3">
                Địa chỉ thanh toán
              </h2>

              <label
                onClick={() => setBillingAddressType("same")}
                className="flex items-center gap-3 cursor-pointer py-1"
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    billingAddressType === "same"
                      ? "border-foreground"
                      : "border-muted-foreground"
                  }`}
                >
                  {billingAddressType === "same" && (
                    <span className="w-2 h-2 rounded-full bg-foreground" />
                  )}
                </span>
                <span className="text-sm font-medium text-foreground">
                  Giống địa chỉ giao hàng
                </span>
              </label>

              <div className="border-t border-border/70" />

              <label
                onClick={() => setBillingAddressType("different")}
                className="flex items-center gap-3 cursor-pointer py-1"
              >
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                    billingAddressType === "different"
                      ? "border-foreground"
                      : "border-muted-foreground"
                  }`}
                >
                  {billingAddressType === "different" && (
                    <span className="w-2 h-2 rounded-full bg-foreground" />
                  )}
                </span>
                <span className="text-sm font-medium text-foreground">
                  Dùng địa chỉ thanh toán khác
                </span>
              </label>
            </div>
            {orderError && (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
              >
                {orderError}
              </div>
            )}

            {orderResult && (
              <div
                role="status"
                className="rounded-lg border border-border bg-card p-4 text-sm space-y-2"
              >
                <p className="font-semibold">
                  {orderResult.message || "Đặt hàng thành công"}
                </p>

                <p>Số đơn hàng đã tạo: {orderResult.orderCount}</p>

                <p>
                  Tổng tiền:{" "}
                  {orderResult.summary.totalAmount.toLocaleString("vi-VN")} ₫
                </p>

                <p className="text-muted-foreground">
                  {callbackDone ? "Backend xác nhận PAID (mô phỏng)." : "Đơn đã được tạo; kiểm tra trạng thái thanh toán trong Đơn hàng của tôi."}
                </p>

                <Link
                  href="/orders"
                  className="inline-block font-medium underline underline-offset-4"
                >
                  Xem đơn hàng của tôi
                </Link>
              </div>
            )}
            <div className="pt-4 flex items-center justify-between gap-4">
              <Link
                href="/shipping"
                className="text-xs sm:text-sm text-foreground underline underline-offset-4 hover:opacity-70 transition-opacity"
              >
                Quay lại giao hàng
              </Link>

              <button
                type="button"
                onClick={() => void handlePlaceOrder()}
                disabled={placingOrder || orderResult !== null || summaryLoading || checkingVoucher || !!summaryError || !cart?.items.length || !shippingAddress}
                className="inline-block rounded-xl bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-xs text-center disabled:opacity-50"
              >
                {placingOrder
                  ? "Đang xử lý..."
                  : orderResult
                    ? "Đã tạo đơn hàng"
                    : paymentMethod === "COD"
                      ? "Đặt hàng COD"
                      : "Đặt hàng & mô phỏng thanh toán"}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-6">
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Tóm tắt đơn hàng
              </h2>

              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-muted border border-border/40 flex-shrink-0" />
                <div className="flex-1" />
              </div>

              <div className="space-y-1 text-sm">
                <p>Mã ưu đãi: <strong>{checkingVoucher ? "Đang xác thực..." : appliedVoucherCode || "Không áp dụng"}</strong></p>
                <Link href="/shipping" className="underline underline-offset-2">Sửa mã ưu đãi ở bước Giao hàng</Link>
              </div>
              {voucherMessage && (
                <p
                  role="status"
                  className={`text-sm ${
                    appliedVoucherCode ? "text-foreground" : "text-destructive"
                  }`}
                >
                  {voucherMessage}
                </p>
              )}
              {summaryError && (
                <p role="alert" className="text-sm text-destructive">
                  {summaryError}
                </p>
              )}

              <div className="space-y-3 pt-4 border-t border-border text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-foreground">Tạm tính</span>
                  <span className="font-medium text-foreground">
                    {summaryLoading
                      ? "Đang tải..."
                      : cart
                        ? `${subtotal.toLocaleString("vi-VN")} ₫`
                        : "Chưa xác định"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-foreground">Giao hàng</span>
                  <span className="text-sm font-medium text-foreground">
                    {summaryLoading
                      ? "Đang tải..."
                      : shippingFee === null
                        ? "Chưa xác định"
                        : `${shippingFee.toLocaleString("vi-VN")} ₫`}
                  </span>
                </div>
              </div>
              {appliedVoucherCode && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-foreground">Mã ưu đãi</span>
                  <span className="font-medium text-foreground">
                    {appliedVoucherCode}
                  </span>
                </div>
              )}
              {appliedVoucherCode && (
                <div className="flex justify-between gap-3 text-sm">
                  <span>Ưu đãi dự kiến</span>
                  <span>{voucherDiscountValue === null ? "Chưa xác định" : `-${discountEstimate.toLocaleString("vi-VN")} ₫`}</span>
                </div>
              )}
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <span className="text-base font-bold text-foreground">
                  Tổng dự kiến
                </span>
                <span className="text-base font-bold text-foreground">
                  {summaryLoading
                    ? "Đang tải..."
                    : estimatedTotal === null
                      ? "Chưa xác định"
                      : `${estimatedTotal.toLocaleString("vi-VN")} ₫`}
                </span>
              </div>
              {appliedVoucherCode && (
                <p className="text-xs text-muted-foreground">
                  Ước tính giả định discountValue là số tiền VND cố định.
                  Backend quyết định số tiền giảm chính thức khi tạo đơn.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
