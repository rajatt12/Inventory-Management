import { GodownApp } from "@/components/GodownApp";
import { getLogs, getProductsWithVariants, getSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await getProductsWithVariants();
  const summary = getSummary(products);
  const logs = await getLogs(60);

  return <GodownApp initialProducts={products} initialSummary={summary} initialLogs={logs} />;
}
