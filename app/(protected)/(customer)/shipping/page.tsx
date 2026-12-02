"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { getCart } from "@/services/cart";
import { getShippingFee } from "@/services/settings";
import {
  getMyProfile,
  parseUserProfile,
} from "@/services/auth/profile.service";
import { checkVoucher } from "@/services/vouchers";

function subscribeToCheckoutAddress() {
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

export default function ShippingPage() {
  const router = useRouter();

  const [selectedShipping, setSelectedShipping] = useState<string>("standard");

  const [discountCode, setDiscountCode] = useState("");
  useEffect(() => {
    const stored = sessionStorage.getItem("checkoutVoucherCode");
    if (stored) {
      setDiscountCode(stored);
      let active = true;
      void checkVoucher(stored).then((result) => {
        if (!active) return;
        if (result.valid) {
          setAppliedVoucher(result.code || stored);
          const value = Number(result.discountValue);
          setVoucherDiscountValue(Number.isFinite(value) && value >= 0 ? value : null);
          setVoucherMessage(`Đã áp dụng mã ${result.code || stored}. Mức giảm được xác nhận khi đặt hàng.`);
        } else {
          sessionStorage.removeItem("checkoutVoucherCode");
          setVoucherMessage(result.message || "Mã không còn hợp lệ.");
        }
      }).catch(() => { if (active) setVoucherMessage("Chưa thể kiểm tra lại mã ưu đãi."); });
      return () => { active = false; };
    }
  }, []);

  const [checkingVoucher, setCheckingVoucher] = useState(false);
  const [voucherMessage, setVoucherMessage] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<string | null>(null);
  const [voucherDiscountValue, setVoucherDiscountValue] = useState<number | null>(null);

  const shippingAddress = useSyncExternalStore(
    subscribeToCheckoutAddress,
    getCheckoutAddress,
    getServerCheckoutAddress,
  );

  const [addressError, setAddressError] = useState("");

  const [email, setEmail] = useState<string | null>(null);
  const [subtotal, setSubtotal] = useState<number | null>(null);
  const [shippingFee, setShippingFee] = useState<number | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(true);
  const [checkoutError, setCheckoutError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadCheckoutData() {
      try {
        const [profileResponse, cartResponse, shippingResponse] =
          await Promise.all([getMyProfile(), getCart(), getShippingFee()]);

        if (cancelled) return;

        const profile = parseUserProfile(profileResponse);

        if (
          !Array.isArray(cartResponse.items) ||
          !Number.isFinite(cartResponse.subtotal) ||
          !Number.isFinite(shippingResponse.shippingFee)
        ) {
          throw new Error("Dữ liệu thanh toán không hợp lệ.");
        }

        setEmail(sessionStorage.getItem("checkoutContactEmail")?.trim() || profile.email);
        setSubtotal(cartResponse.subtotal);
        setShippingFee(shippingResponse.shippingFee);
        setCheckoutError("");
      } catch (err) {
        if (cancelled) return;

        setCheckoutError(
          err instanceof Error
            ? err.message
            : "Không thể tải thông tin giao hàng.",
        );
      } finally {
        if (!cancelled) {
          setCheckoutLoading(false);
        }
      }
    }

    void loadCheckoutData();

    return () => {
      cancelled = true;
    };
  }, []);

  const discountEstimate =
    subtotal === null || !appliedVoucher || voucherDiscountValue === null
      ? 0
      : Math.min(subtotal, voucherDiscountValue);
  const estimatedTotal =
    subtotal === null || subtotal <= 0 || shippingFee === null
      ? null
      : Math.max(0, subtotal + shippingFee - discountEstimate);
  async function handleApplyVoucher() {
    const code = discountCode.trim();

    if (!code || checkingVoucher) return;

    setCheckingVoucher(true);
    setVoucherMessage("");
    setAppliedVoucher(null);
    setVoucherDiscountValue(null);

    sessionStorage.removeItem("checkoutVoucherCode");

    try {
      const result = await checkVoucher(code);

      if (!result.valid) {
        setVoucherMessage(result.message || "Mã giảm giá không hợp lệ.");
        return;
      }

      const validatedCode = result.code || code;

      setAppliedVoucher(validatedCode);
      const value = Number(result.discountValue);
      setVoucherDiscountValue(Number.isFinite(value) && value >= 0 ? value : null);

      sessionStorage.setItem("checkoutVoucherCode", validatedCode);

      setVoucherMessage(
        `Đã xác thực mã ${validatedCode}. Giảm giá sẽ được Backend tính khi đặt hàng.`,
      );
    } catch (err) {
      setVoucherMessage(
        err instanceof Error ? err.message : "Không thể kiểm tra mã giảm giá.",
      );
    } finally {
      setCheckingVoucher(false);
    }
  }
  const handleContinuePayment = () => {
    if (checkoutLoading || checkoutError || estimatedTotal === null) {
      setAddressError(
        "Giỏ hàng trống hoặc chưa tải được thông tin thanh toán.",
      );
      return;
    }
    if (!shippingAddress) {
      setAddressError("Vui lòng nhập địa chỉ giao hàng trước khi thanh toán.");
      return;
    }

    setAddressError("");
    router.push("/payment");
  };

  const steps = [
    {
      number: 1,
      label: "Thông tin",
      href: "/profile-confirmation",
      completed: true,
    },
    { number: 2, label: "Giao hàng", active: true },
    { number: 3, label: "Thanh toán", active: false },
  ];

  return (
    <div className="w-full bg-background text-foreground py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* LEFT COLUMN: Shipping Selection */}
          <div className="lg:col-span-7 space-y-8">
            {/* 1. Breadcrumb Stepper */}
            <nav
              aria-label="Tiến trình đặt hàng"
              className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium"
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
                    {checkoutLoading
                      ? "Đang tải..."
                      : email || "Chưa có thông tin liên hệ"}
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
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground mb-4">
                Phương thức giao hàng
              </h2>

              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <label
                  onClick={() => setSelectedShipping("standard")}
                  className="flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        selectedShipping === "standard"
                          ? "border-foreground"
                          : "border-muted-foreground"
                      }`}
                    >
                      {selectedShipping === "standard" && (
                        <span className="w-2 h-2 rounded-full bg-foreground" />
                      )}
                    </span>
                    <span className="text-sm font-medium text-foreground">
                      Giao hàng tiêu chuẩn
                    </span>
                  </div>
                  <span className="text-sm font-medium text-foreground">
                    {checkoutLoading
                      ? "Đang tải..."
                      : shippingFee === null
                        ? "Chưa xác định"
                        : `${shippingFee.toLocaleString("vi-VN")} ₫`}
                  </span>
                </label>
              </div>
            </div>
            {addressError && (
              <p role="alert" className="text-sm text-destructive">
                {addressError}
              </p>
            )}
            <div className="pt-6 flex items-center justify-between gap-4">
              <Link
                href="/profile-confirmation"
                className="text-xs sm:text-sm text-foreground underline underline-offset-4 hover:opacity-70 transition-opacity"
              >
                Quay lại thông tin
              </Link>

              <button
                type="button"
                onClick={handleContinuePayment}
                disabled={
                  checkoutLoading ||
                  Boolean(checkoutError) ||
                  estimatedTotal === null ||
                  !shippingAddress
                }
                className="inline-block rounded-xl bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-xs text-center disabled:opacity-50"
              >
                Tiếp tục thanh toán
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: Order Summary Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-6">
              {/* Product Preview Row */}
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-muted border border-border/40 flex-shrink-0">
                  <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-foreground text-background text-xs font-bold flex items-center justify-center shadow-xs">
                    1
                  </span>
                </div>
                <div className="flex-1" />
              </div>

              {/* Discount Code Input */}
              <div className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={discountCode}
                  onChange={(e) => {
                    setDiscountCode(e.target.value);
                    setAppliedVoucher(null);
                    setVoucherDiscountValue(null);
                    setVoucherMessage("");
                    sessionStorage.removeItem("checkoutVoucherCode");
                  }}
                  placeholder="Mã ưu đãi"
                  className="flex-1 rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                />
                <button
                  type="button"
                  className="rounded-lg bg-muted text-muted-foreground hover:bg-muted/80 px-5 py-2.5 text-sm font-medium transition-colors"
                  onClick={() => void handleApplyVoucher()}
                  disabled={checkingVoucher || !discountCode.trim()}
                >
                  {checkingVoucher ? "Đang kiểm tra..." : "Áp dụng"}
                </button>
              </div>
              {voucherMessage && (
                <p
                  role="status"
                  className={`text-sm ${
                    appliedVoucher ? "text-foreground" : "text-destructive"
                  }`}
                >
                  {voucherMessage}
                </p>
              )}
              {checkoutError && (
                <p role="alert" className="text-sm text-destructive">
                  {checkoutError}
                </p>
              )}
              {/* Price Breakdown */}
              <div className="space-y-3 pt-4 border-t border-border text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-foreground">Tạm tính</span>
                  <span className="font-medium text-foreground">
                    {subtotal === null
                      ? "Chưa xác định"
                      : `${subtotal.toLocaleString("vi-VN")} ₫`}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-foreground">Giao hàng</span>
                  <span className="text-sm font-medium text-foreground">
                    {shippingFee === null
                      ? "Chưa xác định"
                      : `${shippingFee.toLocaleString("vi-VN")} ₫`}
                  </span>
                </div>
              </div>

              {appliedVoucher && (
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between gap-2"><span>Ưu đãi dự kiến ({appliedVoucher})</span><span>{voucherDiscountValue === null ? "Chưa xác định" : `-${discountEstimate.toLocaleString("vi-VN")} ₫`}</span></div>
                  <p className="text-xs text-muted-foreground">Giả định discountValue là số tiền VND cố định; Backend xác nhận mức giảm chính thức lúc tạo đơn.</p>
                </div>
              )}
              {/* Total Row */}
              <div className="pt-4 border-t border-border flex items-center justify-between">
                <span className="text-base font-bold text-foreground">
                  Tổng cộng
                </span>
                <span className="text-base font-bold text-foreground">
                  {estimatedTotal === null
                    ? "Chưa xác định"
                    : `${estimatedTotal.toLocaleString("vi-VN")} ₫`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
