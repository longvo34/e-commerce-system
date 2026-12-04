import api from "../api";
import type { GetAdminReviewsParams, ReviewItem } from "@/types/review";

/**
 * Chuẩn hóa dữ liệu danh sách đánh giá trong trường hợp backend
 * trả về trực tiếp mảng hoặc bọc trong items/data.
 */
function normalizeReviewList(response: unknown): ReviewItem[] {
  if (Array.isArray(response)) {
    return response as ReviewItem[];
  }
  if (response && typeof response === "object") {
    const obj = response as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as ReviewItem[];
    if (Array.isArray(obj.reviews)) return obj.reviews as ReviewItem[];
    if (Array.isArray(obj.data)) return obj.data as ReviewItem[];
  }
  return [];
}

/**
 * [Public] GET /reviews/product/{productId}
 * Lấy danh sách đánh giá đang hiển thị (VISIBLE) của một sản phẩm.
 */
export async function getProductReviews(
  productId: number | string
): Promise<ReviewItem[]> {
  const res = await api.get<unknown>(`/reviews/product/${productId}`);
  return normalizeReviewList(res);
}

/**
 * [Admin] GET /reviews
 * Lấy danh sách đánh giá để kiểm duyệt.
 * Hỗ trợ lọc theo productId và status (VISIBLE | HIDDEN).
 */
export async function getAdminReviews(
  params?: GetAdminReviewsParams
): Promise<ReviewItem[]> {
  const searchParams = new URLSearchParams();
  if (params?.productId !== undefined && String(params.productId).trim() !== "") {
    searchParams.set("productId", String(params.productId).trim());
  }
  if (params?.status) {
    searchParams.set("status", params.status);
  }
  const query = searchParams.toString();
  const res = await api.get<unknown>(`/reviews${query ? `?${query}` : ""}`);
  return normalizeReviewList(res);
}

/**
 * [Admin] PATCH /reviews/{id}/hide
 * Ẩn đánh giá vi phạm chính sách.
 */
export function hideReview(id: number | string): Promise<ReviewItem> {
  return api.patch<ReviewItem>(`/reviews/${id}/hide`);
}

/**
 * [Admin] PATCH /reviews/{id}/restore
 * Khôi phục hiển thị đánh giá đã ẩn.
 */
export function restoreReview(id: number | string): Promise<ReviewItem> {
  return api.patch<ReviewItem>(`/reviews/${id}/restore`);
}


/** [Customer] POST /reviews — backend validates DELIVERED purchase and one review per product. */
export function createReview(payload: { productId: number; rating: number; comment?: string }): Promise<ReviewItem> {
  return api.post<ReviewItem>("/reviews", payload);
}

/** [Customer] PATCH /reviews/{id} — edit own review. */
export function updateReview(id: number, payload: { rating?: number; comment?: string }): Promise<ReviewItem> {
  return api.patch<ReviewItem>(`/reviews/${id}`, payload);
}
