import { RentHistorySkeleton } from "@/components/history/history-skeleton";

export default function RentHistoryLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col min-[1120px]:max-w-none">
      <RentHistorySkeleton />
    </div>
  );
}
