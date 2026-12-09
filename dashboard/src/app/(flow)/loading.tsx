import { Skeleton } from "@/components/ui/skeleton";

export default function FlowLoading() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
    </main>
  );
}
