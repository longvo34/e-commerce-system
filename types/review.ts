export type ReviewStatus = "VISIBLE" | "HIDDEN";

export interface ReviewProductInfo {
  id?: number;
  productName?: string;
  skuCode?: string;
}

export interface ReviewCustomerInfo {
  id?: number;
  fullName?: string;
  email?: string;
}

export interface ReviewItem {
  id: number;
  productId: number;
  customerId?: number;
  userId?: number;
  rating: number;
  comment?: string;
  content?: string;
  status: ReviewStatus;
  createdAt?: string;
  updatedAt?: string;
  product?: ReviewProductInfo;
  customer?: ReviewCustomerInfo;
  user?: ReviewCustomerInfo;
  productName?: string;
  customerName?: string;
}

export interface GetAdminReviewsParams {
  productId?: number | string;
  status?: ReviewStatus;
}
