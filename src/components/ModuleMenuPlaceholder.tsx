import React from 'react';
import { Breadcrumb } from './ui';
import type { ActiveNavMeta } from '../config/navigation';

export function ModuleMenuPlaceholder({
  meta,
}: {
  meta: ActiveNavMeta;
  onNavigate?: (pageId: string) => void;
}) {
  return (
    <div className="space-y-5">
      <Breadcrumb items={[meta.groupLabel, meta.pageLabel]} />

      <div className="bg-white border border-slate-200 rounded-xl min-h-[360px] flex items-center justify-center p-6">
        <p className="text-xs text-slate-400">Konten {meta.pageLabel} belum ditambahkan.</p>
      </div>
    </div>
  );
}
