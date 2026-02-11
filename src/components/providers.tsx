"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { AuthContextProvider } from "./contexts/AuthContextProvider";

export function Providers({ children }: { children: React.ReactNode }) {
    const [queryClient] = useState(() => new QueryClient());

    return (
        <QueryClientProvider client={queryClient}>
            <AuthContextProvider>
                {children}
            </AuthContextProvider>
        </QueryClientProvider>
    );
}
