'use client';

import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ErrorNoticeKey, notifyError } from '@/app/hooks/useErrorNotice';
import { ErrorToast } from '@/app/components/ui/error-toast';

declare module '@tanstack/react-query' {
  interface Register {
    // A mutation that declares a message gets it shown when it fails; the others
    // (templates) show their errors themselves.
    mutationMeta: { errorNotice?: ErrorNoticeKey };
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        mutationCache: new MutationCache({
          onError: (_error, _vars, _ctx, mutation) => {
            const key = mutation.meta?.errorNotice;
            if (key) notifyError(key);
          },
        }),
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ErrorToast />
    </QueryClientProvider>
  );
}
