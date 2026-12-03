"use client";

import {
  useState,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  TicketPercent,
  Search,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  ShoppingBag,
  Truck,
  ArrowRight,
  Calendar,
  CheckCircle2,
  XCircle,
  Sparkles,
  Tag,
  BookmarkCheck,
} from "lucide-react";
import { checkVoucher, getVouchers } from "@/services/vouchers";
import { getShippingFee } from "@/services/settings";
import { getProducts } from "@/services/products";
import type { VoucherCheckResponse, VoucherItem } from "@/types/voucher";
import type { Product } from "@/types/product";
import { NOTIFICATION_THEME, STATUS_THEME } from "@/constants";

const SAVED_VOUCHERS_KEY = "customerSavedVouchers";
const CHECKOUT_VOUCHER_KEY = "checkoutVoucherCode";
const PROMO_STORAGE_EVENT = "promotions-storage-change";

function subscribePromoStorage(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(PROMO_STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(PROMO_STORAGE_EVENT, callback);
  };
}

function getSavedVouchersSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return localStorage.getItem(SAVED_VOUCHERS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getCheckoutVoucherSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(CHECKOUT_VOUCHER_KEY);
  } catch {
    return null;
  }
}

function getIsAdminSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const storedUser = localStorage.getItem("user");
    if (!storedUser) return false;
    const parsedUser = JSON.parse(storedUser);
    return parsedUser?.role === "ADMIN";
  } catch {
    return false;
  }
}

interface SavedVoucherInfo {
  code: string;
  discountValue?: number;
  conditions?: string;
  validFrom?: string;
  validTo?: string;
  message?: string;
  checkedAt: string;
}

function extractVoucherInfo(
  inputCode: string,
  res: VoucherCheckResponse,
): SavedVoucherInfo {
  const nested = res.voucher;
  const rawDiscount: unknown = nested?.discountValue ?? res.discountValue;
  const parsedDiscount =
    typeof rawDiscount === "number"
      ? rawDiscount
      : typeof rawDiscount === "string" && rawDiscount.trim() !== ""
        ? Number(rawDiscount)
        : undefined;

  return {
    code: (nested?.code ?? res.code ?? inputCode).toUpperCase(),
    discountValue:
      parsedDiscount !== undefined && Number.isFinite(parsedDiscount)
        ? parsedDiscount
        : undefined,
    conditions: nested?.conditions ?? res.conditions,
    validFrom: nested?.validFrom ?? res.validFrom,
    validTo: nested?.validTo ?? res.validTo,
    message: res.message,
    checkedAt: new Date().toISOString(),
  };
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(value);
}

