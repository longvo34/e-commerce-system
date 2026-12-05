"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { resolveProductImageUrl } from "@/lib/product-image";

type Props = { imageUrl?: string | null; alt: string; className?: string };
export default function ProductImage({ imageUrl, alt, className = "" }: Props) {
  const src = resolveProductImageUrl(imageUrl);
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (!src || broken) return <div role="img" aria-label={`Chưa có ảnh: ${alt}`} className={`flex items-center justify-center bg-muted p-2 text-center text-xs text-muted-foreground ${className}`}>Chưa có ảnh sản phẩm</div>;
  return <img src={src} alt={alt} loading="lazy" className={`object-contain bg-muted ${className}`} onError={() => setBroken(true)} />;
}
