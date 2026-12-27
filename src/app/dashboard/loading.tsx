import { SkeletonBlock } from "@/components/dashboard/ui";

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="border-b border-dashed border-[var(--border-100)] pb-6 space-y-2.5">
        <SkeletonBlock className="h-3.5 w-32" />
        <SkeletonBlock className="h-8 w-72" />
        <SkeletonBlock className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonBlock className="h-28 w-full" />
        <SkeletonBlock className="h-28 w-full" />
        <SkeletonBlock className="h-28 w-full" />
        <SkeletonBlock className="h-28 w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SkeletonBlock className="h-72 w-full lg:col-span-2" />
        <SkeletonBlock className="h-72 w-full" />
      </div>
    </div>
  );
}
