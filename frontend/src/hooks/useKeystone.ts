import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../api/client";

export function useGraph() {
  return useQuery({ queryKey: ["graph"], queryFn: api.getGraph });
}

export function useReviews(decisionId: number | null) {
  return useQuery({
    queryKey: ["reviews", decisionId],
    queryFn: () => api.listReviews(decisionId as number),
    enabled: decisionId !== null,
  });
}

/** Mutation wrapper that refreshes the graph after any successful write. */
export function useGraphMutation<TArgs, TResult>(
  mutationFn: (args: TArgs) => Promise<TResult>,
  onSuccess?: (result: TResult, args: TArgs) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (result, args) => {
      void queryClient.invalidateQueries({ queryKey: ["graph"] });
      void queryClient.invalidateQueries({ queryKey: ["reviews"] });
      onSuccess?.(result, args);
    },
  });
}
