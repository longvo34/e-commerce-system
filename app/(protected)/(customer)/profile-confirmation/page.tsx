"use client";

import { useEffect, useState } from "react";

import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { getMyProfile, parseUserProfile } from "@/services/auth/profile.service";
import { getCart } from "@/services/cart";
import { getShippingFee } from "@/services/settings";
import type { CartResponse } from "@/types/cart";
import CheckoutItems from "@/components/cart/CheckoutItems";

export default function ProfileConfirmationPage() {
  const router = useRouter();
  const [contactEmail, setContactEmail] = useState("");
  const [contactError, setContactError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [shippingFee, setShippingFee] = useState<number | null>(null);
  const [cartError, setCartError] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.all([getCart(), getShippingFee()]).then(([c, fee]) => {
      if (!active) return;
      setCart(c);
      setShippingFee(fee.shippingFee);
    }).catch(err => { if (active) setCartError(err instanceof Error ? err.message : "Không thể tải giỏ hàng."); });
    return () => { active = false; };
  }, []);

  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [otherProvince, setOtherProvince] = useState("");
  const [addressError, setAddressError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const saved = sessionStorage.getItem("checkoutContactEmail")?.trim();
    if (saved) setContactEmail(saved);
    async function loadProfile() {
      try {
        const data = parseUserProfile(await getMyProfile());
        if (!cancelled && !saved) setContactEmail(data.email);
      } catch {
        if (!cancelled && !saved) setContactError("Không tải được email mặc định. Vui lòng nhập email.");
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    }
    void loadProfile();
    return () => { cancelled = true; };
  }, []);

  const handleContinueShipping = () => {
    const email = contactEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setContactError("Vui lòng nhập email liên hệ hợp lệ.");
      return;
    }
    setContactError("");
    const street = streetAddress.trim();
    const cityName = city.trim();

    const provinceNames: Record<string, string> = {
      HN: "Hà Nội",
      HCM: "TP. Hồ Chí Minh",
      DN: "Đà Nẵng",
    };

    const provinceName =
      province === "other"
        ? otherProvince.trim()
        : (provinceNames[province] ?? "");

    if (!street || !cityName || !provinceName) {
      setAddressError(
        "Vui lòng nhập đầy đủ địa chỉ, thành phố và tỉnh/thành phố.",
      );
      return;
    }

    const shippingAddress = [street, cityName, provinceName, "Việt Nam"].join(
      ", ",
    );

    sessionStorage.setItem("checkoutShippingAddress", shippingAddress);
    sessionStorage.setItem("checkoutContactEmail", email);

    setAddressError("");
    router.push("/shipping");
  };

  const steps = [
    { number: 1, label: "Thông tin", active: true },
    { number: 2, label: "Giao hàng", active: false },
    { number: 3, label: "Thanh toán", active: false },
  ];

  return (
    <div className="w-full bg-background text-foreground py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-7 space-y-8">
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
                    <span>{step.label}</span>
                  </div>

                  {idx < steps.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/60 ml-1" />
                  )}
                </div>
              ))}
            </nav>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base sm:text-lg font-bold text-foreground">
                  Liên hệ
                </h2>
              </div>

              <div>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="Email liên hệ"
                  value={contactEmail}
                  onChange={(e) => { setContactEmail(e.target.value); setContactError(""); }}
                  disabled={profileLoading}
                  className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all disabled:opacity-50"
                />
                {contactError && <p role="alert" className="mt-2 text-sm text-destructive">{contactError}</p>}
              </div>

              <div className="mt-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="newsletter"
                  className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                />
                <label
                  htmlFor="newsletter"
                  className="text-xs text-muted-foreground cursor-pointer select-none"
                >
                  Gửi cho tôi thông tin ưu đãi và cập nhật qua email
                </label>
              </div>
            </div>

            <div>
              <h2 className="text-base sm:text-lg font-bold text-foreground mb-4">
                Địa chỉ giao hàng
              </h2>

              <form
                className="space-y-3.5"
                onSubmit={(e) => e.preventDefault()}
              >
                <div className="grid grid-cols-2 gap-3.5">
                  <input
                    type="text"
                    placeholder="Tên"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                  <input
                    type="text"
                    placeholder="Họ"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="Số nhà, tên đường"
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="Ghi chú giao hàng (tuỳ chọn)"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <input
                    type="text"
                    placeholder="Thành phố"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                  <input
                    type="text"
                    placeholder="Mã bưu chính"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
                  />
                  <div className="relative">
                    <select
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="w-full appearance-none rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all pr-9 cursor-pointer"
                    >
                      <option value="" disabled>
                        Tỉnh/Thành phố
                      </option>
                      <option value="HN">Hà Nội</option>
                      <option value="HCM">TP. Hồ Chí Minh</option>
                      <option value="DN">Đà Nẵng</option>
                      <option value="other">Tỉnh khác...</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
                {province === "other" && (
                  <input
                    type="text"
                    value={otherProvince}
                    onChange={(e) => setOtherProvince(e.target.value)}
                    placeholder="Nhập tên tỉnh/thành phố"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground"
                  />
                )}
                <div className="relative">
                  <select
                    defaultValue="VN"
                    className="w-full appearance-none rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all pr-9 cursor-pointer"
                  >
                    <option value="VN">Việt Nam</option>
                    <option value="US">Hoa Kỳ (US)</option>
                    <option value="JP">Nhật Bản</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                {/* <div className="pt-1 flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            id="save-info"
                                            checked={saveInfo}
                                            onChange={(e) => setSaveInfo(e.target.checked)}
                                            className="w-4 h-4 rounded border-input text-primary focus:ring-ring"
                                        />
                                        <label
                                            htmlFor="save-info"
                                            className="text-xs text-muted-foreground cursor-pointer select-none"
                                        >
                                            Lưu thông tin cho lần mua sau
                                        </label>
                                    </div> */}
                {addressError && (
                  <p role="alert" className="text-sm text-destructive">
                    {addressError}
                  </p>
                )}
                <div className="pt-6 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => router.back()}
                    className="text-xs sm:text-sm text-foreground underline underline-offset-4 hover:opacity-70 transition-opacity"
                  >
                    Quay về
                  </button>

                  <button
                    type="button"
                    onClick={handleContinueShipping}
                    className="inline-block rounded-lg bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-xs text-center"
                  >
                    Tiếp tục giao hàng
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-border bg-card p-6 sm:p-7 space-y-6">
              {cartError && <p role="alert" className="text-sm text-destructive">{cartError}</p>}
              <CheckoutItems items={cart?.items ?? []} />

              <div className="space-y-3 pt-4 border-t border-border text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-foreground">Tạm tính</span>
                  <span className="font-medium text-foreground">{cart ? `${cart.subtotal.toLocaleString("vi-VN")} ₫` : "Đang tải..."}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-foreground">Giao hàng</span>
                  <span className="text-xs text-muted-foreground">
                    {shippingFee === null ? "Tính ở bước tiếp theo" : `${shippingFee.toLocaleString("vi-VN")} ₫`}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-border flex items-center justify-between">
                <span className="text-base font-bold text-foreground">
                  Tổng cộng
                </span>
                <span className="text-base font-bold text-foreground">{cart && shippingFee !== null ? `${(cart.subtotal + shippingFee).toLocaleString("vi-VN")} ₫` : "Chưa xác định"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
