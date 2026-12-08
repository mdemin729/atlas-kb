import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { Action, Me } from "@shared/types";
import { api } from "./api";

// Who the server takes this browser for, and what it lets them do. The page asks once and shows
// or hides by the answer; it never decides by a role, and the server refuses what is not allowed
// whatever the page shows.

export const ME_KEY = ["me"];

export const useMe = () => useQuery({ queryKey: ME_KEY, queryFn: api.me, staleTime: 30_000 });

/** Whether the caller may do the action. False until the server has said who they are. */
export function useCan(action: Action): boolean {
  return useMe().data?.can.includes(action) ?? false;
}

/**
 * Takes the answer of a sign-in, a sign-out or a changed password as who the caller is now, and
 * drops everything that was read as someone else.
 */
export function useBecome() {
  const queryClient = useQueryClient();
  return useCallback(
    (me?: Me) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
      if (me) queryClient.setQueryData(ME_KEY, me);
      return queryClient.invalidateQueries({ queryKey: ME_KEY });
    },
    [queryClient],
  );
}

export const ROLE_LABELS = { guest: "Guest", member: "Member", editor: "Editor", admin: "Administrator" } as const;
