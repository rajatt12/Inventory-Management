import { GodownApp } from "@/components/GodownApp";
import { getItems, getLogs, getSummary } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const items = await getItems();
  const summary = getSummary(items);
  const logs = await getLogs(50);

  return <GodownApp initialItems={items} initialSummary={summary} initialLogs={logs} />;
}