function formatDate(isoStr?: string) {
  if (!isoStr) return null;
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return date.toLocaleDateString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export default function PromotionsPage() {
  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    valid: boolean;
    message: string;
    voucher?: SavedVoucherInfo;
  } | null>(null);
  const [checkError, setCheckError] = useState("");

  // Danh sách mã đã được khách hàng tra cứu hợp lệ & lưu trong trình duyệt
  const savedVouchersRaw = useSyncExternalStore(
    subscribePromoStorage,
    getSavedVouchersSnapshot,
    () => "[]",
  );
  const savedVouchers = useMemo<SavedVoucherInfo[]>(() => {
    try {
      const parsed = JSON.parse(savedVouchersRaw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [savedVouchersRaw]);

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const selectedCheckoutCode = useSyncExternalStore(
    subscribePromoStorage,
    getCheckoutVoucherSnapshot,
    () => null,
  );
  const [recheckingCode, setRecheckingCode] = useState<string | null>(null);

  // Phí vận chuyển công khai hiện hành
  const [shippingFee, setShippingFee] = useState<number | null>(null);
  const [loadingShipping, setLoadingShipping] = useState(true);

  // Sản phẩm nổi bật đang mở bán
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Nếu người dùng đang đăng nhập quyền ADMIN thì hiển thị thêm preview mã ACTIVE từ GET /vouchers
  const isAdmin = useSyncExternalStore(
    subscribePromoStorage,
    getIsAdminSnapshot,
    () => false,
  );
  const [adminVouchers, setAdminVouchers] = useState<VoucherItem[]>([]);
  const [loadingAdminVouchers, setLoadingAdminVouchers] = useState(false);

  // Tải phí ship & sản phẩm đang bán (đều là API công khai)
  useEffect(() => {
    let cancelled = false;

    async function loadPublicData() {
      setLoadingShipping(true);
      setLoadingProducts(true);

      const [shippingRes, productsRes] = await Promise.allSettled([
        getShippingFee(),
        getProducts({ status: "ON_SALE", page: 1, limit: 4 }),
      ]);

      if (cancelled) return;

      if (
        shippingRes.status === "fulfilled" &&
        typeof shippingRes.value?.shippingFee === "number"
      ) {
        setShippingFee(shippingRes.value.shippingFee);
      }
      setLoadingShipping(false);

      if (
        productsRes.status === "fulfilled" &&
        Array.isArray(productsRes.value?.items)
      ) {
        setFeaturedProducts(productsRes.value.items);
      }
      setLoadingProducts(false);
    }

    void loadPublicData();
    return () => {
      cancelled = true;
    };
  }, []);

  // Nếu là Admin, tải thêm danh sách voucher đang kích hoạt để xem trước
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    async function loadAdminActiveVouchers() {
      setLoadingAdminVouchers(true);
      try {
        const data = await getVouchers("ACTIVE");
        if (!cancelled && Array.isArray(data)) {
          setAdminVouchers(data);
        }
      } catch {
        // Không hiển thị lỗi nếu token hết hạn
      } finally {
        if (!cancelled) {
          setLoadingAdminVouchers(false);
        }
      }
    }

    void loadAdminActiveVouchers();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const persistSavedVouchers = (next: SavedVoucherInfo[]) => {
    try {
      localStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(PROMO_STORAGE_EVENT));
    } catch {
      // Bỏ qua nếu storage đầy
    }
  };

  const upsertSavedVoucher = (info: SavedVoucherInfo) => {
    const filtered = savedVouchers.filter(
      (item) => item.code.toUpperCase() !== info.code.toUpperCase(),
    );
    persistSavedVouchers([info, ...filtered]);
  };

  const handleCheckVoucher = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = voucherCodeInput.trim().toUpperCase();
    if (!code || checking) return;

    setChecking(true);
    setCheckError("");
    setCheckResult(null);

    try {
      const res = await checkVoucher(code);
      if (res.valid) {
        const info = extractVoucherInfo(code, res);
        setCheckResult({
          valid: true,
          message: res.message || `Mã ${info.code} hợp lệ và có thể sử dụng.`,
          voucher: info,
        });
        upsertSavedVoucher(info);
      } else {
        setCheckResult({
          valid: false,
          message: res.message || "Mã giảm giá không hợp lệ hoặc đã hết hạn.",
        });
      }
    } catch (err: unknown) {
      setCheckError(
        err instanceof Error
          ? err.message
          : "Không thể kiểm tra mã giảm giá lúc này.",
      );
    } finally {
      setChecking(false);
    }
  };

  const handleRecheckSaved = async (code: string) => {
    if (recheckingCode) return;
    setRecheckingCode(code);
    try {
      const res = await checkVoucher(code);
      if (res.valid) {
        const info = extractVoucherInfo(code, res);
        upsertSavedVoucher(info);
        setCheckResult({
          valid: true,
          message: res.message || `Mã ${info.code} vẫn còn hiệu lực.`,
          voucher: info,
        });
      } else {
        const next = savedVouchers.filter(
          (item) => item.code.toUpperCase() !== code.toUpperCase(),
        );
        persistSavedVouchers(next);
        setCheckResult({
          valid: false,
          message:
            res.message ||
            `Mã ${code} đã hết hiệu lực và được gỡ khỏi danh sách đã lưu.`,
        });
      }
    } catch (err: unknown) {
      setCheckError(
        err instanceof Error
          ? err.message
          : `Không thể kiểm tra lại mã ${code}.`,
      );
    } finally {
      setRecheckingCode(null);
    }
  };

  const handleRemoveSaved = (code: string) => {
    const next = savedVouchers.filter(
      (item) => item.code.toUpperCase() !== code.toUpperCase(),
    );
    persistSavedVouchers(next);
    if (selectedCheckoutCode === code) {
      sessionStorage.removeItem(CHECKOUT_VOUCHER_KEY);
      window.dispatchEvent(new Event(PROMO_STORAGE_EVENT));
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 2500);
    } catch {
      // Fallback nếu trình duyệt chặn clipboard
    }
  };

  const handleSelectForCheckout = (code: string) => {
    try {
      sessionStorage.setItem(CHECKOUT_VOUCHER_KEY, code);
      window.dispatchEvent(new Event(PROMO_STORAGE_EVENT));
    } catch {
      // Ignore storage error
    }
  };

  return (
    <div className="w-full bg-background text-foreground py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <span className="font-medium text-foreground">
            Ưu đãi & Mã giảm giá
          </span>
        </nav>

        {/* 1. HERO SECTION */}
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-10 lg:p-12 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-secondary px-3.5 py-1 text-xs font-semibold text-secondary-foreground">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ưu đãi mua sắm</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15]">
                Kiểm tra & lưu mã giảm giá cho đơn hàng của bạn
              </h1>

              <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
                Nhập mã khuyến mãi bạn nhận được từ cửa hàng để kiểm tra điều
                kiện áp dụng, thời hạn sử dụng và lưu sẵn cho bước thanh toán.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/products"
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <span>Khám phá sản phẩm</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Đi tới giỏ hàng</span>
                </Link>
              </div>
            </div>

            {/* Box chính sách phí vận chuyển công khai */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-border bg-muted/40 p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Chính sách giao hàng hiện hành
                    </p>
                    <h2 className="text-base font-bold text-foreground">
                      Phí vận chuyển tiêu chuẩn
                    </h2>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    Mức phí đang áp dụng
                  </span>
                  <span className="text-lg font-extrabold text-foreground">
                    {loadingShipping
                      ? "Đang tải..."
                      : shippingFee === null
                        ? "Chưa xác định"
                        : shippingFee === 0
                          ? "Miễn phí (0 ₫)"
                          : formatPrice(shippingFee)}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  Phí vận chuyển được đồng bộ trực tiếp từ cấu hình cửa hàng và
                  hiển thị minh bạch tại trang thanh toán.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. CÔNG CỤ TRA CỨU & KIỂM TRA MÃ GIẢM GIÁ */}
        <section className="rounded-3xl border border-border bg-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <TicketPercent className="w-5 h-5 text-primary" />
                <span>Kiểm tra mã giảm giá</span>
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Xác thực tình trạng hoạt động và điều kiện áp dụng trực tiếp từ
                hệ thống.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCheckVoucher}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={voucherCodeInput}
                onChange={(e) => {
                  setVoucherCodeInput(e.target.value.toUpperCase());
                  setCheckError("");
                }}
                placeholder="Nhập mã giảm giá (VD: SALE50K)..."
                aria-label="Mã giảm giá"
                className="w-full rounded-xl border border-input bg-background pl-11 pr-4 py-3 text-sm font-mono font-bold uppercase placeholder:normal-case placeholder:font-normal text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <button
              type="submit"
              disabled={checking || !voucherCodeInput.trim()}
              className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {checking && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>{checking ? "Đang kiểm tra..." : "Kiểm tra mã"}</span>
            </button>
          </form>

          {checkError && (
            <div
              role="alert"
              className={`flex items-center gap-2 rounded-xl border p-4 text-sm ${NOTIFICATION_THEME.error}`}
            >
              <XCircle className="w-4 h-4 flex-shrink-0" />
              <span>{checkError}</span>
            </div>
          )}

          {checkResult && (
            <div
              role="status"
              className={`rounded-2xl border p-5 space-y-4 ${
                checkResult.valid
                  ? NOTIFICATION_THEME.success
                  : NOTIFICATION_THEME.error
              }`}
            >
              <div className="flex items-start gap-2.5">
                {checkResult.valid ? (
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="text-sm font-bold">{checkResult.message}</p>
                  {checkResult.valid && checkResult.voucher && (
                    <p className="text-xs opacity-90">
                      Mã đã được tự động lưu vào mục &ldquo;Mã ưu đãi đã
                      lưu&rdquo; bên dưới.
                    </p>
                  )}
                </div>
              </div>

              {checkResult.valid && checkResult.voucher && (
                <div className="rounded-xl border border-border bg-card text-foreground p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-sm px-3 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border tracking-wider">
                        {checkResult.voucher.code}
                      </span>
                      {checkResult.voucher.discountValue !== undefined && (
                        <span className="text-base font-bold text-foreground">
                          Giảm {formatPrice(checkResult.voucher.discountValue)}
                        </span>
                      )}
                    </div>

                    {checkResult.voucher.conditions && (
                      <p className="text-xs text-muted-foreground">
                        Điều kiện: {checkResult.voucher.conditions}
                      </p>
                    )}

                    {(checkResult.voucher.validFrom ||
                      checkResult.voucher.validTo) && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          Hiệu lực:{" "}
                          {formatDate(checkResult.voucher.validFrom) || "—"} →{" "}
                          {formatDate(checkResult.voucher.validTo) || "—"}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyCode(checkResult.voucher!.code)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-xs font-semibold hover:bg-muted transition-colors"
                    >
                      {copiedCode === checkResult.voucher.code ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Sao chép mã</span>
                        </>
                      )}
                    </button>

                    <Link
                      href="/cart"
                      onClick={() =>
                        handleSelectForCheckout(checkResult.voucher!.code)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      <span>Dùng ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. DANH SÁCH MÃ ĐÃ KIỂM TRA & LƯU */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight flex items-center gap-2">
                <BookmarkCheck className="w-5 h-5 text-primary" />
                <span>Mã ưu đãi bạn đã lưu</span>
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Các mã giảm giá hợp lệ bạn đã tra cứu sẽ được giữ lại tại đây để
                tiện sao chép khi đặt hàng.
              </p>
            </div>
          </div>

          {savedVouchers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 py-14 px-6 text-center">
              <Tag className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold text-foreground">
                Bạn chưa lưu mã giảm giá nào
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                Hãy nhập mã khuyến mãi vào ô kiểm tra phía trên để xác thực và
                lưu vào danh sách của bạn.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedVouchers.map((item) => {
                const isSelected = selectedCheckoutCode === item.code;
                const isRechecking = recheckingCode === item.code;

                return (
                  <div
                    key={item.code}
                    className="rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-black text-sm px-3 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border tracking-wider">
                          {item.code}
                        </span>
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${STATUS_THEME.SUCCESS.badgeClass}`}
                        >
                          {isSelected ? "Đã chọn dùng" : "Đã xác thực"}
                        </span>
                      </div>

                      <div>
                        <p className="text-lg font-bold text-foreground">
                          {item.discountValue !== undefined
                            ? `Giảm ${formatPrice(item.discountValue)}`
                            : "Mã ưu đãi hợp lệ"}
                        </p>
                        {item.conditions && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Điều kiện: {item.conditions}
                          </p>
                        )}
                      </div>

                      {(item.validFrom || item.validTo) && (
                        <div className="pt-2 border-t border-border/60 text-[11px] text-muted-foreground flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>
                            {formatDate(item.validFrom) || "—"} →{" "}
                            {formatDate(item.validTo) || "—"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(item.code)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors"
                          title="Sao chép mã"
                        >
                          {copiedCode === item.code ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleRecheckSaved(item.code)}
                          disabled={isRechecking}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
                          title="Kiểm tra lại hiệu lực"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              isRechecking ? "animate-spin" : ""
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveSaved(item.code)}
                          className="inline-flex items-center rounded-lg border border-border p-1.5 text-xs text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
                          title="Xóa khỏi danh sách đã lưu"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <Link
                        href="/payment"
                        onClick={() => handleSelectForCheckout(item.code)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        <span>Thanh toán</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. [CHỈ HIỂN THỊ KHI ĐĂNG NHẬP ADMIN] XEM TRƯỚC VOUCHER ĐANG BẬT TRÊN HỆ THỐNG */}
        {isAdmin && (
          <section className="rounded-3xl border border-border bg-muted/30 p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  [Xem trước Admin] Chương trình đang kích hoạt (ACTIVE)
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Khối này chỉ hiển thị với tài khoản ADMIN vì API liệt kê danh
                  sách voucher hiện giới hạn quyền ADMIN.
                </p>
              </div>
              <Link
                href="/admin"
                className="text-xs font-semibold underline underline-offset-4 hover:opacity-80"
              >
                Quản lý trong Dashboard
              </Link>
            </div>

            {loadingAdminVouchers ? (
              <p className="text-xs text-muted-foreground">
                Đang tải danh sách mã đang bật...
              </p>
            ) : adminVouchers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Hiện chưa có mã giảm giá nào ở trạng thái ACTIVE.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {adminVouchers.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-border bg-card p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border">
                        {v.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(v.code)}
                        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                      >
                        {copiedCode === v.code ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="font-bold text-base">
                      Giảm {formatPrice(Number(v.discountValue))}
                    </p>
                    {v.conditions && (
                      <p className="text-xs text-muted-foreground">
                        {v.conditions}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Hạn dùng: {formatDate(v.validTo) || "—"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. CÁCH SỬ DỤNG MÃ GIẢM GIÁ */}
        <section className="space-y-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Hướng dẫn áp dụng ưu đãi
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              3 bước đơn giản để sử dụng mã khuyến mãi khi mua sắm.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: "01",
                title: "Kiểm tra mã hợp lệ",
                desc: "Nhập mã bạn có vào khung kiểm tra phía trên để xem giá trị giảm, điều kiện đơn hàng và thời hạn hiệu lực.",
              },
              {
                step: "02",
                title: "Chọn sản phẩm yêu thích",
                desc: "Thêm các sản phẩm đang mở bán vào giỏ hàng của bạn với số lượng mong muốn.",
              },
              {
                step: "03",
                title: "Áp dụng khi thanh toán",
                desc: "Sao chép hoặc chọn dùng ngay mã đã lưu và dán vào mục Mã ưu đãi ở bước thanh toán đơn hàng.",
              },
            ].map((guide) => (
              <div
                key={guide.step}
                className="rounded-2xl border border-border bg-card p-6 space-y-2.5"
              >
                <span className="inline-block text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground">
                  Bước {guide.step}
                </span>
                <h3 className="text-base font-bold text-foreground">
                  {guide.title}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {guide.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 6. SẢN PHẨM ĐANG MỞ BÁN */}
        <section className="space-y-6 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Sản phẩm đang mở bán
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Chọn mua sản phẩm phù hợp để áp dụng ngay mã ưu đãi của bạn.
              </p>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-foreground hover:opacity-75 transition-opacity"
            >
              <span>Xem tất cả sản phẩm</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loadingProducts ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Đang tải sản phẩm...
            </div>
          ) : featuredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card py-12 text-center text-sm text-muted-foreground">
              Hiện chưa có sản phẩm nào đang mở bán.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredProducts.map((product) => (
                <div
                  key={product.id}
                  className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 hover:shadow-xs transition-shadow"
                >
                  <div>
                    <Link
                      href={`/products/${product.id}`}
                      className="block aspect-square rounded-xl bg-muted border border-border/50 mb-3 flex items-center justify-center text-xs text-muted-foreground px-4 text-center"
                    >
                      {product.imageUrl
                        ? "Xem chi tiết sản phẩm"
                        : "Chưa có ảnh"}
                    </Link>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {product.skuCode}
                    </p>
                    <h3 className="font-bold text-sm text-foreground mt-1 line-clamp-2">
                      {product.productName}
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <p className="text-base font-extrabold text-foreground">
                      {formatPrice(product.price)}
                    </p>
                    <Link
                      href={`/products/${product.id}`}
                      className="block w-full rounded-xl bg-primary px-4 py-2 text-center text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      Xem chi tiết
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
