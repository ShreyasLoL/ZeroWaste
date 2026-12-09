import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/EmptyState';
import type { LocationPickerProps } from './LocationPickerInner';

const LazyLocationPickerInner = lazy(() => import('./LocationPickerInner'));

export { BENGALURU_CENTER } from './mapConstants';

export function LocationPicker(props: LocationPickerProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-2" aria-label="Loading map location picker">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-8 w-32" />
          </div>
          <Skeleton className="h-[220px] w-full" />
        </div>
      }
    >
      <LazyLocationPickerInner {...props} />
    </Suspense>
  );
}
