"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import type { ReviewItem, ReviewStatus } from "@/types/review";
import type { Product } from "@/types/product";
import {
  getAdminReviews,
  hideReview,
  restoreReview,
} from "@/services/reviews";
import { getProducts } from "@/services/products";
import { STATUS_THEME, NOTIFICATION_THEME } from "@/constants";
import {
  MessageSquareWarning,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  EyeOff,
  RotateCcw,
  Star,
  Calendar,
  User,
  Package,
} from "lucide-react";

export default function ReviewsModerationPanel() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [productIdFilter, setProductIdFilter] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const showNotification = (
    type: "success" | "error" | "info",
    message: string
  ) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Tải danh sách sản phẩm cho bộ lọc theo productId
  useEffect(() => {
    let active = true;
    void getProducts({ page: 1, limit: 100 })
      .then((res) => {
        if (active && Array.isArray(res?.items)) {
          setProducts(res.items);
        }
      })
      .catch(() => {
        // Không chặn trang kiểm duyệt nếu không tải được bộ lọc sản phẩm
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch danh sách đánh giá cần kiểm duyệt (GET /reviews)
  useEffect(() => {
    let active = true;

    void getAdminReviews({
      productId: productIdFilter || undefined,
      status:
        statusFilter === "ALL" ? undefined : (statusFilter as ReviewStatus),
    })
      .then((data) => {
        if (active) {
          setReviews(Array.isArray(data) ? data : []);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg =
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách đánh giá";
          showNotification("error", msg);
          setReviews([]);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [productIdFilter, statusFilter, reloadKey]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  };

  const productNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of products) {
      map.set(p.id, p.productName);
    }
    return map;
  }, [products]);

  const getProductLabel = useCallback(
    (r: ReviewItem) => {
      return (
        r.product?.productName ||
        r.productName ||
        productNameMap.get(r.productId) ||
        `Sản phẩm #${r.productId}`
      );
    },
    [productNameMap]
  );

  const getCustomerLabel = (r: ReviewItem) => {
    const name = r.customer?.fullName || r.user?.fullName || r.customerName;
    const email = r.customer?.email || r.user?.email;
    if (name && email) return `${name} (${email})`;
    if (name) return name;
    if (email) return email;
    if (r.customerId) return `Khách hàng #${r.customerId}`;
    return "Khách hàng";
  };

  // Lọc tìm kiếm cục bộ theo sản phẩm, người gửi, nội dung, mã đánh giá
  const filteredReviews = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return reviews;

    return reviews.filter((r) => {
      const productLabel = getProductLabel(r).toLowerCase();
      const customerLabel = getCustomerLabel(r).toLowerCase();
      const comment = (r.comment || r.content || "").toLowerCase();
      const idStr = `#${r.id}`;
      return (
        productLabel.includes(term) ||
        customerLabel.includes(term) ||
        comment.includes(term) ||
        idStr.includes(term)
      );
    });
  }, [reviews, searchTerm, getProductLabel]);

  // Ẩn / Khôi phục đánh giá (PATCH /reviews/{id}/hide | /restore)
  const handleToggleReviewStatus = async (review: ReviewItem) => {
    if (actionLoadingId !== null) return;
    setActionLoadingId(review.id);

    try {
      if (review.status === "VISIBLE") {
        await hideReview(review.id);
        showNotification(
          "info",
          `Đã ẩn đánh giá #${review.id}. Điểm sao sẽ được loại khỏi trung bình sản phẩm.`
        );
      } else {
        await restoreReview(review.id);
        showNotification(
          "success",
          `Đã khôi phục hiển thị cho đánh giá #${review.id}.`
        );
      }
      handleRefresh();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể cập nhật trạng thái đánh giá";
      showNotification("error", msg);
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return "—";
    try {
      return new Date(isoStr).toLocaleString("vi-VN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-xl border text-xs sm:text-sm animate-in fade-in slide-in-from-top-2 duration-200 ${
            notification.type === "success"
              ? NOTIFICATION_THEME.success
              : notification.type === "error"
                ? NOTIFICATION_THEME.error
                : NOTIFICATION_THEME.info
          }`}
        >
          {notification.type === "success" && (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          )}
          {notification.type === "error" && (
            <XCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {notification.type === "info" && (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span className="font-medium">{notification.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <MessageSquareWarning className="w-5 h-5 text-primary" />
            Quản lý & Kiểm duyệt đánh giá (Admin)
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Quy định: Admin có quyền ẩn hoặc khôi phục các đánh giá vi phạm chính
            sách. Đánh giá bị ẩn không tính vào điểm sao trung bình.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-50 flex items-center gap-1.5"
          title="Làm mới danh sách"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? "animate-spin text-primary" : ""}`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Bộ lọc trạng thái, sản phẩm & tìm kiếm */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-muted/50 rounded-xl border border-border w-fit">
          {[
            { id: "ALL", label: "Tất cả" },
            { id: "VISIBLE", label: "Đang hiển thị" },
            { id: "HIDDEN", label: "Đã ẩn" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setLoading(true);
                setStatusFilter(tab.id);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                statusFilter === tab.id
                  ? "bg-card text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Filter by Product */}
          <select
            value={productIdFilter}
            onChange={(e) => {
              setLoading(true);
              setProductIdFilter(e.target.value);
            }}
            aria-label="Lọc theo sản phẩm"
            className="rounded-xl border border-input bg-card px-3 py-1.5 text-xs text-foreground focus:ring-1 focus:ring-ring"
          >
            <option value="">Tất cả sản phẩm</option>
            {products.map((p) => (
              <option key={p.id} value={String(p.id)}>
                #{p.id} - {p.productName}
              </option>
            ))}
          </select>

          {/* Search Box */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm nội dung, khách hàng..."
              className="w-full pl-9 pr-3.5 py-1.5 text-xs rounded-xl border border-input bg-card text-foreground placeholder:text-muted-foreground focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
      </div>

      {/* Danh sách đánh giá */}
      {loading ? (
        <div className="py-20 text-center text-muted-foreground text-sm">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
          Đang tải danh sách đánh giá...
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-dashed border-border bg-card/50">
          <MessageSquareWarning className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
          <p className="text-sm font-medium text-muted-foreground">
            {searchTerm || productIdFilter || statusFilter !== "ALL"
              ? "Không tìm thấy đánh giá nào phù hợp với bộ lọc."
              : "Không có đánh giá nào cần kiểm duyệt."}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Các đánh giá từ khách hàng sẽ hiển thị tại đây khi hệ thống nhận
            được dữ liệu.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReviews.map((r) => {
            const isVisible = r.status === "VISIBLE";
            const isActionLoading = actionLoadingId === r.id;
            const commentText = r.comment || r.content || "";

            return (
              <div
                key={r.id}
                className="rounded-2xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                      #{r.id}
                    </span>

                    <span className="font-bold text-foreground text-sm flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      <span>{getProductLabel(r)}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${STATUS_THEME.WARNING.textColor}`}
                    >
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{r.rating}/5</span>
                    </span>

                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                        isVisible
                          ? STATUS_THEME.SUCCESS.badgeClass
                          : STATUS_THEME.DANGER.badgeClass
                      }`}
                    >
                      {isVisible ? "Đang hiển thị" : "Đã ẩn (Vi phạm)"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      <span>{getCustomerLabel(r)}</span>
                    </span>
                    {r.createdAt && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{formatDate(r.createdAt)}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-foreground italic break-words">
                    {commentText
                      ? `"${commentText}"`
                      : "Khách hàng không để lại nội dung nhận xét."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleReviewStatus(r)}
                  disabled={isActionLoading}
                  className={`px-4 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 flex-shrink-0 transition-colors disabled:opacity-50 ${
                    isVisible
                      ? STATUS_THEME.DANGER.outlineBtnClass
                      : STATUS_THEME.SUCCESS.outlineBtnClass
                  }`}
                >
                  {isActionLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : isVisible ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isActionLoading
                      ? "Đang xử lý..."
                      : isVisible
                        ? "Ẩn đánh giá này"
                        : "Khôi phục hiển thị"}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
