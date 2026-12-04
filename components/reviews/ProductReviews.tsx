"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { getMyOrders } from "@/services/orders";
import { getMyProfile } from "@/services/auth/profile.service";
import { createReview, getProductReviews, updateReview } from "@/services/reviews";
import type { ReviewItem } from "@/types/review";

function userIdFromProfile(raw: unknown): number | null {
  if (!raw || typeof raw !== "object") return null;
  let obj = raw as Record<string, unknown>;
  if (obj.data && typeof obj.data === "object") obj = obj.data as Record<string, unknown>;
  if (obj.user && typeof obj.user === "object") obj = obj.user as Record<string, unknown>;
  const id = Number(obj.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function reviewOwnerId(r: ReviewItem): number | null {
  const id = Number(r.customerId ?? r.userId ?? r.customer?.id ?? r.user?.id);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
export default function ProductReviews({ productId }: { productId: number }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [eligibility, setEligibility] = useState<"checking" | "eligible" | "ineligible" | "guest">("checking");
  const [userId, setUserId] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const loadReviews = useCallback(async () => {
    try {
      const data = await getProductReviews(productId);
      setReviews(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được đánh giá.");
    } finally { setLoading(false); }
  }, [productId]);

  useEffect(() => { void loadReviews(); }, [loadReviews]);
  useEffect(() => {
    let active = true;
    if (!localStorage.getItem("accessToken")) { setEligibility("guest"); return; }
    void Promise.all([getMyOrders(), getMyProfile()]).then(([orders, rawProfile]) => {
      if (!active) return;
      setUserId(userIdFromProfile(rawProfile));
      setEligibility(orders.some(o => o.status === "DELIVERED" && o.orderDetail?.productId === productId) ? "eligible" : "ineligible");
    }).catch(() => { if (active) setEligibility("ineligible"); });
    return () => { active = false; };
  }, [productId]);

  const own = reviews.find(r => userId !== null && reviewOwnerId(r) === userId);
  const average = reviews.length ? (reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(1) : null;
  async function submitReview() {
    if (saving || rating < 1 || rating > 5) return;
    setSaving(true); setFeedback("");
    try {
      if (editingId !== null) await updateReview(editingId, { rating, comment: comment.trim() });
      else await createReview({ productId, rating, comment: comment.trim() });
      setEditingId(null); setComment(""); setRating(5);
      setFeedback("Đã lưu đánh giá thành công.");
      await loadReviews();
    } catch (err) { setFeedback(err instanceof Error ? err.message : "Không thể lưu đánh giá."); }
    finally { setSaving(false); }
  }
  return <section id="reviews" className="mt-12 rounded-2xl border border-border bg-card p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Đánh giá sản phẩm</h2>
      <p className="text-sm text-muted-foreground">{average ? `${average}/5 ★ · ${reviews.length} đánh giá` : "Chưa có đánh giá"}</p>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    {loading && <p className="mt-3 text-sm text-muted-foreground">Đang tải đánh giá...</p>}
    {!loading && !reviews.length && <p className="mt-4 text-sm text-muted-foreground">Hãy là người đầu tiên đánh giá sản phẩm.</p>}
    <div className="mt-5 space-y-4">
      {reviews.map(r => <div key={r.id} className="border-b border-border pb-4 last:border-0">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">{r.customer?.fullName || r.user?.fullName || "Khách hàng đã mua"}</span><span className="text-sm">{"★".repeat(Math.max(0, Math.min(5, Number(r.rating))))}{"☆".repeat(Math.max(0, 5 - Number(r.rating)))}</span></div>
        {r.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{r.comment}</p>}
        {r.createdAt && <p className="mt-1 text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString("vi-VN")}</p>}
        {userId !== null && reviewOwnerId(r) === userId && <button type="button" className="mt-2 text-xs underline" onClick={() => { setEditingId(r.id); setRating(Number(r.rating)); setComment(r.comment || ""); }}>Chỉnh sửa đánh giá</button>}
      </div>)}
    </div>
    <div className="mt-6 border-t border-border pt-5">
      {eligibility === "guest" && <p className="text-sm"><Link href="/login" className="underline">Đăng nhập</Link> để đánh giá sản phẩm đã mua.</p>}
      {eligibility === "checking" && <p className="text-sm text-muted-foreground">Đang kiểm tra quyền đánh giá...</p>}
      {eligibility === "ineligible" && <p className="text-sm text-muted-foreground">Chỉ khách hàng có đơn DELIVERED chứa sản phẩm này mới được đánh giá. Mỗi khách hàng đánh giá một lần cho mỗi sản phẩm.</p>}
      {eligibility === "eligible" && !own && editingId === null && <p className="mb-3 text-sm">Bạn có thể đánh giá sản phẩm đã được giao.</p>}
      {(eligibility === "eligible" && !own || editingId !== null) && <div className="space-y-3">
        <div className="flex items-center gap-2" aria-label={`Đánh giá ${rating} sao`}>
          {Array.from({ length: 5 }, (_, i) => <button type="button" key={i} onClick={() => setRating(i+1)} aria-label={`${i+1} sao`}><Star size={26} className={i < rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground"} /></button>)}
        </div>
        <textarea className="min-h-24 w-full rounded-xl border border-border bg-background p-3 text-sm" value={comment} onChange={e => setComment(e.target.value)} placeholder="Nhận xét của bạn (không bắt buộc)" maxLength={2000}/>
        <div className="flex gap-3"><button type="button" disabled={saving} onClick={() => void submitReview()} className="rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{saving ? "Đang lưu..." : editingId !== null ? "Lưu chỉnh sửa" : "Gửi đánh giá"}</button>
        {editingId !== null && <button type="button" onClick={() => { setEditingId(null); setRating(5); setComment(""); }} className="rounded-xl border border-border px-4 py-2 text-sm">Hủy sửa</button>}</div>
      </div>}
      {eligibility === "eligible" && own && editingId === null && <p className="text-sm text-muted-foreground">Bạn đã đánh giá sản phẩm này. Có thể chỉnh sửa đánh giá ở phía trên.</p>}
      {feedback && <p role="status" className="mt-3 text-sm">{feedback}</p>}
    </div>
  </section>;
}
