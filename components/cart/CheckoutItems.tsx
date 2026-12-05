import type { CartItem } from "@/types/cart";
import ProductImage from "@/components/products/ProductImage";

type Props = { items: CartItem[]; compact?: boolean };
const money = (value: string | number) => Number(value).toLocaleString("vi-VN") + " ₫";
export default function CheckoutItems({ items, compact = false }: Props) {
  if (!items.length) return <p className="text-sm text-muted-foreground">Chưa có sản phẩm trong giỏ.</p>;
  return <div className="space-y-3">
    {items.map(item => <div key={item.id} className="flex items-center gap-3 border-b border-border/50 pb-3 last:border-0 last:pb-0">
      <div className="relative shrink-0">
        <ProductImage imageUrl={item.product.imageUrl} alt={item.product.productName} className={compact ? "h-16 w-16 rounded-xl" : "h-20 w-20 rounded-xl"} />
        <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground px-1 text-xs font-bold text-background" aria-label={`Số lượng ${item.quantity}`}>{item.quantity}</span>
      </div>
      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.product.productName}</p><p className="text-xs text-muted-foreground">{money(item.product.price)} × {item.quantity}</p></div>
      <p className="shrink-0 text-sm font-semibold">{money(Number(item.product.price) * item.quantity)}</p>
    </div>)}
  </div>;
}
