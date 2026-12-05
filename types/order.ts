export type OrderStatus =
  | "PENDING"
  | "PREPARING"
  | "SHIPPING"
  | "DELIVERED"
  | "CANCELLED";

export type PaymentMethod = "COD" | "BANK_TRANSFER" | "E_WALLET";

export type PaymentStatus = "UNPAID" | "PAID" | "FAILED";

// POST /orders
export interface CreateOrderPayload {
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  voucherCode?: string;
}

// POST /orders/{id}/cancel
export interface CancelOrderPayload {
  reason: string;
}

// POST /orders/{id}/payment-callback
export interface PaymentCallbackPayload {
  success: boolean;
}

// Chi tiết một sản phẩm thuộc đơn hàng
export interface OrderDetail {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number;
}

// Các trường đã xuất hiện trong response mẫu POST /orders
export interface Order {
  id: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus | string;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  orderDetail: OrderDetail;

  // Cần xác minh thêm bằng response thực tế
  shippingAddress?: string;
  paymentMethod?: PaymentMethod;
  cancelReason?: string | null;
  createdAt?: string;
  updatedAt?: string;

  [key: string]: unknown;
}
// Dữ liệu Customer Order đã xác nhận từ Backend
export interface CustomerOrderProduct {
  id: number;
  productName: string;
  imageUrl: string | null;

  // Các trường bổ sung từ GET /orders/my/{id}
  skuCode?: string;
  price?: string;
  description?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerOrderDetail {
  id: number;
  orderId: number;
  productId: number;
  quantity: number;
  unitPrice: string;
  product: CustomerOrderProduct;
}

export interface CustomerOrder {
  id: number;
  customerId: number;
  shippingAddress: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  shippingFee: string;
  discountAmount: string;
  totalAmount: string;
  status: OrderStatus;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  orderDetail: CustomerOrderDetail;
}
// Tổng hợp nhiều đơn khi checkout
export interface OrderCheckoutSummary {
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  totalShippingFee: number;
  totalAmount: number;
}

export interface PlaceOrderResponse {
  message: string;
  orderCount: number;
  orders: CustomerOrder[];
  summary: OrderCheckoutSummary;
}

// GET /orders/my
// Swagger chưa công bố schema response 200.
// Chưa xác định response là Order[] hay object phân trang.

// GET /orders/my/{id}
// Chưa xác nhận cấu trúc response thành công.

export interface OrderItemDetail {
  id: number;
  orderId?: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  product?: {
    id: number;
    productName?: string;
    skuCode?: string;
    imageUrl?: string;
    price?: number;
  };
  [key: string]: unknown;
}

export interface StaffOrder {
  id: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus | string;
  shippingFee: number;
  discountAmount: number;
  totalAmount: number;
  shippingAddress?: string;
  paymentMethod?: PaymentMethod | string;
  cancelReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
  userId?: number;
  user?: {
    id: number;
    fullName: string;
    email: string;
    phoneNumber?: string | null;
  };
  orderDetail?: OrderDetail;
  orderDetails?: OrderItemDetail[];
  items?: OrderItemDetail[];
  [key: string]: unknown;
}

export interface UpdateOrderStatusPayload {
  status: OrderStatus;
}

export interface CancelOrderByStaffPayload {
  reason: string;
}
