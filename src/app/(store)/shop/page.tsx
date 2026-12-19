import React, { Suspense } from "react";
import { prisma } from "@/lib/db";
import { CatalogExplorer } from "@/components/store/CatalogExplorer";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  const categories = await prisma.category
    .findMany({
      where: { isActive: true, parentId: null },
      include: {
        children: {
          where: { isActive: true },
          orderBy: { displayOrder: "asc" },
          select: { id: true, name: true, slug: true },
        },
      },
      orderBy: { displayOrder: "asc" },
    })
    .catch(() => []);

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading catalogue...</div>}>
      <CatalogExplorer categories={categories} />
    </Suspense>
  );
}
