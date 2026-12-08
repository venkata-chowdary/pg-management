import { OverviewSkeleton } from "@/components/overview/overview-list";

export default function OverviewLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 min-[1120px]:max-w-none">
      <h2 className="text-[28px] leading-9 font-bold">Overview</h2>
      <OverviewSkeleton />
    </div>
  );
}
